// @tapeapi/vectors: every file is a byte-for-byte copy of its source, the sums and the manifest agree, the pins already in
// this repository name the same bytes, each draft's status is the snapshot's, the numbers survive a JSON round trip, and the
// package publishes only what it should. Network-free.
// 向量包：每个文件都是来源的逐字节副本，校验和与清单一致，仓库里已有的钉值指向同样的字节，草案状态与快照一致，数字经 JSON
// 往返不变，发布包只含应有的文件。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { check, plan, TAPS } from '../scripts/sync.mjs'
import { SUITES } from '../src/suites.js'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(PKG, '..')
const M = JSON.parse(readFileSync(join(PKG, 'manifest.json'), 'utf8'))
const entry = (path) => M.entries.find((e) => e.path === path)

test('every copy, sum and manifest entry agrees, and the repository files they copy are unchanged', () => {
  assert.deepEqual(check(), [])
  assert.equal(M.entries.length, plan().length)
  for (const e of M.entries) assert.match(e.sha256, /^[0-9a-f]{64}$/, e.path)
})

test('the pins this repository already holds name the same bytes as the package', () => {
  const pp = JSON.parse(readFileSync(join(ROOT, 'passport/package.json'), 'utf8')).tapeapi.draft
  const passport = entry('files/taps/pr83/assets/tap-draft-agent-passport/vectors.json')
  assert.equal(passport.sha256, pp.vectorsSha256)
  assert.equal(passport.follows.head, pp.head)
  assert.equal(passport.source.commit, pp.head)
  const pcTest = readFileSync(join(ROOT, 'policy-circuit/test/policy-circuit-vectors.test.mjs'), 'utf8')
  const pcSha = pcTest.match(/const VECTORS_SHA256 = '([0-9a-f]{64})'/)[1]
  const pc = entry('files/taps/pr84/assets/tap-draft-policy-circuit-gate/vectors.json')
  assert.equal(pc.sha256, pcSha)
  assert.ok(pc.follows.head.startsWith(pcTest.match(/head ([0-9a-f]{7})/)[1]), 'the head the policy-circuit test names')
  // As draft #77 prints it under Test Cases (8,945 bytes). / 草案 #77 在 Test Cases 下写的值。
  const vg = entry('files/taps/pr77/assets/tap-draft-visitor-grants/visitor-grant.json')
  assert.deepEqual([vg.sha256, vg.bytes], ['c4ec082b2e2c048aec41002f009d626746679db30719f956a3ab343b6964be3c', 8945])
})

test('each TAP and draft is described by the status the TAP status snapshot gives it', { skip: !existsSync(join(ROOT, 'scripts/tap-status-snapshot.json')) && 'no snapshot in this copy' }, () => {
  const snap = JSON.parse(readFileSync(join(ROOT, 'scripts/tap-status-snapshot.json'), 'utf8'))
  const byPr = new Map(snap.prs.map((p) => [p.pr, p]))
  for (const e of M.entries.filter((x) => x.follows?.pr)) {
    const p = byPr.get(e.follows.pr)
    assert.ok(p, `#${e.follows.pr} is in the snapshot`)
    assert.equal(e.follows.state, p.state, e.path)
    if (p.state === 'merged') assert.equal(e.follows.text, p.tap, e.path)
    else assert.equal(e.follows.head, TAPS.refs[`pr${e.follows.pr}`], e.path)
    assert.ok(M.states[e.follows.state].startsWith(snap.states[e.follows.state].split(' / ')[0]), `${e.follows.state}: the snapshot's own phrase`)
  }
})

// Every number literal of a file a suite sends must come back after JSON.parse and JSON.stringify as the same value and
// in the same kind of literal (with a fraction or an exponent, or without): a parser such as Python's json reads 1.0 as a
// float and 1 as an integer, and the passport draft's canonicalJson depends on that. 1e-07 arriving as 1e-7 is the same.
// 套件发送的文件里，每个数字字面量经 JSON 往返后必须值相同、且字面量种类相同（带小数或指数与否）：Python json 把 1.0 读成浮点、
// 1 读成整数，护照草案的 canonicalJson 依赖这一点。1e-07 变成 1e-7 不算变化。
function numberLiterals(text) {
  const out = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') { for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === '\\') i++; continue }
    if (ch === '-' || (ch >= '0' && ch <= '9')) { const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 64)); out.push(m[0]); i += m[0].length - 1 }
  }
  return out
}
// The literals whose value or kind the JSON round trip would change: an integer must come back as the same text
// (9007199254740993 would come back as ...992), a fraction or exponent form as the same number with a fraction or exponent.
// JSON 往返会改变值或种类的字面量：整数必须原样回来（9007199254740993 会变成 ...992），小数或指数形式须值相同且仍带小数或指数。
const changedLiterals = (text) => numberLiterals(text).filter((n) => {
  const back = JSON.stringify(JSON.parse(n))
  return /[.eE]/.test(n) ? !/[.eE]/.test(back) || Number(back) !== Number(n) : back !== n
})
test('the numbers of every file a suite sends survive the JSON round trip', () => {
  assert.deepEqual(changedLiterals('{"a":9007199254740993,"b":1.0,"c":"9007199254740993","d":1e-07,"e":12,"f":-0.5}'), ['9007199254740993', '1.0'])
  for (const f of new Set(SUITES.map((s) => s.file))) assert.deepEqual([...new Set(changedLiterals(readFileSync(join(PKG, f), 'utf8')))], [], f)
})

test('package.json: name, version, not private, a bin, the files list; LICENSE is the root LICENSE', () => {
  const p = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))
  assert.equal(p.name, '@tapeapi/vectors')
  assert.equal(p.version, '0.1.0')
  assert.equal(p.private, false)
  assert.deepEqual(p.bin, { 'tapeapi-conform-run': 'bin/tapeapi-conform-run.js' })
  assert.equal(p.repository.directory, 'vectors')
  assert.equal(p.dependencies, undefined, 'the checker depends on nothing')
  assert.equal(readFileSync(join(PKG, 'LICENSE'), 'utf8'), readFileSync(join(ROOT, 'LICENSE'), 'utf8'))
  assert.ok(readFileSync(join(PKG, 'bin/tapeapi-conform-run.js'), 'utf8').startsWith('#!/usr/bin/env node\n'))
  assert.ok(statSync(join(PKG, 'bin/tapeapi-conform-run.js')).mode & 0o100, 'the bin is executable')
})

test('npm pack publishes the checker, the examples, the vector files and the manifest, never the build script or the tests', () => {
  const out = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: PKG, encoding: 'utf8', env: { ...process.env, npm_config_workspace: '', npm_config_workspaces: '' }, timeout: 300_000, killSignal: 'SIGKILL', maxBuffer: 64 << 20,
  })
  const files = JSON.parse(out)[0].files.map((f) => f.path).sort()
  for (const f of files) assert.match(f, /^(bin\/tapeapi-conform-run\.js|src\/(suites|run)\.js|examples\/(sdk|verify|wrong)-impl\.mjs|files\/.+|manifest\.json|SHA256SUMS|IMPLEMENTING\.md|README\.md|LICENSE|package\.json)$/, `unexpected file in the tarball: ${f}`)
  for (const e of M.entries) assert.ok(files.includes(e.path), `${e.path} is published`)
  for (const f of ['bin/tapeapi-conform-run.js', 'src/suites.js', 'src/run.js', 'manifest.json', 'SHA256SUMS', 'IMPLEMENTING.md', 'README.md', 'LICENSE']) assert.ok(files.includes(f), f)
})

test('the checker imports nothing but Node built-ins (any language can be checked without the SDK)', () => {
  for (const f of ['bin/tapeapi-conform-run.js', 'src/suites.js', 'src/run.js']) {
    const text = readFileSync(join(PKG, f), 'utf8')
    for (const m of text.matchAll(/^\s*import\s[^'"]*['"]([^'"]+)['"]/gm)) assert.ok(m[1].startsWith('node:') || m[1].startsWith('../src/') || m[1].startsWith('./'), `${f} imports ${m[1]}`)
    assert.doesNotMatch(text, /from '@tapeapi\/|import\('@tapeapi\//, f)
  }
})

test('the package text uses none of the words the project does not use about itself', () => {
  const words = /approved|adopted|certified|partner|audited|mainnet-ready|became the standard|通过|采用|成为标准|认证|合作伙伴|已审计|主网可用|批准/i
  const texts = ['README.md', 'IMPLEMENTING.md', 'package.json', 'bin/tapeapi-conform-run.js', 'src/suites.js', 'src/run.js', 'examples/sdk-impl.mjs', 'examples/verify-impl.mjs', 'examples/wrong-impl.mjs', 'scripts/sync.mjs', 'manifest.json']
  for (const f of texts) {
    // "merging is not adoption" is the required disclaimer, not a claim / 「合并不等于被采纳」是规定的说明，不是声称
    const t = readFileSync(join(PKG, f), 'utf8')
    assert.doesNotMatch(t, words, f)
  }
  assert.ok(readdirSync(join(PKG, 'test')).every((n) => n.endsWith('.test.mjs')))
})

test('IMPLEMENTING.md lists every suite with its case count, text and file, and the total', async () => {
  const { casesOf } = await import('../src/suites.js')
  const all = casesOf()
  const doc = readFileSync(join(PKG, 'IMPLEMENTING.md'), 'utf8')
  let prev = null
  for (const s of SUITES) {
    const row = doc.match(new RegExp(`^\\| \`${s.name.replace('.', '\\.')}\` \\| (\\d+) \\| ([^|]+) \\| ([^|]+) \\|$`, 'm'))
    assert.ok(row, `${s.name} has a row`)
    assert.equal(Number(row[1]), all.cases.filter((c) => c.suite === s.name).length, s.name)
    const file = row[3].trim() === 'same file' ? prev : row[3].trim().replace(/`/g, '')
    assert.equal(file, s.file, s.name)
    prev = file
  }
  assert.match(doc, new RegExp(`^${all.cases.length} cases\\. Six vector entries are not run`, 'm'))
  assert.equal(all.notRun.length, 6)
})
// test-tier: integration (child process)
