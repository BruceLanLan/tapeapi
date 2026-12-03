// @experimental PROTOTYPE (2026-11-26, branch wip/4.0-proto-1126; not exported, not wired into createTapeAPI, outside the
// compatibility promise). A Merkle proof of chain state taken at `latest` and then anchored to a block that nodes of
// `quorum` independent operators confirm.
// @experimental 原型（2026-11-26，分支 wip/4.0-proto-1126；未导出、未接入 createTapeAPI、不在兼容承诺之内）。在 `latest` 上取默克尔证明，
// 再锚定到由 `quorum` 家独立运营方确认的区块。
//
// Why: the proof mode (proof.js, TAPI-20 §3.2 informative) asks for a proof AT the pinned block. On X Layer, measured
// 2026-11-26, the one default node that serves eth_getProof (dRPC) answers only the tag `latest`: an explicit block number
// two blocks back is "Unknown state" and `safe` / `finalized` are "outside the proof window"; OKX, rpc.xlayer.tech,
// thirdweb and tapetape.org refuse the method. So on X Layer the proof mode never gets a proof. A proof at `latest` still
// names its block: its root is keccak256 of the first account-proof node, and that is the stateRoot of exactly one block.
// This finds that block among the newest `window` and accepts it only when nodes of `quorum` operators report the same
// hash and stateRoot for it.
// 原因：证明模式在钉住的区块上索取证明。X Layer 上（2026-11-26 实测）唯一提供 eth_getProof 的默认节点（dRPC）只回答 `latest`：两块之前的
// 明确块号答 "Unknown state"，`safe` / `finalized` 答超出证明窗口；OKX、rpc.xlayer.tech、thirdweb、tapetape.org 拒绝该方法。所以在 X Layer
// 上证明模式永远拿不到证明。`latest` 上的证明仍然指明了它的区块：它的根是第一个账户证明节点的 keccak256，恰好是某一个区块的 stateRoot。
// 这里在最新的 `window` 个区块中找到那一块，并且只有当 `quorum` 家运营方的节点对它报告同一个哈希和 stateRoot 时才接受。
//
// What it does not change: the trust rests on the confirmed stateRoot, as in proof.js; the proven block is the one the
// prover happened to use, so it can be newer than a pinned block (a caller that compares with eth_call answers at its pin
// must treat a difference as "changed in between", not as a forgery); an upgrade is real state and every proof agrees
// with it; operators that all collude on the header defeat it.
// 它不改变的：信任仍落在已确认的 stateRoot 上，与 proof.js 相同；证明所在的区块是证明节点碰巧用的那块，可能比钉住的区块新（与钉块上的
// eth_call 回答比对时，差异要当作"期间变了"，而不是伪造）；升级是真实状态，所有证明都会与之一致；所有运营方在区块头上合谋就能绕过。
import { keccak_256 } from '@noble/hashes/sha3'
import { bytesToHex } from '@noble/hashes/utils'
import { TapeAPIError } from './errors.js'
import { verifyAccountProof } from './proof.js'
import { operatorOf } from './rpc-defaults.js'

export const LATEST_PROOF_WINDOW = 16   // blocks searched below the newest head / 在最新块之下搜索的块数
export const LATEST_PROOF_AHEAD = 3     // the prover may be a few blocks ahead of the header nodes / 证明节点可能领先几块

const unavailable = (msg, data) => new TapeAPIError('PROOF_UNAVAILABLE', msg, data ? { data } : undefined)
const hexBytes = (h) => Uint8Array.from((String(h).slice(2).match(/../g) ?? []).map((x) => parseInt(x, 16)))
const lower = (s) => String(s ?? '').toLowerCase()
const toHex = (n) => '0x' + n.toString(16)

/**
 * @experimental prototype. Prove `slots` of `address` at the prover's `latest` block and anchor it.
 *   prover:  { id, call(method, params) }       the node asked for eth_getProof (any node: a wrong proof fails)
 *   headers: [{ id, operator?, url?, call(method, params) }]  nodes asked for block headers; nodes of one operator count once.
 *            Without `operator`, the SDK's own host table decides (operatorOf(url): 196.rpc.thirdweb.com is OKX's, measured
 *            2026-09-28); a node with neither counts as its own operator / 不给 operator 时按 SDK 的主机表（operatorOf）归并
 *   quorum:  distinct operators that must report the same hash and stateRoot for the proven block (default 2)
 * Returns { block, hash, stateRoot, account, values, prover, confirmedBy }. Throws PROOF_INVALID for a proof that does not
 * verify, PROOF_UNAVAILABLE when no block in the window has its root or fewer than `quorum` operators confirm it.
 */
export async function proveAtLatest({ prover, headers, quorum = 2, address, slots, window = LATEST_PROOF_WINDOW, ahead = LATEST_PROOF_AHEAD }) {
  if (!prover || typeof prover.call !== 'function') throw new TapeAPIError('INVALID_ARGUMENT', 'prover.call is required')
  if (!Array.isArray(headers) || !headers.length) throw new TapeAPIError('INVALID_ARGUMENT', 'headers must list at least one node')
  if (!Number.isInteger(quorum) || quorum < 1) throw new TapeAPIError('INVALID_ARGUMENT', 'quorum must be a positive integer')
  let answer
  try { answer = await prover.call('eth_getProof', [address, slots.map((s) => '0x' + BigInt(s).toString(16).padStart(64, '0')), 'latest']) } catch (e) {
    // a refusal, a rate limit or a dropped connection: no proof to judge / 拒绝、限流或断线：没有可判断的证明
    throw unavailable(`${prover.id} did not serve eth_getProof at latest: ${String(e?.message ?? e).slice(0, 160)}`, { node: prover.id })
  }
  const first = answer?.accountProof?.[0]
  if (typeof first !== 'string') throw new TapeAPIError('PROOF_INVALID', `${prover.id}: eth_getProof answer has no account proof`)
  const root = '0x' + bytesToHex(keccak_256(hexBytes(first)))
  // Verify before any header is read: a proof that does not hash up to its own root is the prover's fault, whatever block.
  // 先核验再读区块头：哈希不到自身根的证明是证明节点的错，与区块无关。
  const proven = verifyAccountProof(root, address, slots, answer)

  // Find the block: newest head among the header nodes, then search head+ahead down to head-window on the first node
  // that answers. / 找区块：取区块头节点中最新的头，再在第一个作答的节点上从 head+ahead 向下搜到 head-window。
  const heads = await Promise.allSettled(headers.map((h) => h.call('eth_blockNumber', [])))
  const nums = heads.filter((r) => r.status === 'fulfilled' && /^0x[0-9a-f]+$/i.test(r.value)).map((r) => BigInt(r.value))
  if (!nums.length) throw unavailable('no header node answered eth_blockNumber')
  const head = nums.reduce((a, b) => (a > b ? a : b))
  const header = async (node, n) => { try { const b = await node.call('eth_getBlockByNumber', [toHex(n), false]); return b && typeof b === 'object' ? b : null } catch { return null } }
  let found = null
  search: for (const node of headers) {
    for (let n = head + BigInt(ahead); n >= head - BigInt(window) && n >= 0n; n--) {
      const b = await header(node, n)
      if (b && lower(b.stateRoot) === root) { found = { n, hash: lower(b.hash) }; break search }
    }
  }
  if (!found) throw unavailable(`no block in ${toHex(head - BigInt(window))}..${toHex(head + BigInt(ahead))} has stateRoot ${root}: the prover's latest state is not one the header nodes report`, { stateRoot: root, head: head.toString() })

  // Confirm: nodes of `quorum` distinct operators report the same hash and stateRoot for that block; a node that reports
  // another stateRoot for the same hash makes it a disagreement. / 确认：quorum 家不同运营方报告同一哈希与 stateRoot；对同一哈希报另一个
  // stateRoot 的节点使其成为分歧。
  const ops = new Set(), confirmedBy = []
  for (const node of headers) {
    const b = await header(node, found.n)
    if (!b) continue
    if (lower(b.hash) !== found.hash) continue   // another fork or a lagging node: not counted / 别的分叉或落后节点：不计
    if (lower(b.stateRoot) !== root) throw unavailable(`${node.id} reports another stateRoot for block ${found.n} (${b.hash})`, { node: node.id })
    const op = node.operator ?? (node.url ? operatorOf(node.url) : `node:${node.id}`)
    if (!ops.has(op)) { ops.add(op); confirmedBy.push(node.id) }
  }
  if (ops.size < quorum) throw unavailable(`block ${found.n}: ${ops.size} operator(s) confirm stateRoot ${root}, ${quorum} needed`, { confirmedBy })
  return { block: Number(found.n), hash: found.hash, stateRoot: root, account: proven.account, values: proven.values, prover: prover.id, confirmedBy }
}
