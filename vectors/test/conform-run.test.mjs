// tapeapi-conform-run end to end: the SDK example agrees with every case, the deliberately wrong example is caught on
// exactly its high-s cases, the program never receives an expected value, and every way a program can misbehave (no
// answer, not JSON, two answers, an unknown id, a crash, a hang, skips) is counted, never taken as agreement. Network-free.
// 端到端：SDK 示例与全部用例一致；故意写错的示例恰好在高 s 用例上被抓到；被测程序收不到期望值；程序的各种异常（不答、
// 非 JSON、答两次、未知 id、崩溃、卡住、跳过）都计数，绝不当成一致。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { casesOf, caseLine, SUITES } from '../src/suites.js'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const BIN = join(PKG, 'bin/tapeapi-conform-run.js')
const run = (args) => spawnSync(process.execPath, [BIN, ...args], { cwd: PKG, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 300_000, killSignal: 'SIGKILL' })
const prog = (src) => ['--', process.execPath, '--input-type=module', '-e', src]
const ALL = casesOf()

test('239 cases in 17 suites; 6 vector entries cannot be carried as JSON', () => {
  assert.equal(ALL.cases.length, 239)
  assert.equal(ALL.suites.length, 17)
  assert.deepEqual(ALL.notRun.map((n) => n.id), [
    'tapi21.canon/negative/8', 'tapi21.canon/negative/9', 'tapi21.canon/negative/10', 'tapi21.canon/negative/11',
    'tap11.content-signature/invalid/0', 'tapi20.content/moved',
  ])
  const list = run(['--list'])
  assert.equal(list.status, 0)
  for (const s of SUITES) assert.match(list.stdout, new RegExp(`^${s.name.replace('.', '\\.')}\\s`, 'm'))
})

test('the SDK example agrees with every case: exit 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'conform-'))
  try {
    const r = run(['--json', join(dir, 'r.json'), '--', process.execPath, 'examples/sdk-impl.mjs'])
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /^239 equal, 0 differ, 0 unanswered, 0 skipped, of 239 cases; 0 protocol problems; 6 vector entries not run$/m)
    const rep = JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8'))
    assert.deepEqual(rep.counts, { total: 239, pass: 239, fail: 0, skip: 0, missing: 0, protocol: 0 })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

// 3.2: the example on @tapeapi/verify alone agrees with every case of the ten suites verify covers, and skips only the
// passport operations. / 3.2：只基于 @tapeapi/verify 的示例在 verify 覆盖的十个套件上全部一致，只跳过护照相关的操作。
const VERIFY_SUITES = ['tap11.canonical-json', 'tap13.canonical-json-extra', 'tapi21.canon', 'tap11.delegation', 'tapi20.delegation',
  'tap11.content-signature', 'tapi20.content', 'tap13.envelope', 'tapi21.envelope', 'tapi22.voucher']
test('the @tapeapi/verify example agrees with every case of the ten suites verify covers: exit 0', () => {
  const dir = mkdtempSync(join(tmpdir(), 'conform-'))
  try {
    const r = run(['--json', join(dir, 'r.json'), ...VERIFY_SUITES.flatMap((s) => ['--suite', s]), '--', process.execPath, 'examples/verify-impl.mjs'])
    assert.equal(r.status, 0, r.stdout + r.stderr)
    assert.match(r.stdout, /^87 equal, 0 differ, 0 unanswered, 0 skipped, of 87 cases; 0 protocol problems; 6 vector entries not run$/m)
    const rep = JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8'))
    assert.deepEqual(rep.counts, { total: 87, pass: 87, fail: 0, skip: 0, missing: 0, protocol: 0 })
    assert.equal(casesOf(VERIFY_SUITES).suites.length, 10)
    const all = run(['--allow-skip', '--json', join(dir, 'all.json'), '--', process.execPath, 'examples/verify-impl.mjs'])
    assert.equal(all.status, 0, all.stdout + all.stderr)
    const counts = JSON.parse(readFileSync(join(dir, 'all.json'), 'utf8')).counts
    assert.deepEqual(counts, { total: 239, pass: 87, fail: 0, skip: 152, missing: 0, protocol: 0 }, 'only the 152 passport cases are skipped')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('the deliberately wrong example (it accepts high-s signatures) is caught on exactly its three high-s cases: exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'conform-'))
  try {
    const r = run(['--json', join(dir, 'r.json'), '--', process.execPath, 'examples/wrong-impl.mjs'])
    assert.equal(r.status, 1)
    const rep = JSON.parse(readFileSync(join(dir, 'r.json'), 'utf8'))
    const bad = rep.results.filter((x) => x.status !== 'pass')
    assert.deepEqual(bad.map((x) => x.id), ['tap11.delegation/invalid/2', 'tap13.envelope/signatureEncoding/1', 'passport.listing/listing-signature-high-s'])
    for (const b of bad) assert.deepEqual(b.diffs.map((d) => [d.field, d.expected]), [['recoversTo', null]], b.id)
    assert.match(r.stdout, /^DIFF tap11\.delegation\/invalid\/2  \[TAP-11 §4\]\n    recoversTo: expected null\n {16}got      "0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A"$/m)
    assert.match(r.stdout, /^236 equal, 3 differ/m)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('the program never receives an expected value: --cases prints { id, op, input } only', () => {
  const r = run(['--cases'])
  assert.equal(r.status, 0)
  const lines = r.stdout.trim().split('\n')
  assert.equal(lines.length, 239)
  const byId = new Map(ALL.cases.map((c) => [c.id, c]))
  for (const l of lines) {
    const o = JSON.parse(l)
    assert.deepEqual(Object.keys(o), ['id', 'op', 'input'])
    const c = byId.get(o.id)
    assert.equal(l, caseLine(c))
    // a computed value of the vector is not in what the program reads, unless the vector gives it as an input
    // 向量里需要计算的值不出现在程序读到的内容里，除非向量把它作为输入给出
    for (const k of ['digest', 'structHash', 'keccak256', 'canonical', 'personalDigest', 'preimage', 'state']) {
      const want = c.expected[k]
      if (typeof want === 'string' && !(k in o.input)) assert.ok(!l.includes(JSON.stringify(want)) || c.op === 'canonical-json-text', `${o.id}: ${k} is in the case`)
    }
  }
})

const VOUCHER = ['--suite', 'tapi22.voucher']
test('an answer for no case, or no answer at all, is never agreement', () => {
  const none = run([...VOUCHER, ...prog("process.stdin.resume(); process.stdin.on('end', () => {})")])
  assert.equal(none.status, 1)
  assert.match(none.stdout, /^MISSING tapi22\.voucher\/0  \[TAPI-22 §3\.1\]: no answer$/m)
  assert.match(none.stdout, /0 equal, 0 differ, 3 unanswered, 0 skipped, of 3 cases/)
  const stray = run([...VOUCHER, ...prog("console.log('not json'); console.log(JSON.stringify({ id: 'nope', output: {} })); console.log('[1]')")])
  assert.equal(stray.status, 1)
  assert.match(stray.stdout, /^PROTOCOL not JSON: not json$/m)
  assert.match(stray.stdout, /^PROTOCOL answer for an unknown case: nope$/m)
  assert.match(stray.stdout, /^PROTOCOL no string id: \[1\]$/m)
})

// A program that answers each case from sdk-impl, with a twist / 用 sdk-impl 回答每个用例，再加一点变化
const via = (twist) => prog(`
import { createInterface } from 'node:readline'
import { answer } from ${JSON.stringify(join(PKG, 'examples/sdk-impl.mjs'))}
for await (const line of createInterface({ input: process.stdin })) { const a = await answer(line); ${twist} }`)

test('two answers for one case fail it; a crash after answering everything is still a failed run', () => {
  const twice = run([...VOUCHER, ...via('console.log(JSON.stringify(a)); console.log(JSON.stringify(a))')])
  assert.equal(twice.status, 1)
  assert.match(twice.stdout, /^PROTOCOL second answer for tapi22\.voucher\/0$/m)
  assert.match(twice.stdout, /0 equal, 3 differ/)
  const crash = run([...VOUCHER, ...via("console.log(JSON.stringify(a)); if (a.id.endsWith('/2')) process.exit(3)")])
  assert.equal(crash.status, 1)
  assert.match(crash.stdout, /3 equal, 0 differ, 0 unanswered, 0 skipped, of 3 cases; 1 protocol problems/)
  assert.match(crash.stdout, /^PROTOCOL the program exited with code 3$/m)
  const fine = run([...VOUCHER, ...via('console.log(JSON.stringify(a))')])
  assert.equal(fine.status, 0, fine.stdout)
})

test('an error answer and a wrong value are differences; a refusal where the vector has an answer is one too', () => {
  const r = run(['--suite', 'tap11.canonical-json', ...via("console.log(JSON.stringify(a.id.endsWith('/0') ? { id: a.id, error: 'boom' } : a.id.endsWith('/1') ? { id: a.id, output: { ...a.output, reject: true } } : a.id.endsWith('/2') ? { id: a.id, output: { ...a.output, keccak256: '0x00' } } : a))")])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /^DIFF tap11\.canonical-json\/0 .*\n {4}\(error\): expected .*\n.*got +"boom"$/m)
  assert.match(r.stdout, /^DIFF tap11\.canonical-json\/1 .*\n {4}reject: expected \(absent\)$/m)
  assert.match(r.stdout, /^DIFF tap11\.canonical-json\/2 .*\n {4}keccak256: expected "0x/m)
  assert.match(r.stdout, /10 equal, 3 differ/)
})

test('hex is compared without regard to case; nothing else is', () => {
  const r = run([...VOUCHER, ...via('if (a.output) a.output.recoversTo = a.output.recoversTo.toUpperCase().replace(/^0X/, "0x"); console.log(JSON.stringify(a))')])
  assert.equal(r.status, 0, r.stdout)
  const p = run(['--suite', 'passport.resolution', ...via('if (a.output) a.output.state += "!"; console.log(JSON.stringify(a))')])
  assert.equal(p.status, 1)
  assert.match(p.stdout, /0 equal, 97 differ/)
})

test('skips fail the run unless --allow-skip; a run with nothing equal never exits 0', () => {
  const half = via("console.log(JSON.stringify(a.id.endsWith('/0') ? { id: a.id, skip: 'not yet' } : a))")
  const r = run([...VOUCHER, ...half])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /2 equal, 0 differ, 0 unanswered, 1 skipped/)
  assert.equal(run([...VOUCHER, '--allow-skip', ...half]).status, 0)
  assert.equal(run([...VOUCHER, '--allow-skip', ...via("console.log(JSON.stringify({ id: a.id, skip: 'no' }))")]).status, 1)
})

test('a program that hangs is stopped at --timeout and the run fails', () => {
  const r = run([...VOUCHER, '--timeout', '1', ...prog('setInterval(() => {}, 1000)')])
  assert.equal(r.status, 1)
  assert.match(r.stdout, /^PROTOCOL stopped after 1000 ms$/m)
})

test('usage errors exit 2: an unknown option, an unknown suite, no program, a program that cannot start', () => {
  assert.equal(run(['--nope']).status, 2)
  const s = run(['--suite', 'tap99', '--', 'true'])
  assert.equal(s.status, 2)
  assert.match(s.stderr, /no such suite: tap99/)
  assert.equal(run(['--suite', 'passport']).status, 2)
  const missing = run([...VOUCHER, '--', join(PKG, 'no-such-program')])
  assert.equal(missing.status, 1)
  assert.match(missing.stdout, /^PROTOCOL could not start /m)
})

test('--suite selects a suite or every suite under a prefix', () => {
  assert.equal(casesOf(['passport']).cases.length, 152)
  assert.equal(casesOf(['tap11']).cases.length, 28)
  assert.equal(casesOf(['tap11.delegation', 'tapi20.delegation']).cases.length, 15)
})
// test-tier: integration (child process)
