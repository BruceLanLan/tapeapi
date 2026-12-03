// 3.3: createReviewKit, createAgentKit and createTapeAPI take an injected implementation (`payment`), and with one the
// results are the same as without. Without one: createAgentKit uses the SDK's own plans through pay-compat.js (with no
// notice since the 4.0 candidate, fused, withdrew agent-kit-plans); since the 3.3 core modules, createReviewKit and createTapeAPI use them (inbox-reader.js, usd-quote.js)
// with no notice (deprecation-4.0.test.mjs checks the notices in a child process). Network-free: the fake chain of
// helpers/agent-chain.mjs.
// 3.3：三处都接受注入的实现（`payment`），注入后结果与不注入完全相同。不注入时：createAgentKit 经 pay-compat.js 用 SDK 自带的计划
//（4.0 候选（融合）收回 agent-kit-plans 后不再发提示）；3.3 的核心模块起，createReviewKit 与 createTapeAPI 用核心模块（inbox-reader.js、usd-quote.js），不发提示（提示由
// deprecation-4.0.test.mjs 在子进程里查）。不联网：helpers/agent-chain.mjs 的假链。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as R from '@tapeapi/sdk/review'
import * as AG_PUBLIC from '@tapeapi/sdk/agent'
import * as sig from '../src/sig.js'
import { receiptOf, hashReceipt } from '../src/mcp.js'
import { standardWorld, KEYS, addrOf, AG, P, S, ADDR, NOW } from './helpers/agent-chain.mjs'

const HUB = ADDR.hub
const ep = (c) => R.endpointId(56, c)
const HEAD = 62_000_000
let nonceSeq = 0
function answer() {
  const rid = R.reviewRequestId(AG, String(++nonceSeq).padStart(32, '0'))
  const method = 'read', params = { block: 1 }, body = { holders: 3 }, ts = NOW - 600
  const envelope = { container: S, id: rid, ts, ok: true, result: body, sig: sig.signResponse({ container: S, id: rid, method, params, ok: true, body, ts }, KEYS.providerSigner) }
  return { kind: 'response', receipt: hashReceipt(receiptOf({ envelope, method, params, circuits: ADDR.circuits, tokenId: 13 })) }
}
function record() {
  const b = R.makeReview({ reviewer: ep(AG), reviewee: ep(S), kind: 1, score: 5, evidence: answer(), issued: NOW - 60, hub: HUB })
  return { review: b.review, sig: R.signReview(b.review, KEYS.agentHolder, { hub: HUB }), evidence: b.evidence }
}

test('3.3 createReviewKit({ payment: { createPaymentKit } }): readReviewMessages reads the inbox through it, with the same result as the implicit path', async () => {
  const x = standardWorld()
  const rec = record()
  x.send({ from: AG, wallet: addrOf(KEYS.agentHolder), to: S, content: R.reviewMessageContent(rec), block: HEAD - 1000 })
  x.send({ from: P, wallet: addrOf(KEYS.principalHolder), to: S, content: R.reviewMessageContent(rec), block: HEAD - 998 })
  const made = []
  const createPaymentKit = (api, o) => { made.push(api.chainId); return AG_PUBLIC.createPaymentKit(api, o) }
  const injected = await R.createReviewKit(x.api(), { clock: () => NOW, payment: { createPaymentKit } }).readReviewMessages(S)
  const implicit = await R.createReviewKit(x.api(), { clock: () => NOW }).readReviewMessages(S)
  assert.deepEqual(made, [56], 'one payment kit, for the hub chain')
  assert.deepEqual(injected, implicit)
  assert.deepEqual([injected.count, injected.items.length, injected.skipped], [2, 1, [{ inboxIndex: 1, why: 'not-from-the-reviewer' }]])
})

test('3.3 createReviewKit: a payment option that is not { createPaymentKit } is refused, and a function that makes no payment kit of this SDK too', async () => {
  const x = standardWorld()
  for (const payment of [null, 'pay', 1]) assert.throws(() => R.createReviewKit(x.api(), { payment }), { code: 'INVALID_ARGUMENT', message: 'payment must be an object, such as { createPaymentKit }' })
  assert.throws(() => R.createReviewKit(x.api(), { payment: { createPaymentKit: {} } }), { code: 'INVALID_ARGUMENT', message: /payment\.createPaymentKit must be createPaymentKit/ })
  const kit = R.createReviewKit(x.api(), { clock: () => NOW, payment: { createPaymentKit: () => ({}) } })
  await assert.rejects(kit.readReviewMessages(S), { code: 'INVALID_ARGUMENT', message: /did not return a createPaymentKit\(\) result of this SDK/ })
  // another member only (the agent kit's plans, say) leaves the inbox reader on the implicit path / 只有别的成员时走隐式路径
  assert.equal((await R.createReviewKit(x.api(), { clock: () => NOW, payment: {} }).readReviewMessages(S)).count, 0)
})

// ---- createAgentKit({ payment: { escrowPlan, closeOutPlan, closeOutNext } }) ----
import { mandateOf, S2, BEM_TOKEN, nameEscrow, escrowContract, channelState } from './helpers/agent-chain.mjs'
const HOLDER = addrOf(KEYS.principalHolder)
const E1 = '0x' + 'e1'.repeat(20)
const EXPIRES = NOW + 86400
const m2 = () => mandateOf({ mode: 1, expires: EXPIRES, scope: [{ provider: S, token: BEM_TOKEN, cap: '100' }, { provider: S2, token: BEM_TOKEN, cap: '50' }] })
function world() {
  const x = standardWorld()
  nameEscrow(x, S, E1); nameEscrow(x, S2, E1); escrowContract(x, E1, BEM_TOKEN)
  channelState(x, HOLDER, S, { channel: '70' }); channelState(x, HOLDER, S2, { channel: '30' })
  return x
}
const PLANS = ['escrowPlan', 'closeOutPlan', 'closeOutNext']
const spies = () => {
  const calls = []
  const payment = Object.fromEntries(PLANS.map((k) => [k, (...a) => { calls.push(k); return AG_PUBLIC[k](...a) }]))
  return { calls, payment }
}
const runAll = async (kit) => [
  await kit.holderPlan(m2(), { history: [], holder: HOLDER }),
  await kit.closeOut(m2(), { holder: HOLDER, history: [], now: EXPIRES + 600 }),
  await kit.closeOutStep(m2(), { holder: HOLDER, history: [], now: EXPIRES + 600, state: null }),
]

test('3.3 createAgentKit({ payment }): holderPlan, closeOut and closeOutStep build with the injected plans, with the same results as the implicit path', async () => {
  const kitOf = (o) => AG_PUBLIC.createAgentKit(world().api(), { clock: () => NOW, allowEscrows: [E1], ...o })
  const { calls, payment } = spies()
  const injected = await runAll(kitOf({ payment }))
  assert.deepEqual(calls, PLANS)
  assert.deepEqual(injected, await runAll(kitOf({})))
  // one plan injected, the other two on the implicit path / 只注入一个，另两个走隐式路径
  const one = spies()
  assert.deepEqual(await runAll(kitOf({ payment: { closeOutNext: one.payment.closeOutNext } })), injected)
  assert.deepEqual(one.calls, ['closeOutNext'])
})

test('3.3 createAgentKit: a payment option that is not an object of the three plans is refused', () => {
  const api = world().api()
  for (const payment of [null, 'pay', 1]) assert.throws(() => AG_PUBLIC.createAgentKit(api, { payment }), { code: 'INVALID_ARGUMENT', message: 'payment must be an object, such as { escrowPlan, closeOutPlan, closeOutNext }' })
  for (const k of PLANS) assert.throws(() => AG_PUBLIC.createAgentKit(api, { payment: { [k]: 'x' } }), { code: 'INVALID_ARGUMENT', message: `payment.${k} must be ${k} from @tapeapi/sdk/agent or @tapeapi/pay` })
})

// ---- the commands pass usdPricing themselves (3.3; since the 3.3 core quote checks there is no notice either way, the results are the same) ----
import { readFileSync, readdirSync } from 'node:fs'
test('3.3 the commands: every createTapeAPI() of sdk/bin passes payment: PAYMENT ({ usdPricing }), and tapeapi passes it to connect, init and passport', () => {
  const bin = (f) => readFileSync(new URL(`../bin/${f}`, import.meta.url), 'utf8')
  let calls = 0
  for (const f of readdirSync(new URL('../bin/', import.meta.url)).filter((n) => n.endsWith('.js'))) {
    const code = bin(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^ {2}--|^Usage|createTapeAPI\(\) client/.test(l)).join('\n')
    for (const m of code.matchAll(/createTapeAPI\(\{[^\n]*/g)) { calls++; assert.match(m[0], /payment: PAYMENT/, `${f}: ${m[0]}`) }
    if (calls && /const PAYMENT = /.test(code)) assert.match(code, /const PAYMENT = \{ usdPricing \}/, f)
  }
  assert.equal(calls, 5)
  const t = bin('tapeapi.js')
  for (const run of ['runPassport', 'runConnect', 'runInit']) assert.match(t, new RegExp(`${run}\\(rest, \\{[^\\n]*apiOptions: await cliApiOptions\\(\\) \\}\\)`), run)
})
