// scripts/release-ci.mjs and .github/workflows/release.yml: the tag rule, the release notes, the publish and release steps
// (npm and gh are replaced by fakes: nothing is published), one real pack of the seven packages, and the shape of the
// workflow (who gets id-token, what a dry run can reach). No network.
// release-ci.mjs 与 release.yml：标签规则、发布说明、发布与 Release 两步（npm 与 gh 换成假的，什么都不发布）、七个包真打包一次，
// 以及工作流的形状（谁拿到 id-token、演练能到哪里）。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PACKAGES, versionsOf, tarballName, checkTag, pack, changelogSection, notes, releaseFiles, npmPlan, npmCheck, npmPublish, githubRelease, NOTES_MAX } from './release-ci.mjs'
import { sumsFile, checksums } from './release-checksums.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const WORKFLOW = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8')
const tmp = () => mkdtempSync(join(tmpdir(), 'tapeapi-relci-'))
const sha256 = (b) => createHash('sha256').update(b).digest('hex')
const integrity = (b) => `sha512-${createHash('sha512').update(b).digest('base64')}`

// A fake repository: seven package.json files and a CHANGELOG, and a release directory with fake tarballs.
// 假仓库：七个 package.json 与一份 CHANGELOG；加一个放假 tgz 的发布目录。
function fakeRepo({ sdk = '3.1.0', zero = '0.2.0' } = {}) {
  const root = tmp()
  for (const d of PACKAGES) {
    mkdirSync(join(root, d))
    writeFileSync(join(root, d, 'package.json'), JSON.stringify({ name: `@tapeapi/${d}`, version: d === 'sdk' || d === 'server' ? sdk : zero }))
  }
  writeFileSync(join(root, 'CHANGELOG.md'), `# Changelog\n\n## [Unreleased]\n\nnext\n\n## [${sdk}] — 2026-12-22\n\n### Added\n- CI release.\n\n## [3.0.0] — 2026-11-06\n\nold\n\n[Unreleased]: https://example.invalid\n`)
  const rel = join(root, 'rel')
  mkdirSync(rel)
  const v = versionsOf(root)
  for (const d of PACKAGES) writeFileSync(join(rel, tarballName(d, v[d].version)), `bytes of ${d}`)
  writeFileSync(join(rel, 'SHA256SUMS'), sumsFile(checksums(rel)))
  return { root, rel, v }
}

test('check: a release tag is exactly vX.Y.Z and equals the sdk and server version; a pre-release is refused', () => {
  const v = (sdk, server = sdk, zero = '0.1.1') => Object.fromEntries(PACKAGES.map((d) => [d, { version: d === 'sdk' ? sdk : d === 'server' ? server : zero }]))
  assert.equal(checkTag('v3.1.0', v('3.1.0')), '3.1.0')
  assert.equal(checkTag(null, v('3.1.0')), '3.1.0', 'a dry run takes the sdk version')
  assert.throws(() => checkTag('v3.1.0-rc.1', v('3.1.0-rc.1')), /pre-release/)
  assert.throws(() => checkTag('3.1.0', v('3.1.0')), /vX\.Y\.Z/)
  assert.throws(() => checkTag('v3.1', v('3.1.0')), /vX\.Y\.Z/)
  assert.throws(() => checkTag('v3.1.1', v('3.1.0')), /not the sdk and server version/)
  assert.throws(() => checkTag('v3.1.0', v('3.1.0', '3.0.9')), /same version/)
  assert.throws(() => checkTag(null, v('3.1.0', '3.0.9')), /same version/)
  assert.throws(() => checkTag('v3.1.0', v('3.1.0', '3.1.0', '0.2.0-beta')), /not a release version/)
  assert.equal(checkTag(null, versionsOf()), versionsOf().sdk.version, 'this checkout: sdk and server agree')
})

test('notes: the CHANGELOG section of that version (never [Unreleased]), then the verify block (Release only, not npm, attested); absent is refused', () => {
  const { root, rel } = fakeRepo()
  try {
    const log = readFileSync(join(root, 'CHANGELOG.md'), 'utf8')
    assert.equal(changelogSection(log, '3.1.0'), '### Added\n- CI release.')
    assert.equal(changelogSection(log, '3.0.0'), 'old', 'the link lines after the last section are not notes')
    assert.equal(changelogSection(log, '3.1'), null)
    assert.equal(changelogSection(log, '3x1x0'), null, 'dots are literal')
    const text = notes('3.1.0', rel, { root })
    assert.ok(text.startsWith('### Added\n- CI release.\n\n### Verify the download'))
    assert.ok(text.includes('gh attestation verify') && text.includes('not on npm') && !text.includes('published to npm'))
    for (const d of PACKAGES) assert.ok(text.includes(tarballName(d, versionsOf(root)[d].version)))
    assert.throws(() => notes('3.2.0', rel, { root }), /no "## \[3\.2\.0\]" section/)
    assert.match(notes('3.2.0', rel, { root, allowMissing: true }), /^\(dry run: CHANGELOG\.md has no/)
    writeFileSync(join(root, 'CHANGELOG.md'), `## [3.1.0] — 2026-12-22\n\n${'x'.repeat(NOTES_MAX)}\n`)
    assert.throws(() => notes('3.1.0', rel, { root }), /over 125000/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('notes: the real CHANGELOG, each released section ends at the next heading and fits a release body', () => {
  const log = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8')
  const s300 = changelogSection(log, '3.0.0')
  assert.ok(s300 && !s300.includes('\n## ['), 'one section only')
  assert.ok(log.includes(`${s300}\n\n## [2.5.0]`), 'it is exactly the text up to ## [2.5.0]')
  for (const m of log.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)) assert.ok(changelogSection(log, m[1]).length < NOTES_MAX - 4000, m[1])
})

test('releaseFiles: publish order verify, sdk, server, interop, passport, policy-circuit, pay; every file must match SHA256SUMS', () => {
  const { root, rel } = fakeRepo()
  try {
    assert.deepEqual(releaseFiles(rel, { root }).map((f) => f.pkg), PACKAGES.map((d) => `@tapeapi/${d}`))
    writeFileSync(join(rel, tarballName('passport', '0.2.0')), 'changed after the sums')
    assert.throws(() => releaseFiles(rel, { root }), /does not match SHA256SUMS/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

// A fake npm: `view` answers from a map (absent = E404), `publish` is recorded. / 假 npm：view 按表回答（没有就 E404），publish 只记录。
const fakeNpm = (onRegistry) => {
  const calls = []
  const exec = (cmd, args) => {
    calls.push([cmd, ...args])
    assert.equal(cmd, 'npm')
    if (args[0] === 'view') {
      if (!(args[1] in onRegistry)) { const e = new Error('Command failed'); e.stderr = 'npm error code E404\nnpm error 404 Not Found - GET'; throw e }
      return JSON.stringify(onRegistry[args[1]])
    }
    if (args[0] === 'publish') return ''
    throw new Error(`unexpected npm ${args.join(' ')}`)
  }
  return { exec, calls }
}

test('npm-publish: new versions are published in order with --provenance; the same bytes are skipped; other bytes stop the run', () => {
  const { root, rel, v } = fakeRepo()
  const quiet = () => {}
  try {
    const first = fakeNpm({})
    assert.deepEqual(npmPublish(rel, { root, exec: first.exec, log: quiet }).map(([, s]) => s), PACKAGES.map(() => 'published'))
    const published = first.calls.filter((c) => c[1] === 'publish')
    assert.deepEqual(published.map((c) => c[2]), PACKAGES.map((d) => join(rel, tarballName(d, v[d].version))), 'the packed tarballs themselves, in order')
    for (const c of published) assert.deepEqual(c.slice(3), ['--provenance', '--access', 'public'])

    // A rerun after a partial failure, or a 0.x package whose version did not change: same integrity, skipped.
    // 部分失败后的重跑，或版本没变的 0.x 包：完整性相同，跳过。
    const interop = readFileSync(join(rel, tarballName('interop', '0.2.0')))
    const sdkBytes = readFileSync(join(rel, tarballName('sdk', '3.1.0')))
    const rerun = fakeNpm({ '@tapeapi/sdk@3.1.0': integrity(sdkBytes), '@tapeapi/interop@0.2.0': integrity(interop) })
    assert.deepEqual(npmPublish(rel, { root, exec: rerun.exec, log: quiet }).map(([p, s]) => `${p} ${s}`),
      ['@tapeapi/verify published', '@tapeapi/sdk same', '@tapeapi/server published', '@tapeapi/interop same', '@tapeapi/passport published', '@tapeapi/policy-circuit published', '@tapeapi/pay published'])

    // Same version, other bytes: nothing is published, not even the files before it. / 同一版本、字节不同：什么都不发布，排在它前面的也不发。
    const clash = fakeNpm({ '@tapeapi/server@3.1.0': 'sha512-other' })
    assert.throws(() => npmPublish(rel, { root, exec: clash.exec, log: quiet }), /already on npm with other bytes/)
    assert.deepEqual(clash.calls.filter((c) => c[1] === 'publish'), [])

    // npm-check: read-only, the same answers, and a clash throws; it never runs `npm publish`.
    // npm-check：只读，答案相同，有冲突就抛错；从不运行 npm publish。
    const lines = []
    const check = fakeNpm({ '@tapeapi/sdk@3.1.0': integrity(sdkBytes) })
    assert.deepEqual(npmCheck(rel, { root, exec: check.exec, log: (l) => lines.push(l) }).map((f) => f.action), ['publish', 'same', 'publish', 'publish', 'publish', 'publish', 'publish'])
    assert.match(lines[1], /^same\t@tapeapi\/sdk@3\.1\.0$/)
    const checkClash = fakeNpm({ '@tapeapi/passport@0.2.0': 'sha512-other' })
    assert.throws(() => npmCheck(rel, { root, exec: checkClash.exec, log: quiet }), /@tapeapi\/passport@0\.2\.0; bump/)
    for (const c of [...check.calls, ...checkClash.calls]) assert.equal(c[1], 'view')

    // A registry error that is not "not found" is not taken as "not published". / 不是"找不到"的错误不当作"未发布"。
    const down = fakeNpm({})
    const exec = (cmd, args) => { if (args[0] === 'view') { const e = new Error('ETIMEDOUT'); e.stderr = 'npm error code ETIMEDOUT'; throw e } return down.exec(cmd, args) }
    assert.throws(() => npmPublish(rel, { root, exec, log: quiet }), /npm view @tapeapi\/verify@0\.2\.0 failed/)   // the first file in publish order
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('github-release: created once with the seven tarballs and SHA256SUMS; an existing release must hold the same digests', () => {
  const { root, rel, v } = fakeRepo()
  const quiet = () => {}
  const notesFile = join(root, 'notes.md')
  writeFileSync(notesFile, 'notes')
  try {
    const calls = []
    const absent = (cmd, args) => {
      calls.push([cmd, ...args])
      if (args[0] === 'api') { const e = new Error('gh: Not Found (HTTP 404)'); e.stderr = 'gh: Not Found (HTTP 404)'; throw e }
      return ''
    }
    assert.equal(githubRelease('v3.1.0', rel, notesFile, { root, exec: absent, log: quiet, repo: 'BruceLanLan/tapeapi' }), 'created')
    const create = calls.find((c) => c[1] === 'release')
    assert.deepEqual(create.slice(0, 4), ['gh', 'release', 'create', 'v3.1.0'])
    assert.deepEqual(create.slice(4, 12), [...PACKAGES.map((d) => join(rel, tarballName(d, v[d].version))), join(rel, 'SHA256SUMS')])
    for (const flag of ['--verify-tag', '--notes-file', '--repo']) assert.ok(create.includes(flag), flag)
    assert.ok(!create.includes('--generate-notes') && !create.includes('--clobber'))

    const assets = [...PACKAGES.map((d) => tarballName(d, v[d].version)), 'SHA256SUMS']
      .map((name) => ({ name, digest: `sha256:${sha256(readFileSync(join(rel, name)))}` }))
    const existing = (list) => (cmd, args) => { if (args[0] === 'api') return JSON.stringify({ assets: list }); throw new Error(`must not run gh ${args.join(' ')}`) }
    assert.equal(githubRelease('v3.1.0', rel, notesFile, { root, exec: existing(assets), log: quiet, repo: 'x/y' }), 'same')
    assert.throws(() => githubRelease('v3.1.0', rel, notesFile, { root, exec: existing(assets.slice(1)), log: quiet, repo: 'x/y' }), /other assets/)
    assert.throws(() => githubRelease('v3.1.0', rel, notesFile, { root, exec: existing([{ ...assets[0], digest: 'sha256:00' }, ...assets.slice(1)]), log: quiet, repo: 'x/y' }), /other assets/)
    assert.throws(() => githubRelease('v3.1.0', rel, notesFile, { root, exec: absent, log: quiet, repo: '' }), /GITHUB_REPOSITORY/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('pack: this checkout gives exactly the seven tarballs named by their own versions, and SHA256SUMS; a non-empty directory is refused', () => {
  const out = tmp()
  try {
    const rows = pack(join(out, 'rel'))
    const v = versionsOf()
    assert.deepEqual(rows.map((r) => r.name), PACKAGES.map((d) => tarballName(d, v[d].version)).sort())
    assert.equal(readFileSync(join(out, 'rel/SHA256SUMS'), 'utf8'), sumsFile(rows))
    assert.deepEqual(readdirSync(join(out, 'rel')).sort(), [...rows.map((r) => r.name), 'SHA256SUMS'].sort())
    assert.throws(() => pack(join(out, 'rel')), /not empty/)
  } finally { rmSync(out, { recursive: true, force: true }) }
})

// The workflow's shape, read as text (no YAML parser is a dependency). / 工作流的形状，按文本读取（没有 YAML 解析器依赖）。
const jobs = (() => {
  const body = WORKFLOW.slice(WORKFLOW.indexOf('\njobs:\n') + 7)
  const out = {}
  for (const part of body.split(/^(?=  [a-z-]+:\n)/m)) { const m = /^  ([a-z-]+):\n/.exec(part); if (m) out[m[1]] = part }
  return out
})()

test('release.yml: a v* tag or a manual dry run only; the top level can only read; jobs pack and publish', () => {
  const on = /^on:\n([\s\S]*?)\n(?=\S)/m.exec(WORKFLOW)[1]
  assert.equal(on.trim(), "push:\n    tags: ['v*']\n  workflow_dispatch:")
  assert.match(WORKFLOW, /^permissions:\n  contents: read\n\n/m)
  assert.deepEqual(Object.keys(jobs), ['pack', 'publish'])
  assert.doesNotMatch(WORKFLOW, /pull_request|workflow_run|schedule:/)
})

test('release.yml: only the publish job has id-token, attestations and write access, and only for a pushed tag', () => {
  assert.doesNotMatch(jobs.pack, /permissions:|id-token|: write/, 'pack keeps the read-only top level')
  assert.match(jobs.publish, /\n    needs: pack\n/)
  assert.match(jobs.publish, /\n    if: github\.event_name == 'push' && github\.repository == 'BruceLanLan\/tapeapi'\n/)
  assert.match(jobs.publish, /\n    permissions:\n      contents: write\n      id-token: write\n      attestations: write\n    steps:/)
  assert.equal((WORKFLOW.match(/id-token/g) || []).length, (jobs.publish.match(/id-token/g) || []).length + (WORKFLOW.slice(0, WORKFLOW.indexOf('\njobs:\n')).match(/id-token/g) || []).length)
  assert.doesNotMatch(WORKFLOW.slice(0, WORKFLOW.indexOf('\njobs:\n')).replace(/^#.*$/gm, ''), /id-token/, 'not at the top level')
  assert.match(jobs.publish, /environment: release\n/)
})

test('release.yml: no npm token, no secrets, no npm ci, no cache, no expression inside a run script, credentials not persisted', () => {
  const code = WORKFLOW.replace(/^\s*#.*$/gm, '')
  assert.doesNotMatch(code, /secrets\.|NPM_TOKEN|NODE_AUTH_TOKEN|_authToken/)
  assert.doesNotMatch(code, /npm ci|npm install|cache:/)
  assert.doesNotMatch(code, /registry-url/, 'no .npmrc with a placeholder token: npm uses OIDC')
  // `run:` lines and the block under them: values come in through env, never ${{ }} pasted into a shell.
  for (const m of code.matchAll(/run: (\|\n(?:\s{10,}.*\n?)+|.*)/g)) assert.doesNotMatch(m[1], /\$\{\{/, m[1])
  assert.equal((code.match(/actions\/checkout@/g) || []).length, 2)
  assert.equal((code.match(/persist-credentials: false/g) || []).length, 2)
  assert.equal((code.match(/node-version: '(\d+\.\d+\.\d+)'/g) || []).length, 2, 'one exact Node, in both jobs')
  assert.equal(new Set([...code.matchAll(/node-version: '([^']+)'/g)].map((m) => m[1])).size, 1)
})

test('release.yml: the dry run packs, checks (npm too, read-only) and keeps the files; the publish job checks npm, attests and releases, in that order, and never publishes to npm (4.0.0)', () => {
  for (const step of ['release-ci.mjs check', 'release-ci.mjs pack', 'sha256sum -c SHA256SUMS', 'release-ci.mjs notes', 'release-ci.mjs npm-check', 'actions/upload-artifact@', 'merge-base --is-ancestor']) assert.ok(jobs.pack.includes(step), step)
  for (const step of ['attest-build-provenance', 'release-ci.mjs github-release', 'npm-publish']) assert.ok(!jobs.pack.includes(step), `${step} is not in pack`)
  const at = (s) => jobs.publish.indexOf(s)
  // The read-only npm check comes before anything public: a clash stops the run before the attestation and the Release.
  // 只读的 npm 检查在任何公开动作之前：有冲突就在来源证明与 Release 之前停下。
  const order = ['actions/download-artifact@', 'sha256sum -c SHA256SUMS', 'release-ci.mjs npm-check', 'actions/attest-build-provenance@', 'release-ci.mjs github-release']
  assert.doesNotMatch(WORKFLOW.replace(/^\s*#.*$/gm, ''), /npm-publish|npm publish/, 'no npm publish step (4.0.0: GitHub Release only)')
  for (const s of order) assert.ok(at(s) > 0, s)
  assert.deepEqual([...order].sort((a, b) => at(a) - at(b)), order)
  assert.match(jobs.publish, /subject-path: \$\{\{ runner\.temp \}\}\/out\/release\/\*\.tgz/)
})

// The copy of release-checksums used by a fake-repo run is the real one. / 假仓库用的就是真的 release-checksums。
test('the script runs from a copy of scripts/ with no other file of this repository', async () => {
  const { root } = fakeRepo()
  try {
    mkdirSync(join(root, 'scripts'))
    for (const f of ['release-ci.mjs', 'release-checksums.mjs']) copyFileSync(join(ROOT, 'scripts', f), join(root, 'scripts', f))
    const m = await import(join(root, 'scripts/release-ci.mjs'))
    assert.equal(m.checkTag('v3.1.0', m.versionsOf()), '3.1.0', 'ROOT is the copy, not this checkout')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
// test-tier: integration (child process)
