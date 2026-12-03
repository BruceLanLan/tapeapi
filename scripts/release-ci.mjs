#!/usr/bin/env node
// The steps .github/workflows/release.yml runs, as one script so they are tested here and not only in YAML.
// Pure Node; the only programs it starts are npm (pack, view, publish) and gh (release view and create), and only the
// subcommand that is asked for. It never pushes, tags or changes a setting.
// release.yml 运行的各步，写成一个脚本，便于在这里测试，而不是只存在于 YAML 里。纯 Node；只会启动 npm（pack、view、publish）与
// gh（查看、创建 Release），且只在调用对应子命令时启动。它从不推送、不打标签、不改任何设置。
//
//   node scripts/release-ci.mjs check <tag>|--dry-run      the version to release; refuses a tag that is not vX.Y.Z or not
//                                                          the sdk and server version / 要发布的版本；标签不是 vX.Y.Z 或不等于
//                                                          sdk 与 server 的版本就拒绝
//   node scripts/release-ci.mjs pack <empty dir>           the seven tarballs (umask 022) and SHA256SUMS / 七个 tgz 与 SHA256SUMS
//   node scripts/release-ci.mjs notes <version> <dir> [--allow-missing]
//                                                          release notes: the CHANGELOG section, then the verify block
//                                                          发布说明：CHANGELOG 里这一版的一节，加校验段
//   node scripts/release-ci.mjs github-release <tag> <dir> <notes file>
//                                                          create the GitHub Release with the tarballs and SHA256SUMS, or
//                                                          confirm an existing one holds the same bytes / 创建 Release，或确认已有的字节相同
//   node scripts/release-ci.mjs npm-check <dir>            read-only: publish / same / clash for each file; a clash exits 1
//                                                          只读：每个文件是 publish、same 还是 clash；有 clash 就退出 1
//   node scripts/release-ci.mjs npm-publish <dir>          publish each tarball with provenance; one already on npm with the
//                                                          same integrity is skipped, a different one stops the run
//                                                          逐个发布；npm 上已有且完整性相同的跳过，不同的就停下
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checksums, sumsFile, notesBlock, SUMS_NAME } from './release-checksums.mjs'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
// Publish order: @tapeapi/verify first (3.2: the SDK depends on it), then the SDK, the server, then the four 0.x packages
// that depend on the SDK (pay, 3.2, last). / 发布顺序：先 @tapeapi/verify（3.2：SDK 依赖它），再 SDK、server，然后是依赖 SDK 的四个
// 0.x 包（3.2 的 pay 排最后）。
export const PACKAGES = ['verify', 'sdk', 'server', 'interop', 'passport', 'policy-circuit', 'pay']
// The tag is the sdk and server version; the 0.x packages keep their own versions on the same release.
// 标签就是 sdk 与 server 的版本；0.x 包在同一个发布上用自己的版本。
const TAGGED = new Set(['sdk', 'server'])
const SEMVER = /^\d+\.\d+\.\d+$/

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))
export const versionsOf = (root = ROOT) => Object.fromEntries(PACKAGES.map((d) => {
  const pkg = readJson(join(root, d, 'package.json'))
  return [d, { name: pkg.name, version: pkg.version }]
}))
export const tarballName = (dir, version) => `tapeapi-${dir}-${version}.tgz`

// A release tag is exactly vX.Y.Z: a pre-release (v3.1.0-rc.1) is internal only, because the 0.x packages' ^ ranges would
// not accept it (the RC rule). The tag must equal both the sdk and the server version.
// 发布标签只能是 vX.Y.Z：预发布只在内部用，因为 0.x 包的 ^ 范围不接受它。标签必须同时等于 sdk 与 server 的版本。
export function checkTag(tag, versions) {
  const sdk = versions.sdk.version, server = versions.server.version
  if (sdk !== server) throw new Error(`sdk ${sdk} and server ${server} must have the same version`)
  if (tag === null) return sdk
  const m = /^v(\d+\.\d+\.\d+)$/.exec(tag ?? '')
  if (!m) throw new Error(`refusing tag ${JSON.stringify(tag)}: a release tag is vX.Y.Z (a pre-release is not published)`)
  if (m[1] !== sdk) throw new Error(`tag ${tag} is not the sdk and server version ${sdk}`)
  for (const d of PACKAGES) if (!SEMVER.test(versions[d].version)) throw new Error(`${d} ${versions[d].version} is not a release version`)
  return m[1]
}

// The seven tarballs, as npm pack writes them, into an empty directory, then SHA256SUMS. umask 022 so the file modes in the
// tar do not depend on how the checkout was made. --ignore-scripts: nothing from the packages runs.
// 七个 tgz（npm pack 原样写出）放进空目录，再写 SHA256SUMS。umask 022，tar 里的文件模式不受检出方式影响。--ignore-scripts：包里的脚本一律不运行。
export function pack(out, { root = ROOT, exec = execFileSync } = {}) {
  mkdirSync(out, { recursive: true })
  if (readdirSync(out).length) throw new Error(`refusing: ${out} is not empty`)
  const versions = versionsOf(root)
  process.umask(0o022)
  for (const d of PACKAGES) {
    exec('npm', ['pack', '--ignore-scripts', '--pack-destination', out], {
      cwd: join(root, d), stdio: 'pipe',
      env: { ...process.env, npm_config_workspace: '', npm_config_workspaces: '' },
    })
  }
  const want = PACKAGES.map((d) => tarballName(d, versions[d].version)).sort()
  const got = readdirSync(out).sort()
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`expected exactly ${want.join(', ')}; found ${got.join(', ')}`)
  const rows = checksums(out)
  writeFileSync(join(out, SUMS_NAME), sumsFile(rows))
  return rows
}

// The CHANGELOG section for `version` (`## [3.1.0] — <date>` up to the next `## [`), without its heading line.
// CHANGELOG 里这一版的一节（`## [3.1.0] — <日期>` 到下一个 `## [`），不含标题行。
export function changelogSection(text, version) {
  const esc = version.replace(/\./g, '\\.')
  const m = new RegExp(`^## \\[${esc}\\][^\\n]*\\n([\\s\\S]*?)(?=^## \\[|^\\[[^\\]]+\\]: |(?![\\s\\S]))`, 'm').exec(text)
  return m ? m[1].trim() : null
}

// Release notes are written by hand in CHANGELOG.md (never generated from commits); the verify block follows them
// (4.0.0 on: the GitHub Release only, not npm, with the attestation line).
// 发布说明是 CHANGELOG.md 里手写的那一节（不从提交生成），后面接校验段。
export function notes(version, dir, { root = ROOT, allowMissing = false } = {}) {
  const section = changelogSection(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'), version)
  if (!section && !allowMissing) throw new Error(`CHANGELOG.md has no "## [${version}]" section: write the release notes there first`)
  const head = section ?? `(dry run: CHANGELOG.md has no "## [${version}]" section yet)`
  const text = `${head}\n\n${notesBlock(checksums(dir), { attest: true })}`
  // GitHub refuses a release body over 125,000 characters (the commonly reported limit; GitHub's docs do not state it).
  // Failing in the pack job is better than a half-made release. 3.0.0's section is about 38,000.
  // GitHub 拒绝超过 125,000 字符的发布说明（常见的说法，GitHub 文档没写）。在 pack 任务里失败，好过做到一半。3.0.0 那一节约 38,000。
  if (text.length > NOTES_MAX) throw new Error(`release notes are ${text.length} characters, over ${NOTES_MAX}: shorten the CHANGELOG section`)
  return text
}
export const NOTES_MAX = 125000

// The files of a release directory, in publish order, each checked against SHA256SUMS before anything is done with it.
// 发布目录里的文件，按发布顺序；做任何事之前都先对照 SHA256SUMS。
export function releaseFiles(dir, { root = ROOT } = {}) {
  const versions = versionsOf(root)
  const sums = new Map(readFileSync(join(dir, SUMS_NAME), 'utf8').trimEnd().split('\n').map((l) => { const [h, n] = l.split('  '); return [n, h] }))
  const files = PACKAGES.map((d) => {
    const name = tarballName(d, versions[d].version)
    const bytes = readFileSync(join(dir, name))
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    if (sums.get(name) !== sha256) throw new Error(`${name} does not match SHA256SUMS`)
    return { dir: d, pkg: versions[d].name, version: versions[d].version, name, path: join(dir, name), sha256,
      integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}` }
  })
  if (sums.size !== files.length) throw new Error(`SHA256SUMS lists ${sums.size} files, the release has ${files.length}`)
  return files
}

const out = (e) => `${e?.stdout ?? ''}${e?.stderr ?? ''}${e?.message ?? ''}`

// npm: a version that is already on the registry with the same integrity is skipped (a rerun, or a 0.x package whose
// version did not change); the same version with other bytes stops the run before anything is published, since npm never
// lets a version be replaced.
// npm：已在仓库上且完整性相同的版本跳过（重跑，或版本没变的 0.x 包）；同一版本、字节不同就停下，npm 不允许替换已发布的版本。
// Read-only: for each file, 'publish' (not on npm), 'same' (on npm with this integrity) or 'clash' (on npm, other bytes).
// The workflow runs it in the pack job (a dry run shows it) and again before the attestation and the Release, so a clash
// stops the run before anything is public. / 只读：每个文件是 publish（npm 上没有）、same（有且完整性相同）或 clash（有，字节不同）。
// pack 任务里跑一次（演练也能看到），来源证明与 Release 之前再跑一次，所以冲突会在任何东西公开之前就停下。
export function npmPlan(dir, { root = ROOT, exec = execFileSync } = {}) {
  return releaseFiles(dir, { root }).map((f) => {
    let have = null
    try {
      have = JSON.parse(exec('npm', ['view', `${f.pkg}@${f.version}`, 'dist.integrity', '--json'], { encoding: 'utf8', stdio: 'pipe' }) || 'null')
    } catch (e) {
      if (!/E404|404 Not Found/.test(out(e))) throw new Error(`npm view ${f.pkg}@${f.version} failed: ${out(e).slice(0, 400)}`)
    }
    return { ...f, onNpm: have, action: have === null ? 'publish' : have === f.integrity ? 'same' : 'clash' }
  })
}

export function npmCheck(dir, { root = ROOT, exec = execFileSync, log = console.log } = {}) {
  const plan = npmPlan(dir, { root, exec })
  for (const f of plan) log(`${f.action}\t${f.pkg}@${f.version}${f.action === 'clash' ? `\ton npm: ${f.onNpm}, this file: ${f.integrity}` : ''}`)
  const clash = plan.filter((f) => f.action === 'clash')
  if (clash.length) throw new Error(`already on npm with other bytes: ${clash.map((f) => `${f.pkg}@${f.version}`).join(', ')}; bump their versions (a version on npm is never replaced)`)
  return plan
}

export function npmPublish(dir, { root = ROOT, exec = execFileSync, log = console.log } = {}) {
  const plan = npmPlan(dir, { root, exec })
  const clash = plan.find((f) => f.action === 'clash')
  if (clash) throw new Error(`${clash.pkg}@${clash.version} is already on npm with other bytes (${clash.onNpm}); bump its version`)
  const done = []
  for (const f of plan) {
    if (f.action === 'same') { log(`skip ${f.pkg}@${f.version}: already on npm with the same integrity`); done.push([f.pkg, 'same']); continue }
    exec('npm', ['publish', f.path, '--provenance', '--access', 'public'], { stdio: 'inherit' })
    log(`published ${f.pkg}@${f.version}`)
    done.push([f.pkg, 'published'])
  }
  return done
}

// GitHub Release: created once, with the seven tarballs and SHA256SUMS. On a rerun the existing release must hold exactly
// those files with the same SHA-256 (GitHub records each asset's digest); nothing is replaced or deleted.
// GitHub Release：只创建一次，附七个 tgz 与 SHA256SUMS。重跑时已有的 Release 必须正好是这些文件、SHA-256 相同（GitHub 记录每个资产的
// digest）；不替换、不删除任何东西。
export function githubRelease(tag, dir, notesFile, { root = ROOT, exec = execFileSync, log = console.log, repo = process.env.GITHUB_REPOSITORY } = {}) {
  if (!repo) throw new Error('GITHUB_REPOSITORY is not set')
  const files = releaseFiles(dir, { root })
  const want = new Map([...files.map((f) => [f.name, f.sha256]),
    [SUMS_NAME, createHash('sha256').update(readFileSync(join(dir, SUMS_NAME))).digest('hex')]])
  let existing = null
  try {
    existing = JSON.parse(exec('gh', ['api', `repos/${repo}/releases/tags/${tag}`], { encoding: 'utf8', stdio: 'pipe' }))
  } catch (e) {
    if (!/HTTP 404|Not Found/.test(out(e))) throw new Error(`gh api releases/tags/${tag} failed: ${out(e).slice(0, 400)}`)
  }
  if (existing) {
    const have = new Map((existing.assets ?? []).map((a) => [a.name, String(a.digest ?? '').replace(/^sha256:/, '')]))
    const same = have.size === want.size && [...want].every(([n, h]) => have.get(n) === h)
    if (!same) throw new Error(`release ${tag} already exists with other assets; it is never replaced from here`)
    log(`skip release ${tag}: it exists with the same ${want.size} files`)
    return 'same'
  }
  const version = tag.replace(/^v/, '')
  exec('gh', ['release', 'create', tag, ...files.map((f) => f.path), join(dir, SUMS_NAME),
    '--repo', repo, '--verify-tag', '--title', `TapeAPI ${version}`, '--notes-file', notesFile], { stdio: 'inherit' })
  log(`created release ${tag}`)
  return 'created'
}

function main(argv) {
  const [cmd, ...rest] = argv.slice(2)
  const flags = new Set(rest.filter((a) => a.startsWith('--')))
  const args = rest.filter((a) => !a.startsWith('--'))
  if (cmd === 'check' && (args.length === 1 || flags.has('--dry-run'))) {
    process.stdout.write(`version=${checkTag(flags.has('--dry-run') ? null : args[0], versionsOf())}\n`)
  } else if (cmd === 'pack' && args.length === 1) {
    const rows = pack(resolve(args[0]))
    process.stdout.write(sumsFile(rows))
  } else if (cmd === 'notes' && args.length === 2) {
    process.stdout.write(notes(args[0], resolve(args[1]), { allowMissing: flags.has('--allow-missing') }))
  } else if (cmd === 'github-release' && args.length === 3) {
    githubRelease(args[0], resolve(args[1]), resolve(args[2]))
  } else if (cmd === 'npm-check' && args.length === 1) {
    npmCheck(resolve(args[0]))
  } else if (cmd === 'npm-publish' && args.length === 1) {
    npmPublish(resolve(args[0]))
  } else {
    console.error('usage: node scripts/release-ci.mjs check <tag>|--dry-run | pack <dir> | notes <version> <dir> [--allow-missing] | github-release <tag> <dir> <notes> | npm-check <dir> | npm-publish <dir>')
    return 2
  }
  return 0
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv) } catch (e) { console.error(String(e?.message ?? e)); process.exitCode = 1 }
}
