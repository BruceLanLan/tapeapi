// 3.0.2: a node that has not reached the pinned block yet. The pin is the
// second highest operator head minus 2 (TAP-10 §5.3), so the slowest of three default BSC nodes may lack it for a moment
// and answer -32000 "header for hash 0x… not found". Under strict agreement (ownerOf, eth_chainId: every configured node,
// from max(2, min(3, operators)) operators, TAP-10 §5.2) that one non-answer made the read RPC_UNAVAILABLE, and it was
// never asked again: 10 of the monitor's first 12 alerts (2026-10-14 to 11-10) were rpc-bsc.48.club saying exactly this.
// The fix: on a read pinned to a block, "this node does not have the block" may be asked again
// after the short waits of rpcRetries / rpcRetryMaxMs, at the SAME pinned block, to the SAME nodes, judged exactly as the
// first round (the same need, every answer must agree). The last round's error is thrown as it is. rpcRetries 0 is the
// old client.
// 3.0.2：节点尚未到达钉块。钉块是第二高的运营方头块减 2（TAP-10 §5.3），三个默认 BSC 节点里最慢的一个可能暂时
// 没有它，回答 -32000 "header for hash 0x… not found"。严格共识（ownerOf、eth_chainId）下这一个非回答就让读取 RPC_UNAVAILABLE，
// 而且从不重问：监控前 12 个告警里有 10 个就是 rpc-bsc.48.club 这样回答。修法：钉块读取中"节点没有该块"
// 可以按 rpcRetries / rpcRetryMaxMs 的短暂等待再问，钉块不变、节点不变、判定与第一轮完全相同（同一个 need，所有回答须一致）。
// 最后一轮的错误原样抛出。rpcRetries 0 即旧客户端。
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRpc } from '../src/rpc.js'
import { createTapeAPI, MANIFEST_KEY, MAINNET, TapeAPIError, sig } from '../src/index.js'
import { createConformChain } from './helpers/conform-chain.mjs'

const URLS = ['http://rpc1', 'http://rpc2', 'http://rpc3']
const ONE = '0x' + '00'.repeat(31) + '01'
const PIN = { blockHash: '0x' + 'b1'.repeat(32), requireCanonical: true }
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
const behind = (r) => ({ jsonrpc: '2.0', id: r.id, error: { code: -32000, message: `header for hash ${PIN.blockHash} not found` } })
const errorOf = async (p) => { try { await p } catch (e) { return e } assert.fail('expected a rejection') }
const sameError = (a, b) => {
  assert.equal(a.code, b.code); assert.equal(a.message, b.message); assert.deepEqual(a.data, b.data)
  assert.deepEqual(Object.keys(a), Object.keys(b)); assert.equal(JSON.stringify(a), JSON.stringify(b))
}

// Three nodes; rpc3 answers "header for hash … not found" to its first `misses` requests (Infinity: always), then the
// value. Every request is logged with its block parameter. / 三个节点；rpc3 前 misses 次回答缺块，之后正常作答。
function nodes({ misses = 1, value = () => ONE } = {}) {
  const log = []
  let left = misses
  const fetch = async (url, init) => {
    const b = JSON.parse(init.body)
    const one = (r) => {
      log.push({ url, method: r.method, block: r.params?.[1] ?? null })
      if (url === 'http://rpc3' && left > 0) { left--; return behind(r) }
      return { jsonrpc: '2.0', id: r.id, result: value(url, r) }
    }
    return json(Array.isArray(b) ? b.map(one) : one(b))
  }
  const asked = () => Object.fromEntries(URLS.map((u) => [u, log.filter((x) => x.url === u).length]))
  return { fetch, log, asked }
}
const mk = (fetch, o = {}) => createRpc({ urls: URLS, quorum: 2, fetch, quiet: true, disagreeRetryMs: 0, rpcRetryMaxMs: 60, ...o })
const STRICT = { answers: 'tap10', strict: true }
const TO = '0x' + '11'.repeat(20)

test('BEHIND-PIN: strict read pinned to a block, one node first says "header for hash … not found" and then answers: the read succeeds, every node asked again at the same block', async () => {
  for (const opts of [STRICT, { strict: true }]) {
    const w = nodes({ misses: 1 })
    assert.equal(await mk(w.fetch).ethCall(TO, '0x6352211e', PIN, opts), ONE, JSON.stringify(opts))
    // one extra round, to every node, never a smaller set / 多一轮，问全部节点，绝不是更小的集合
    assert.deepEqual(w.asked(), { 'http://rpc1': 2, 'http://rpc2': 2, 'http://rpc3': 2 })
    // the same pinned block in every request / 每个请求都钉同一个块
    assert.ok(w.log.every((x) => JSON.stringify(x.block) === JSON.stringify(PIN)))
  }
  // a block number pin, the same / 按块号钉块同样
  const n = nodes({ misses: 1 })
  assert.equal(await mk(n.fetch).ethCall(TO, '0x6352211e', '0x10', STRICT), ONE)
})

test('BEHIND-PIN: rpcRetries 0 is the old client: the same strict read is RPC_UNAVAILABLE after one round', async () => {
  const w = nodes({ misses: 1 })
  const e = await errorOf(mk(w.fetch, { rpcRetries: 0 }).ethCall(TO, '0x6352211e', PIN, STRICT))
  assert.equal(e.code, 'RPC_UNAVAILABLE')
  assert.match(e.message, /only 2\/3 nodes answered \(node#2\(rpc3\): not an answer \(-32000: header for hash 0xb1b1[0-9a-f]*\)\); strict agreement \(TAP-10 §5\.2\)/)
  assert.deepEqual(w.asked(), { 'http://rpc1': 1, 'http://rpc2': 1, 'http://rpc3': 1 })
})

test('BEHIND-PIN: a node that stays behind: the same error as without retries (code, message, data, keys), need never lowered', async () => {
  for (const opts of [STRICT, { strict: true }]) {
    const on = nodes({ misses: Infinity }), off = nodes({ misses: Infinity })
    const a = await errorOf(mk(on.fetch).ethCall(TO, '0x6352211e', PIN, opts))
    const b = await errorOf(mk(off.fetch, { rpcRetries: 0 }).ethCall(TO, '0x6352211e', PIN, opts))
    sameError(a, b)
    assert.equal(a.code, 'RPC_UNAVAILABLE')
    assert.ok(on.asked()['http://rpc1'] > 1, 'asked again before giving up')
    // 2 of 3 operators agree in every round: never enough for strict / 每轮 2/3 一致：对严格共识永远不够
  }
})

test('BEHIND-PIN: what is not retried stays so: a disagreement, a missing block on a read at a tag, another JSON-RPC error', async () => {
  // rpc3 behind once, rpc1 and rpc2 answering two values: too few for strict and a split, so not asked again (2.3: a
  // round that also saw a disagreement is not retried) / rpc3 落后一次、rpc1 与 rpc2 答案不同：作答不足且有分歧，不再问
  const d = nodes({ misses: 1, value: (url) => (url === 'http://rpc2' ? '0x' + '00'.repeat(32) : ONE) })
  assert.equal((await errorOf(mk(d.fetch).ethCall(TO, '0x6352211e', PIN, STRICT))).code, 'RPC_UNAVAILABLE')
  assert.deepEqual(d.asked(), { 'http://rpc1': 1, 'http://rpc2': 1, 'http://rpc3': 1 })
  // ...and with all three answering, a split is RPC_DISAGREE as before / 三家都作答时，分歧照旧是 RPC_DISAGREE
  const d3 = nodes({ misses: 0, value: (url) => (url === 'http://rpc2' ? '0x' + '00'.repeat(32) : ONE) })
  assert.equal((await errorOf(mk(d3.fetch).ethCall(TO, '0x6352211e', PIN, STRICT))).code, 'RPC_DISAGREE')
  // at 'latest' "header not found" is not a missing pinned block: under tap10 answers it is a non-answer, not retried
  // 在 'latest' 上的 "header not found" 不是钉块缺失：tap10 回答规则下是非回答，不重试
  const t = nodes({ misses: 1 })
  assert.equal((await errorOf(mk(t.fetch).ethCall(TO, '0x6352211e', 'latest', STRICT))).code, 'RPC_UNAVAILABLE')
  assert.deepEqual(t.asked(), { 'http://rpc1': 1, 'http://rpc2': 1, 'http://rpc3': 1 })
  // another JSON-RPC error on a pinned read is still not retried / 钉块读取上的其它 JSON-RPC 错误仍不重试
  let first = true
  const other = async (url, init) => {
    const r = JSON.parse(init.body)
    if (url === 'http://rpc3' && first) { first = false; return json({ jsonrpc: '2.0', id: r.id, error: { code: -32000, message: 'node says no' } }) }
    return json({ jsonrpc: '2.0', id: r.id, result: ONE })
  }
  assert.equal((await errorOf(mk(other).ethCall(TO, '0x6352211e', PIN, STRICT))).code, 'RPC_UNAVAILABLE')
})

// ── the resolve path the monitor runs (conformance mode, the 2.0 default) / 监控跑的解析路径 ─────────────────────────
const HOLDER_KEY = '0x' + '11'.repeat(32), SIGNER_KEY = '0x' + '22'.repeat(32)
const holder = sig.privateKeyToAddress(HOLDER_KEY), signer = sig.privateKeyToAddress(SIGNER_KEY)
const T = 1_790_000_000
function world() {
  const chain = createConformChain({ chainId: 56 })
  chain.state.headTime = T
  const c = chain.circuit(4246, { holder })
  const expires = T + 30 * 86_400
  const m = {
    tapeapi: '0.1', name: 'Behind', circuits: c.circuits, tokenId: c.tokenId, container: c.container, signer,
    delegation: { expires, sig: sig.signDigest(sig.delegationDigest(56, MAINNET.hub, { container: c.container, signer, expires }), HOLDER_KEY) },
    endpoints: { live: ['https://api.example.com/tapeapi/v1'], async: false }, methods: [{ name: 'ping', priceBEM: '0', params: {}, returns: {} }],
  }
  chain.writeFile(c.container, MANIFEST_KEY, JSON.stringify(m))
  return { chain, c }
}
const api = (chain, o = {}) => createTapeAPI({ rpcUrls: URLS, fetch: chain.fetch, clock: () => T, quiet: true, onWarning: () => {}, rpcRetryMaxMs: 60, ...o })

test('BEHIND-PIN: the default (conformance) resolve, rpc3 three blocks below the pin, catching up after its first ownerOf: resolved, ownerOf read again at the same pinned block', async () => {
  const { chain, c } = world()
  chain.setHeadLag('http://rpc3', 5, { state: true, catchUpAfter: 1, read: 'ownerOf' })
  const from = chain.conform.log.length
  const svc = await api(chain).resolve('4246.7')
  assert.equal(svc.container, c.container); assert.equal(svc.verified.holder, holder)
  const owners = chain.conform.log.slice(from).filter((x) => x.fn === 'ownerOf')
  assert.deepEqual(owners.map((x) => x.url).sort(), [...URLS, ...URLS].sort(), 'ownerOf asked of every node twice')
  assert.equal(new Set(owners.map((x) => JSON.stringify(x.block))).size, 1, 'one pinned block for both rounds')
})

test('BEHIND-PIN: the same resolve with rpcRetries 0 fails as 3.0.0 did (the monitor alert), and a node that stays behind still fails with that text', async () => {
  const { chain } = world()
  chain.setHeadLag('http://rpc3', 5, { state: true, catchUpAfter: 1, read: 'ownerOf' })
  const re = /eth_call: only 2\/3 nodes answered \(node#2\(rpc3\): not an answer \(-32000: header for hash 0x[0-9a-f]+\)\); strict agreement \(TAP-10 §5\.2\)/
  const e = await errorOf(api(chain, { rpcRetries: 0 }).resolve('4246.7'))
  assert.ok(e instanceof TapeAPIError); assert.equal(e.code, 'RPC_UNAVAILABLE'); assert.equal(e.data?.status, 'unavailable'); assert.match(e.message, re)
  const w = world()
  w.chain.setHeadLag('http://rpc3', 5, { state: true })
  const e2 = await errorOf(api(w.chain).resolve('4246.7'))
  assert.equal(e2.code, 'RPC_UNAVAILABLE'); assert.equal(e2.data?.status, 'unavailable'); assert.match(e2.message, re)
})
