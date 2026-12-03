// PROTOTYPE (2026-11-26): proveAtLatest, a proof at `latest` anchored to a quorum-confirmed block. Replays a real X Layer
// answer with no network (fixtures/xlayer-taperelay-registry-proof.json, recorded read-only): TapeRelay's Registry proxy,
// its ERC-1967 implementation slot. / 原型：在 `latest` 取证明、锚定到法定数确认的区块。无网络回放一次真实的 X Layer 回答。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TapeAPIError, proof } from '../src/index.js'
import { proveAtLatest } from '../src/proof-latest.js'

const fx = JSON.parse(readFileSync(new URL('./fixtures/xlayer-taperelay-registry-proof.json', import.meta.url), 'utf8'))
const clone = (x) => JSON.parse(JSON.stringify(x))
const code = (c) => (e) => e instanceof TapeAPIError && e.code === c
const H = (n) => '0x' + n.toString(16)
const B = fx.block

// A header node: blocks B-20..B+5, the real header at B, made-up roots elsewhere; `head` is what eth_blockNumber says.
// 区块头节点：B-20..B+5，B 为真实区块头，其余为编造的根。
function headerNode(id, operator, { head = B + 2, at = {} } = {}) {
  return {
    id, operator,
    async call(method, params) {
      if (method === 'eth_blockNumber') return H(head)
      if (method === 'eth_getBlockByNumber') {
        const n = Number(BigInt(params[0]))
        if (n > head) return null
        if (at[n]) return at[n]
        if (n === B) return { number: H(n), hash: fx.hash, stateRoot: fx.stateRoot }
        return { number: H(n), hash: '0x' + n.toString(16).padStart(64, 'a'), stateRoot: '0x' + n.toString(16).padStart(64, 'b') }
      }
      throw new Error(`unexpected ${method}`)
    },
  }
}
const prover = (answer = fx.getProof) => ({ id: 'drpc', async call(method, params) { assert.equal(method, 'eth_getProof'); assert.equal(params[2], 'latest'); return clone(answer) } })
const args = (o = {}) => ({ prover: prover(), headers: [headerNode('okx', 'okx'), headerNode('drpc-h', 'drpc')], address: fx.address, slots: [fx.slot], ...o })

test('a real X Layer proof at latest is anchored to block 76898102 and names the implementation', async () => {
  const r = await proveAtLatest(args())
  assert.equal(r.block, B)
  assert.equal(r.stateRoot, fx.stateRoot)
  assert.deepEqual(r.confirmedBy, ['okx', 'drpc-h'])
  assert.equal(proof.addressOfWord(r.values.get(BigInt(fx.slot))), fx.implementation)
  assert.equal(r.account.codeHash, fx.getProof.codeHash)
})

test('a tampered value is PROOF_INVALID before any header is read', async () => {
  const bad = clone(fx.getProof); bad.storageProof[0].value = '0x1'
  let asked = 0
  const h = { id: 'h', operator: 'h', async call() { asked++; return null } }
  await assert.rejects(proveAtLatest(args({ prover: prover(bad), headers: [h] })), code('PROOF_INVALID'))
  assert.equal(asked, 0)
})

test('a proof whose root no header node reports is PROOF_UNAVAILABLE (a made-up state)', async () => {
  const far = headerNode('okx', 'okx', { head: B + 40 })   // the real block is outside the window / 真实区块在窗口外
  await assert.rejects(proveAtLatest(args({ headers: [far] , quorum: 1 })), code('PROOF_UNAVAILABLE'))
})

test('one operator is not a quorum of two, however many of its nodes answer', async () => {
  await assert.rejects(proveAtLatest(args({ headers: [headerNode('okx-1', 'okx'), headerNode('okx-2', 'okx')] })), code('PROOF_UNAVAILABLE'))
  const r = await proveAtLatest(args({ headers: [headerNode('okx-1', 'okx'), headerNode('okx-2', 'okx')], quorum: 1 }))
  assert.equal(r.block, B)
})

test('a node that reports another stateRoot for the same hash is a disagreement', async () => {
  const liar = headerNode('liar', 'liar', { at: { [B]: { number: H(B), hash: fx.hash, stateRoot: '0x' + '11'.repeat(32) } } })
  await assert.rejects(proveAtLatest(args({ headers: [headerNode('okx', 'okx'), liar] })), code('PROOF_UNAVAILABLE'))
})

test('a node on another fork (another hash at that height) is not counted', async () => {
  const fork = headerNode('fork', 'fork', { at: { [B]: { number: H(B), hash: '0x' + 'cd'.repeat(32), stateRoot: '0x' + '22'.repeat(32) } } })
  await assert.rejects(proveAtLatest(args({ headers: [headerNode('okx', 'okx'), fork] })), code('PROOF_UNAVAILABLE'))
  const r = await proveAtLatest(args({ headers: [headerNode('okx', 'okx'), fork, headerNode('drpc-h', 'drpc')] }))
  assert.deepEqual(r.confirmedBy, ['okx', 'drpc-h'])
})

test('a prover a few blocks ahead of the header nodes is still found once they catch up', async () => {
  const lagging = [headerNode('okx', 'okx', { head: B - 2 }), headerNode('drpc-h', 'drpc', { head: B - 1 })]
  await assert.rejects(proveAtLatest(args({ headers: lagging })), code('PROOF_UNAVAILABLE'))
  // one node caught up is not enough for a quorum of two: the lagging one cannot confirm a block it does not have yet
  // 只有一个节点追上不够两家法定数：落后的节点无法确认它还没有的区块
  await assert.rejects(proveAtLatest(args({ headers: [headerNode('okx', 'okx', { head: B }), headerNode('drpc-h', 'drpc', { head: B - 1 })] })), code('PROOF_UNAVAILABLE'))
  const r = await proveAtLatest(args({ headers: [headerNode('okx', 'okx', { head: B }), headerNode('drpc-h', 'drpc', { head: B })] }))
  assert.equal(r.block, B)
})

test("without `operator`, the SDK's host table groups nodes: thirdweb's X Layer node is OKX's (measured 2026-09-28)", async () => {
  const asUrl = (id, url) => { const n = headerNode(id, undefined); delete n.operator; n.url = url; return n }
  const okxish = [asUrl('okx', 'https://xlayerrpc.okx.com'), asUrl('xlayer.tech', 'https://rpc.xlayer.tech'), asUrl('thirdweb', 'https://196.rpc.thirdweb.com')]
  await assert.rejects(proveAtLatest(args({ headers: okxish })), code('PROOF_UNAVAILABLE'), 'three hosts, one operator')
  const r = await proveAtLatest(args({ headers: [...okxish, asUrl('drpc', 'https://xlayer.drpc.org')] }))
  assert.deepEqual(r.confirmedBy, ['okx', 'drpc'])
})

test('a prover that refuses or drops the connection is PROOF_UNAVAILABLE, not a raw network error', async () => {
  const down = { id: 'drpc', async call() { throw new TypeError('fetch failed') } }
  await assert.rejects(proveAtLatest(args({ prover: down })), code('PROOF_UNAVAILABLE'))
})
