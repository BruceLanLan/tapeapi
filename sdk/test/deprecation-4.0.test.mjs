// 3.3: the 4.0 deprecation notices (sdk/src/deprecation.js). Each runs in its own child process, because "once per
// process" and "stderr only" are what is checked: the script prints its results as JSON on stdout, and the same script is
// run with and without TAPEAPI_NO_DEPRECATION=1. stdout must be byte for byte the same both ways; stderr must hold each
// notice exactly once without the variable and nothing with it. Network-free.
// 3.3：4.0 的弃用提示。每个用例在独立子进程里跑，因为要查的正是「每进程一次」和「只写 stderr」：脚本把结果以 JSON 打到 stdout，
// 同一脚本在有、无 TAPEAPI_NO_DEPRECATION=1 时各跑一次。两次 stdout 必须逐字节相同；没有变量时 stderr 里每条提示恰好一次，有变量时为空。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DEPRECATIONS, UPGRADE_4_GUIDE } from '../src/deprecation.js'

const SDK = new URL('../src/', import.meta.url).href
const HELPERS = new URL('./helpers/', import.meta.url).href
// JSON for results that may hold bigints / 结果里可能有 bigint
const J = 'const J = (v) => JSON.stringify(v, (k, x) => (typeof x === "bigint" ? x.toString() + "n" : x))'
const CWD = fileURLToPath(new URL('..', import.meta.url))

export function runBoth(script) {
  const run = (env) => spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: CWD, encoding: 'utf8', timeout: 120_000, killSignal: 'SIGKILL', env: { ...process.env, TAPEAPI_NO_DEPRECATION: '', ...env } })
  const on = run({}), off = run({ TAPEAPI_NO_DEPRECATION: '1' })
  assert.equal(on.status, 0, on.stderr)
  assert.equal(off.status, 0, off.stderr)
  return { on, off }
}
const lines = (s) => s.split('\n').filter(Boolean)
// the sealed invites of the identity vectors, v1 and v2 / 身份向量里的密封邀请
const SEALED = Object.fromEntries([['v1', 'tapi-26-identity.json'], ['v2', 'tapi-26-v2-identity.json']].map(([v, f]) => [v, JSON.parse(readFileSync(new URL(`../../spec/vectors/${f}`, import.meta.url), 'utf8')).sealedInvite]))

test('3.3 deprecation: one line per kind per process, on stderr only, and none with TAPEAPI_NO_DEPRECATION=1', () => {
  const { on, off } = runBoth(`
    import { deprecated } from '${SDK}deprecation.js'
    for (const k of ['labels-v1', 'labels-v1', 'agent-kit-plans', 'labels-v1', 'agent-kit-plans', 'no-such-kind']) deprecated(k)
    // agent-kit-plans was withdrawn in the 4.0 candidate (fused): an unknown kind writes nothing / 已收回：未知种类不写
    process.stdout.write(JSON.stringify({ ok: true }) + '\\n')`)
  assert.equal(on.stdout, off.stdout)
  assert.equal(on.stdout, '{"ok":true}\n')
  assert.deepEqual(lines(on.stderr), [`[tapeapi] DEPRECATED labels-v1: ${DEPRECATIONS['labels-v1']}`])
  assert.equal(off.stderr, '')
})

test('4.0 candidate (fused): no notice says 4.0 removes something, and every notice points to its section of the 4.0 upgrade guide', () => {
  assert.equal(UPGRADE_4_GUIDE, 'https://tapeapi.fun/docs/en/upgrade-4.0')
  for (const [k, m] of Object.entries(DEPRECATIONS)) {
    assert.doesNotMatch(m, /4\.0 removes|removed in 4\.0|leaves @tapeapi\/sdk/, k)
    assert.match(m, new RegExp(`see ${UPGRADE_4_GUIDE.replaceAll('.', '\\.')}#[a-z0-9-]+$`), k)
  }
})

test('3.3 deprecation: TAPEAPI_NO_DEPRECATION=1 keeps the conform: false DEPRECATED warning off the console; its text and an onWarning are unchanged', () => {
  const { on, off } = runBoth(`
    import { createTapeAPI } from '${SDK}index.js'
    const got = []
    createTapeAPI({ conform: false })
    createTapeAPI({ conform: false })
    createTapeAPI({ conform: false, onWarning: (w) => got.push(w) })
    process.stdout.write(JSON.stringify(got) + '\\n')`)
  assert.equal(on.stdout, off.stdout)
  const [w] = JSON.parse(on.stdout)
  assert.equal(w.code, 'DEPRECATED')
  assert.equal(w.option, 'conform')
  assert.deepEqual(lines(on.stderr), [`[tapeapi] DEPRECATED: ${w.message}`])
  assert.equal(off.stderr, '')
})

test('3.3: createReviewKit reads the inbox with the core reader and writes no notice; readReviewMessages returns the same with payment.createPaymentKit, which is still accepted', () => {
  const { on, off } = runBoth(`
    import * as R from '@tapeapi/sdk/review'
    import { createPaymentKit } from '@tapeapi/sdk/agent'
    import { standardWorld, NOW, S } from '${HELPERS}agent-chain.mjs'
    ${J}
    const x = standardWorld()
    const core = R.createReviewKit(x.api(), { clock: () => NOW })
    const a = await core.readReviewMessages(S)
    const b = await R.createReviewKit(x.api(), { clock: () => NOW }).readReviewMessages(S)
    const c = await R.createReviewKit(x.api(), { clock: () => NOW, payment: { createPaymentKit } }).readReviewMessages(S)
    process.stdout.write(J([a, b, c]) + '\\n')`)
  assert.equal(on.stdout, off.stdout)
  const [a, b, c] = JSON.parse(on.stdout)
  // review.test.mjs compares the two on an inbox with review messages / 带评价消息的收件箱上的比较见 review.test.mjs
  assert.deepEqual(a, b); assert.deepEqual(a, c)
  assert.equal(on.stderr, '')
  assert.equal(off.stderr, '')
  assert.equal(DEPRECATIONS['review-payment-kit'], undefined)
})

test('4.0 candidate (fused): createAgentKit without payment plans writes no notice (agent-kit-plans withdrawn), as with them; the plans are the same either way', () => {
  const script = (payment) => `
    import * as agent from '@tapeapi/sdk/agent'
    import { standardWorld, mandateOf, KEYS, addrOf, S, S2, NOW, BEM_TOKEN, nameEscrow, escrowContract, channelState } from '${HELPERS}agent-chain.mjs'
    ${J}
    const HOLDER = addrOf(KEYS.principalHolder), E1 = '0x' + 'e1'.repeat(20)
    const x = standardWorld()
    nameEscrow(x, S, E1); nameEscrow(x, S2, E1); escrowContract(x, E1, BEM_TOKEN)
    channelState(x, HOLDER, S, { channel: '70' }); channelState(x, HOLDER, S2, { channel: '30' })
    const m = mandateOf({ mode: 1, expires: NOW + 86400, scope: [{ provider: S, token: BEM_TOKEN, cap: '100' }, { provider: S2, token: BEM_TOKEN, cap: '50' }] })
    const kit = agent.createAgentKit(x.api(), { clock: () => NOW, allowEscrows: [E1]${payment} })
    const a = await kit.holderPlan(m, { history: [], holder: HOLDER })
    const b = await kit.closeOut(m, { holder: HOLDER, history: [], now: NOW + 87000 })
    const c = await kit.closeOutStep(m, { holder: HOLDER, history: [], now: NOW + 87000, state: null })
    process.stdout.write(J([a, b, c]) + '\\n')`
  const { on, off } = runBoth(script(''))
  assert.equal(on.stdout, off.stdout)
  assert.equal(on.stderr, '')
  assert.equal(off.stderr, '')
  assert.equal(DEPRECATIONS['agent-kit-plans'], undefined)
  const given = runBoth(script(', payment: { escrowPlan: agent.escrowPlan, closeOutPlan: agent.closeOutPlan, closeOutNext: agent.closeOutNext }'))
  assert.equal(given.on.stdout, on.stdout)
  assert.equal(given.on.stderr, '')
})

test('3.3: createTapeAPI checks US dollar quotes with the core and writes no notice, with or without payment.usdPricing (still accepted, the same result)', () => {
  const script = (payment, usd) => `
    import { createTapeAPI, usdPricing } from '@tapeapi/sdk'
    import { privateKeyToAddress, signDigest, delegationDigest } from '${SDK}sig.js'
    import { createFakeChain, ADDR } from '${HELPERS}fake-chain.mjs'
    ${J}
    const chain = createFakeChain()
    const HOLDER_KEY = '0x' + '11'.repeat(32), signer = privateKeyToAddress('0x' + '22'.repeat(32))
    chain.setOwner(4246, privateKeyToAddress(HOLDER_KEY)); chain.setAccount(4246, ADDR.container)
    const expires = 1900000000
    chain.writeFile(ADDR.container, '/.well-known/tapeapi.json', JSON.stringify({
      tapeapi: '0.1', name: 'USD', circuits: ADDR.circuits, tokenId: '4246', container: ADDR.container, signer,
      delegation: { expires, sig: signDigest(delegationDigest(56, ADDR.hub, { container: ADDR.container, signer, expires }), HOLDER_KEY) },
      endpoints: { live: ['https://example.invalid/tapeapi/v1'], async: false },
      methods: [{ name: 'search', priceBEM: '100', params: {}, returns: {} }],
      payment: { escrow: ADDR.escrow, unit: 'BEM', decimals: 8 },
      ${usd ? "usdPricing: { methods: { search: '0.01' }, toleranceBps: 200, maxQuoteS: 120, rateSources: [] }," : ''}
    }))
    const api = createTapeAPI({ rpcUrls: ['http://rpc1', 'http://rpc2'], quorum: 2, chainId: 56, directory: ADDR.directory, escrow: ADDR.escrow, hub: ADDR.hub, siteRegistry: ADDR.siteRegistry, conform: false, onWarning: () => {}, clock: () => 1899000000, fetch: chain.fetch${payment} })
    const a = await api.resolve(ADDR.container)
    const b = await api.resolve(ADDR.container)
    api.acceptPrice(a)
    process.stdout.write(J([a.manifest, a.warnings, b.manifest, api.acceptedPrice(a)]) + '\\n')`
  const { on, off } = runBoth(script('', true))
  assert.equal(on.stdout, off.stdout)
  assert.equal(on.stderr, '')
  assert.equal(off.stderr, '')
  const given = runBoth(script(', payment: { usdPricing }', true))
  assert.equal(given.on.stdout, on.stdout)
  assert.equal(given.on.stderr, '')
  assert.equal(runBoth(script('', false)).on.stderr, '')
  assert.equal(DEPRECATIONS['usd-pricing'], undefined)
  assert.deepEqual(Object.keys(DEPRECATIONS).sort(), ['labels-v1'])
})
test("3.3 deprecation: labels: 'v1' writes labels-v1 once per process; the default and 'v2' write nothing, also where the SDK checks the other version to name a mismatch", () => {
  const script = (mine) => `
    import * as channel from '${SDK}channel.js'
    ${J}
    const L = ${mine === undefined ? '{}' : `{ labels: '${mine}' }`}
    const a = channel.generateIdentity(), b = channel.generateIdentity()
    const A = { container: '0x' + 'a1'.repeat(20), chainId: 56 }, B = { container: '0x' + 'b2'.repeat(20), chainId: 56 }
    const out = []
    for (let i = 0; i < 2; i++) {
      const { invite, pending } = channel.createInvite({ self: { ...A, staticSecret: a.x25519.secretKey }, peer: { ...B, staticPublic: b.x25519.publicKey }, ...L })
      const right = channel.acceptInvite({ self: { ...B, staticSecret: b.x25519.secretKey }, peer: { ...A, staticPublic: a.x25519.publicKey }, invite, ...L })
      // a forged accept: completeInvite checks it against the other version too, only to name the failure / 伪造的 accept
      try { channel.completeInvite(pending, { ...right.accept, confirm: '00'.repeat(32) }) } catch (e) { out.push(e.code) }
      const { ready, session } = channel.completeInvite(pending, right.accept)
      right.session.confirm(ready)
      out.push(session.labels, right.session.open(session.seal('hi')).data.length)
    }
    // a wire sealed under the other version than the one read with (the other room is tried only to name the mismatch) / 按另一版本密封
    const sv = ${JSON.stringify(SEALED)}[${mine === 'v1' ? "'v2'" : "'v1'"}]
    const self = { container: sv.recipientContainer, chainId: sv.recipientChainId, staticSecret: channel.fromHex(sv.recipientSecret) }
    try { channel.openFromInbox(channel.fromHex(sv.wire), { self, ...L }) } catch (e) { out.push(e.code, e.data) }
    out.push(channel.inboxRoom(A.container, 56, L))
    process.stdout.write(J(out) + '\\n')`
  for (const mine of [undefined, 'v2']) {
    const { on, off } = runBoth(script(mine))
    assert.equal(on.stdout, off.stdout)
    assert.equal(on.stderr, '', String(mine))
  }
  const { on, off } = runBoth(script('v1'))
  assert.equal(on.stdout, off.stdout)
  assert.deepEqual(lines(on.stderr), [`[tapeapi] DEPRECATED labels-v1: ${DEPRECATIONS['labels-v1']}`])
  assert.equal(off.stderr, '')
})
// test-tier: integration (child process)
