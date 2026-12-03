// `tapeapi-verify task <thread.json> [--payment <recipient> <index>]` (1.7, EXPERIMENTAL): the container-agent thread check as a subcommand
// of the existing CLI, run in-process on the fake chain (runTask, as the AI part of this file's neighbour exports routesOf / route), and the
// differential that nothing else in the CLI changed: the 1.6 behaviour captured verbatim before the subcommand existed
// (fixtures/tapeapi-verify-1.6-baseline.json) is compared byte for byte with the real binary, spawned.
// Adversarial cases are named FIXED TV-xx; each was checked by removing the line that implements it (the test turns red).
// `task` 子命令：容器代理线程核验，在假链上进程内运行；以及"其余一切逐字不变"的差分：1.6 的行为在子命令出现之前原样记录，与真实二进制逐字节对比。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as A from '../src/agent-public.js'
import { runTask } from '../bin/tapeapi-verify.js'
import { PROCESSORS_SNAPSHOT } from '../src/processors-snapshot.js'
import { standardWorld, happyThread, mandateOf, mandateMsg, revocationMsg, revocationFile, deliverMsg, KEYS, addrOf, P, AG, S, TOKEN, ADDR, nowS, NOW } from './helpers/agent-chain.mjs'

const BIN = fileURLToPath(new URL('../bin/tapeapi-verify.js', import.meta.url))
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const TMP = mkdtempSync(join(tmpdir(), 'tapeapi-verify-task-'))
test.after(() => rmSync(TMP, { recursive: true, force: true }))
const file = (name, v) => { const p = join(TMP, name); writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p }
const spawn = (args) => { const r = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', timeout: 30_000, killSignal: 'SIGKILL' }); return { code: r.status, stdout: r.stdout, stderr: r.stderr } }
async function run(x, args) {
  let stdout = '', stderr = ''
  const code = await runTask(args, { api: x.api(), clock: () => NOW, out: (t) => { stdout += t }, err: (t) => { stderr += t } })
  return { code, stdout, stderr }
}
const HP = addrOf(KEYS.principalHolder)
const HEAD = 62_000_000
const MB = HEAD - 100

// 2.0 added exactly one option to the usage text, `--no-conform` (two lines, between --dev and --quiet). The 1.6 bytes are
// compared with those two lines taken out (and checked to be there, once, in that place), so the rest of the 1.6 output,
// stderr and exit status is still proved byte for byte the same. / 2.0 在用法文本里只多了 --no-conform 两行（在 --dev 与 --quiet 之间）：
// 取出这两行（并确认它们恰在此处出现一次）后与 1.6 的字节逐字比较，其余部分仍是逐字节相同。
const NO_CONFORM_LINES = '  --no-conform         resolve as 1.x did (createTapeAPI({ conform: false }), deprecated): only for a service that the\n' +
  '                       TAP-10 / TAP-11 resolution, the default since 2.0, refuses (for example an unpaid name: SITE_STATUS unpaid)\n'
// 2.0 also says, on the --dev line, that --dev makes the session's on-chain names resolve the 1.x way (two more lines). They are
// taken out the same way. / 2.0 还在 --dev 一行里写明 --dev 使本次的链上名字也按 1.x 解析（多两行），同样先取出。
const DEV_1_6 = '  --dev <url>          TESTING ONLY: read the manifest from a local sidecar, no on-chain identity check\n'
const DEV_2_0 = '  --dev <url>          TESTING ONLY: read the manifest from a local sidecar, no on-chain identity check. It also makes the\n' +
  '                       names this run reads on chain resolve the 1.x way (dev: true counts as conform: false); the\n' +
  '                       "resolution:" line says so\n'
// CHANGED in 3.0: strict is the default, so the --strict line became --no-strict (three lines) and the --request-usage
// note says what --no-strict sends. Each 3.0 text is checked to be there once and put back as the 1.6 text before the
// comparison. / CHANGED 3.0：严格成为默认，--strict 一行换成 --no-strict（三行），--request-usage 的说明随之改写；各自确认恰好出现一次后
// 换回 1.6 的文字再比较。
const STRICT_30 = [
  ['  --no-strict          only log a receipt that does not verify, and pass the answer on (the 2.x default). By default\n' +
   '                       (3.0) it becomes an error to the client (HTTP 502, or an error event in place of a stream\'s final\n' +
   '                       event); --strict is still accepted and changes nothing\n',
  '  --strict             a receipt that does not verify becomes an error to the client (HTTP 502, or an error\n' +
   '                       event in place of a stream\'s final event)\n'],
  ['                       A body that cannot be changed that way: refused, or sent as is with --no-strict\n',
   '                       A body that cannot be changed that way: refused with --strict, else sent as is\n'],
  ['                       一个 choices: [] 的块。无法这样改写的正文：拒绝；--no-strict 时原样发送\n',
   '                       一个 choices: [] 的块。无法这样改写的正文：--strict 时拒绝，否则原样发送\n'],
]
function without30Strict(text, what) {
  for (const [now, was] of STRICT_30) {
    assert.ok(text.includes(now) && text.indexOf(now) === text.lastIndexOf(now), `${what}: the 3.0 strict text appears once: ${now.slice(0, 40)}`)
    text = text.replace(now, was)
  }
  return text
}
function without20Option(text, what) {
  if (!text.includes('--dev <url>')) return text   // no usage text in it / 里面没有用法文本
  text = without30Strict(text, what)
  assert.ok(text.includes(DEV_2_0) && text.indexOf(DEV_2_0) === text.lastIndexOf(DEV_2_0), `${what}: the 2.0 --dev note appears once`)
  text = text.replace(DEV_2_0, DEV_1_6)
  const at = text.indexOf(NO_CONFORM_LINES)
  assert.ok(at > 0 && text.indexOf(NO_CONFORM_LINES, at + 1) === -1, `${what}: the 2.0 --no-conform lines appear once`)
  assert.match(text.slice(0, at), /--dev <url> {10}TESTING ONLY: read the manifest from a local sidecar, no on-chain identity check\n$/, `${what}: after --dev`)
  assert.ok(text.slice(at + NO_CONFORM_LINES.length).startsWith('  --quiet  '), `${what}: before --quiet`)
  return without25Option(text.slice(0, at) + text.slice(at + NO_CONFORM_LINES.length), what)
}
// CHANGED in 2.5: --save-requests (experimental, off by default) adds its lines right after --no-salt. They are taken out
// the same way (checked to be there once, in that place), so the rest is still the 1.6 bytes.
// CHANGED in 2.5：--save-requests 的几行紧接在 --no-salt 之后；同样先确认恰在此处出现一次再取出，其余仍与 1.6 逐字节相同。
const SAVE_REQUESTS_AT = '  --save-requests <dir>\n'
// CHANGED 3.0 (experimental, off by default): --policy and --budget-store add their lines right before
// --strip-session-headers. Taken out the same way (once, in that place) before the 2.5 check.
// CHANGED 3.0：--policy 与 --budget-store 的几行紧接在 --strip-session-headers 之前；同样先确认恰在此处出现一次再取出。
const POLICY_AT = '  --policy <file>      EXPERIMENTAL (3.0), off by default'
function without27Option(text, what) {
  const at = text.indexOf(POLICY_AT)
  assert.ok(at > 0 && text.indexOf(POLICY_AT, at + 1) === -1, `${what}: the 3.0 --policy lines appear once`)
  const end = text.indexOf('  --strip-session-headers\n', at)
  assert.ok(end > at, `${what}: before --strip-session-headers`)
  const lines = text.slice(at, end)
  assert.match(lines, /--budget-store <file>/)
  assert.match(lines, /实验性，默认关闭：你自己的策略文件/)
  assert.match(lines, /not an enforcement anyone else can rely on/)
  return text.slice(0, at) + text.slice(end)
}
function without25Option(text, what) {
  text = without27Option(text, what)
  const at = text.indexOf(SAVE_REQUESTS_AT)
  assert.ok(at > 0 && text.indexOf(SAVE_REQUESTS_AT, at + 1) === -1, `${what}: the 2.5 --save-requests lines appear once`)
  assert.match(text.slice(0, at), /characters are appended to a JSON body, so the request hash cannot be guessed\)\n$/, `${what}: right after --no-salt`)
  const end = text.indexOf('  --strip-session-headers\n', at)
  assert.ok(end > at, `${what}: before --strip-session-headers`)
  const lines = text.slice(at, end)
  assert.match(lines, /EXPERIMENTAL \(2\.5\), off by default/)
  assert.match(lines, /PRIVACY: these files hold your prompts/)
  assert.match(lines, /隐私：这些文件/)
  assert.equal(lines.split('\n').length - 1, 8, `${what}: eight lines`)
  return text.slice(0, at) + text.slice(end)
}

test('FIXED TV-01: nothing outside `task` changed: the 1.6 output, stderr and exit status are byte for byte the same, and --help only gained the task text', () => {
  const base = JSON.parse(readFileSync(new URL('./fixtures/tapeapi-verify-1.6-baseline.json', import.meta.url), 'utf8'))
  assert.equal(base.cases.length, 10)
  const put = (s) => s.replaceAll('@VERSION@', VERSION)
  for (const c of base.cases) {
    const r = spawn(c.args)
    const what = JSON.stringify(c.args)
    assert.equal(r.code, c.code, `${what}: exit status`)
    const stdout = without20Option(r.stdout, `${what} stdout`), stderr = without20Option(r.stderr, `${what} stderr`)
    if (c.args.includes('--help') || c.args.includes('-h')) {
      // the 1.6 help, verbatim, then the new text and nothing else
      assert.ok(stdout.startsWith(put(c.stdout)), `${what}: the 1.6 help is the beginning, unchanged`)
      const extra = stdout.slice(put(c.stdout).length)
      assert.match(extra, /^\ntapeapi-verify task \(experimental, 1\.7; not covered by the compatibility promise\)/)
      assert.match(extra, /tapeapi-verify task（实验性，1\.7/)
      assert.equal(stderr, '')
      assert.ok(r.stdout.includes(NO_CONFORM_LINES), `${what}: 2.0: the help names --no-conform`)
    } else {
      assert.equal(stdout, put(c.stdout), `${what}: stdout`)
      assert.equal(stderr, put(c.stderr), `${what}: stderr`)
      // 2.0: every usage mistake still prints the usage, now with --no-conform in it / 每个用法错误仍打印用法，现在其中有 --no-conform
      if (c.stderr.includes('--dev <url>')) assert.ok(r.stderr.includes(NO_CONFORM_LINES), `${what}: 2.0: the usage names --no-conform`)
    }
  }
})

// 2.0: the default resolution and --no-conform, as the proxy says them on stderr before it resolves anything (nodes that refuse
// the connection: no network is used) / 2.0：默认解析与 --no-conform，代理在解析之前先在 stderr 说明（节点拒绝连接：不访问网络）
test('2.0: tapeapi-verify says which resolution it uses (the TAP-10 / TAP-11 default, --no-conform, --dev) before resolving', () => {
  const nodes = ['--rpc', 'http://127.0.0.1:1,http://localhost:1,http://[::1]:1', '--port', '0']
  const d = spawn([...nodes, '11.1013.tape'])
  assert.equal(d.code, 1)
  assert.match(d.stderr, /^\[tapeapi-verify\] resolution: TAP-10 \/ TAP-11 \(the default since 2\.0; --no-conform for the 1\.x one\)\n/)
  assert.ok(!/DEPRECATED/.test(d.stderr), 'the default raises no deprecation warning')
  const o = spawn(['--no-conform', ...nodes, '11.1013.tape'])
  assert.equal(o.code, 1)
  assert.match(o.stderr, /\[tapeapi-verify\] resolution: 1\.x \(--no-conform: conform: false, deprecated\)\n/)
  assert.match(o.stderr, /\[tapeapi\] DEPRECATED: conform: false is the 1\.x resolution/)
  const v = spawn(['--dev', 'http://127.0.0.1:1', '--port', '0'])
  assert.equal(v.code, 1)
  assert.match(v.stderr, /\[tapeapi-verify\] resolution: 1\.x \(--dev\)\n/)
  assert.ok(!/DEPRECATED/.test(v.stderr), '--dev is the 1.x resolution without a deprecation warning')
})

test('the task usage: `task --help` prints only the task text and exits 0; `task` alone is a usage mistake (2)', () => {
  const h = spawn(['task', '--help'])
  assert.equal(h.code, 0)
  assert.match(h.stdout, /^tapeapi-verify task \(experimental, 1\.7/)
  assert.doesNotMatch(h.stdout, /a local proxy that verifies/)
  assert.match(h.stdout, /enforcement: none/)
  assert.match(h.stdout, /Exit status: 0 the thread verifies/)
  const none = spawn(['task'])
  assert.equal(none.code, 2)
  assert.match(none.stderr, /name the thread file/)
  assert.equal(none.stdout, '')
})

test('exit 2 is a usage mistake and exit 1 a runtime failure, and no chain is read for either', async () => {
  const x = standardWorld()
  const f = file('a.json', happyThread().messages)
  for (const args of [['--bogus'], [f, '--bogus'], ['a.json', 'b.json'], [f, '--payment'], [f, '--payment', AG], [f, '--payment', 'nope', '1'], [f, '--payment', AG, 'x'], [f, '--payment', AG, '-1'], [f, '--rpc']]) {
    const r = await run(x, args)
    assert.equal(r.code, 2, JSON.stringify(args))
    assert.match(r.stderr, /tapeapi-verify task:/)
    assert.equal(r.stdout, '')
  }
  assert.equal((await run(x, [file('notjson.json', 'not json')])).code, 2)
  assert.equal((await run(x, [file('obj.json', { a: 1 })])).code, 2)
  assert.equal((await run(x, [file('empty.json', [])])).code, 2)
  assert.equal((await run(x, [file('nums.json', [1, 2])])).code, 2)
  const missing = await run(x, [join(TMP, 'missing.json')])
  assert.equal(missing.code, 1)
  assert.match(missing.stderr, /cannot read .*missing\.json: ENOENT/)
  // the binary: --rpc with fewer than two operators is refused before anything is read, as for the proxy
  assert.equal(spawn(['task', f, '--rpc', 'http://a.example,http://a.example']).code, 2)
  assert.equal(spawn(['task', join(TMP, 'missing.json')]).code, 1)
  // a chain that cannot be read is a failure, never a verdict
  const dead = await runTask([f], { api: standardWorld().api({ fetch: async () => { throw new Error('connect ECONNREFUSED') } }), clock: () => NOW, out: () => {}, err: () => {} })
  assert.equal(dead, 1)
})

test('a thread that verifies: state, ok, enforcement none, not a self-hire, both parties as container and on-chain name, the manifest name marked untrusted', async () => {
  const real = PROCESSORS_SNAPSHOT[56].list[7]
  const evil = 'Official TapeAPI Agent' + String.fromCharCode(0x202e) + 'tnega' + String.fromCharCode(0x200b)
  const x = standardWorld({ circuits: real, agentName: evil })
  const r = await run(x, [file('ok.json', happyThread().messages)])
  assert.equal(r.code, 0, r.stdout + r.stderr)
  assert.equal(r.stderr, '')
  assert.match(r.stdout, /^state: {7}Settled$/m)
  assert.match(r.stdout, /^result: {6}ok$/m)
  assert.match(r.stdout, /^enforcement: none \(phase 0/m)
  assert.match(r.stdout, /^self-hire: {3}no$/m)
  assert.match(r.stdout, new RegExp(`^principal: {3}${P} {2}name 11\\.7\\.tape {2}holder 0x[0-9a-fA-F]{40}$`, 'm'))
  assert.match(r.stdout, new RegExp(`^agent: {7}${AG} {2}name 12\\.7\\.tape {2}signer 0x[0-9a-fA-F]{40}$`, 'mi'))
  assert.match(r.stdout, /manifest name \(untrusted: the agent wrote it, it is not an identity\): "Official TapeAPI Agenttnega"/)
  assert.doesNotMatch(r.stdout, /[‮​]/)
  assert.match(r.stdout, /^revocation: {2}none$/m)
  assert.match(r.stdout, /^problems: {4}none$/m)
  assert.match(r.stdout, /does NOT prove: that the calls were needed; that the answers were right/)
  assert.doesNotMatch(r.stdout, /badge|verified by|certified/i)
  // a processor outside the snapshot: since 1.8 the kit finds its number on the chain (TAP-10 §4.3 step 3), so the on-chain
  // name is printed, never the manifest name as a name / 快照外的处理器：1.8 起在链上找到处理器号，打印链上名，绝不把清单名当名字
  const y = standardWorld({ agentName: 'Official TapeAPI Agent' })
  const r2 = await run(y, [file('ok2.json', happyThread().messages)])
  assert.match(r2.stdout, new RegExp(`^agent: {7}${AG} {2}name 12\\.7\\.tape {2}signer`, 'mi'))
  assert.doesNotMatch(r2.stdout, /name Official/)
})

test('FIXED TV-02: a self-hire is printed as such (exit status still follows the thread: ok is 0)', async () => {
  const x = standardWorld({ agentHolderKey: KEYS.principalHolder })
  const r = await run(x, [file('self.json', happyThread().messages)])
  assert.equal(r.code, 0)
  assert.match(r.stdout, /^self-hire: {3}YES \(same-holder\): reputation rules should leave this thread out$/m)
})

test('FIXED TV-03: a thread that does not verify exits 1 and says why, in order: forged signature, delivered after a revocation, cap above 0, out of order', async () => {
  const x = standardWorld()
  const t = happyThread()
  const forged = { ...t.mandate, sig: mandateMsg(mandateOf(), KEYS.stranger).sig }
  const a = await run(x, [file('forged.json', [t.offer, t.accept, forged, t.deliver])])
  assert.equal(a.code, 1)
  assert.match(a.stdout, /^result: {6}NOT ok$/m)
  assert.match(a.stdout, /- not-signed-by-holder: /)
  const c = happyThread({ m: mandateOf({ scope: [{ provider: S, token: '0x' + '00'.repeat(20), cap: '7' }] }) })
  const b = await run(x, [file('cap.json', c.messages)])
  assert.equal(b.code, 1)
  assert.match(b.stdout, /- phase0-no-funds: /)
  // a site revocation issued before the delivery: the delivery is refused (draft §7.5; mandate-revoked is not a thread
  // problem); one issued after the delivery and before the verdict leaves the thread Settled
  const y = standardWorld()
  revocationFile(y, { mandateHashes: [t.mandateHash], issued: t.deliver.receipt.ts - 30 })
  const d = await run(y, [file('revoked.json', t.messages)])
  assert.equal(d.code, 1)
  assert.match(d.stdout, /- message-after-revocation: /)
  assert.doesNotMatch(d.stdout, /mandate-revoked/)
  // the accept itself was signed after R: the second pass refuses it, so the mandate is never applied and the
  // thread ends Cancelled / accept 也签在 R 之后：第二遍拒收，授权书未应用，线程最后为 Cancelled
  assert.match(d.stdout, /^state: {7}Cancelled$/m)
  assert.match(d.stdout, /^revocation: {2}at \d+ \(site\); agent messages signed after it are refused$/m)
  const z = standardWorld()
  revocationFile(z, { mandateHashes: [t.mandateHash], issued: t.deliver.receipt.ts })
  const g = await run(z, [file('revoked-late.json', t.messages)])
  assert.equal(g.code, 0)
  assert.match(g.stdout, /^state: {7}Settled$/m)
  const e = await run(x, [file('order.json', [t.accept, t.offer])])
  assert.equal(e.code, 1)
  assert.match(e.stdout, /- out-of-order: /)
  // a revocation message in the thread is printed as the cancelled state
  const f = await run(standardWorld(), [file('cancel.json', [t.offer, t.accept, t.mandate, revocationMsg({ mandateHashes: [t.mandateHash] })])])
  assert.equal(f.code, 0)
  assert.match(f.stdout, /^state: {7}Cancelled$/m)
  assert.match(f.stdout, /^revocation: {2}at \d+ \(message\); agent messages signed after it are refused$/m)
})

// a payment for the thread: the transfer, then the message that attaches it
function paid(x, { from = P, to = AG, wallet = HP, amount = '1000', body, attachments, tb = MB - 10, mb = MB, thread = happyThread() } = {}) {
  const verdictHash = A.verdictHashOf(56, ADDR.hub, thread.acceptance.verdict)
  const tx = x.erc20Transfer({ payer: HP, to: AG, amount, block: tb })
  const list = attachments ?? [{ type: 'erc20', chainId: 56, token: TOKEN.toLowerCase(), amount, tx }]
  const sent = x.send({ from, wallet, to, content: A.encodeContent({ body: body ?? `payment for the verdict ${verdictHash}`, attachments: list }), block: mb })
  return { index: sent.index, thread, verdictHash }
}

test('--payment: the thread and its payment are both ok: exit 0, the §19 result per attachment, and whether the message names the verdict', async () => {
  const x = standardWorld()
  const { index, thread } = paid(x)
  const r = await run(x, [file('p.json', thread.messages), '--payment', AG, String(index)])
  assert.equal(r.code, 0, r.stdout + r.stderr)
  assert.match(r.stdout, new RegExp(`^payment: {5}message ${index} in the inbox of ${AG}: ok$`, 'm'))
  assert.match(r.stdout, /erc20 0x[0-9a-f]{40} 1000 in 0x[0-9a-f]{64}: ok/)
  assert.match(r.stdout, /the message body names the thread's verdictHash \(information only\)/)
  const x2 = standardWorld()
  const p2 = paid(x2, { body: 'thanks' })
  const r2 = await run(x2, [file('p2.json', p2.thread.messages), '--payment', AG, String(p2.index)])
  assert.equal(r2.code, 0)
  assert.match(r2.stdout, /does not name the thread's verdictHash \(information only\)/)
})

test('FIXED TV-04: --payment is not ok when the message is for someone else than the agent, from someone else than the principal, carries no attachment, or the §19 check says anything but ok', async () => {
  const OTHER = '0x' + 'c9'.repeat(20)
  const cases = [
    ['a message to the provider, not the agent', (x) => { const p = paid(x, { to: S }); return { ...p, recipient: S } }, /is not the thread's agent/],
    ['a message from another container', (x) => paid(x, { from: OTHER }), /not the thread's principal/],
    ['no asset attachment', (x) => paid(x, { attachments: [] }), /carries no asset attachment/],
    ['a transfer more than an hour older than the message', (x) => paid(x, { tb: MB - 3700 }), /: stale \(step 12\)/],
    ['an amount that is not the one transferred', (x) => paid(x, { attachments: [{ type: 'erc20', chainId: 56, token: TOKEN.toLowerCase(), amount: '999', tx: x.erc20Transfer({ payer: HP, to: AG, amount: '1000', block: MB - 10 }) }] }), /: mismatch \(step 6\)/],
  ]
  for (const [what, make, re] of cases) {
    const x = standardWorld()
    const p = make(x)
    const r = await run(x, [file('p.json', p.thread.messages), '--payment', p.recipient ?? AG, String(p.index)])
    assert.equal(r.code, 1, what)
    assert.match(r.stdout, /: NOT ok$/m, what)
    assert.match(r.stdout, re, what)
    assert.match(r.stdout, /^result: {6}ok$/m, `${what}: the thread itself is fine`)
  }
  // a thread that is not ok does not become ok because its payment is
  const x = standardWorld()
  const t = happyThread()
  const p = paid(x, { thread: t })
  const bad = file('bad.json', [t.offer, t.accept, { ...t.mandate, sig: mandateMsg(mandateOf(), KEYS.stranger).sig }, t.deliver])
  const r = await run(x, [bad, '--payment', AG, String(p.index)])
  assert.equal(r.code, 1)
  assert.match(r.stdout, /^payment: {5}message \d+ in the inbox of \S+: ok$/m)
  // a message that is not there / a sealed one cannot be read: not ok, not a crash
  const r2 = await run(standardWorld(), [file('p.json', t.messages), '--payment', AG, '5'])
  assert.equal(r2.code, 1)
})

test('FIXED TV-05: --payment is not ok when the agent is not a minted #ID (nobody could ever move what is sent to its address)', async () => {
  const x = standardWorld()
  const p = paid(x)
  x.chain.state.owners.delete('12')   // the agent's circuit has no holder: ownerOf reverts
  const r = await run(x, [file('unminted.json', p.thread.messages), '--payment', AG, String(p.index)])
  assert.equal(r.code, 1)
  assert.match(r.stdout, /^result: {6}NOT ok$/m)
  assert.match(r.stdout, /- agent-unresolvable: .*ownerOf/)
  assert.match(r.stdout, /not a minted TapeOut container/)
  assert.match(r.stdout, /^payment: {5}message \d+ in the inbox of \S+: NOT ok$/m)
})

test('the new thread problems are printed: an agent that does not resolve, a delivery signed before the accept', async () => {
  const t = happyThread()
  // the agent's manifest is gone from its site
  const x = standardWorld()
  x.chain.state.files.delete(`${AG.toLowerCase()}:.well-known/tapeapi.json`)
  const a = await run(x, [file('unres.json', t.messages)])
  assert.equal(a.code, 1)
  assert.match(a.stdout, /- agent-unresolvable: /)
  // a delivery whose signing time is before the accept's
  const y = standardWorld()
  const early = deliverMsg({ mandateHash: t.mandateHash, ts: nowS() - 30 })
  const accept = { ...t.accept }
  const b = await run(y, [file('early.json', [t.offer, accept, t.mandate, early])])
  assert.equal(b.code, 1)
  assert.match(b.stdout, /- deliver-before-accept: /)
})

test('the thread is judged at the injected clock, never the wall clock: a delivery nobody accepted is "unaccepted" only once its own exp has passed', async () => {
  const t = happyThread()
  const f = file('undecided.json', [t.offer, t.accept, t.mandate, t.deliver])
  const at = async (clock) => { let stdout = ''; const code = await runTask([f], { api: standardWorld().api(), clock, out: (x) => { stdout += x }, err: () => {} }); return { code, stdout } }
  const now = await at(() => NOW)
  assert.equal(now.code, 0)
  assert.doesNotMatch(now.stdout, /^unaccepted:/m)
  const later = await at(() => NOW + 2 * 3600)
  assert.match(later.stdout, /^unaccepted: {2}yes/m)
})
// test-tier: integration (child process)
