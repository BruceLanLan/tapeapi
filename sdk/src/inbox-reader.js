// Internal, not a package export. The TapeSend inbox reader (TAP-10 §13.5, §13.6, §17, §18.3, §18.5): an inbox's count
// and pages, the payload and hint of one entry (its Sent log), the sending wallet and finality. Every read is strict
// (nodes of at least two operators); nothing here signs, sends or pays. createReviewKit reads review messages with it
// when no payment.createPaymentKit is given, and createPaymentKit (agent-pay.js) builds one per kit. Moved here verbatim from createPaymentKit, with the three constants it uses (agent-pay.js imports and re-exports
// them, the same values); the private helpers it uses are copied unchanged, and agent-pay.js keeps its own.
// 内部模块，不导出。TapeSend 收件箱读取器：收件箱的计数与分页、某一条的载荷与提示（Sent 日志）、发送钱包、终结性。每次读取都是
// 严格读取（至少两家运营方的节点）；这里不签名、不发送、不付款。createReviewKit 在没有传 payment.createPaymentKit 时用它读评价消息，createPaymentKit（agent-pay.js）每个工具建一个。从 createPaymentKit
// 原样移来，连同它用到的三个常量（agent-pay.js 导入并转发，值相同）；用到的私有小函数原样复制一份，agent-pay.js 保留自己那份。
import { keccak_256 } from '@noble/hashes/sha3'
import { TapeAPIError } from './errors.js'
import { selector, encodeParams, decodeParams, hexToBytes, toHex, bytesToHex, concatBytes, eqAddr, checksumAddress } from './abi.js'
import { chainById } from './chains.js'
import { INBOX_PAGE_MAX } from './pay-facts-agent.js'

export const SENT_TOPIC = '0xd75bb8082dd3ae8bb88682115ee1412a8e8051cc81d0e4c01dc3b06c0cf61020'
export const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
export const PENDING_WINDOW_BLOCKS = 30         // TAP-10 §17, a `finalized` chain without F

const STRICT = Object.freeze({ answers: 'tap10', strict: true })
const ANSWERS = Object.freeze({ answers: 'tap10' })
const chainFailure = (e) => e instanceof TapeAPIError && ['RPC_UNAVAILABLE', 'RPC_DISAGREE', 'RPC_ERROR'].includes(e.code)
const lower = (x) => (typeof x === 'string' ? x.toLowerCase() : x)

/**
 * The inbox reader of one client (the one createPaymentKit(api) builds): { inboxCount, inboxPage, sentOf, sendingWallet,
 * isPending, chainId, hub }, and the strict reads they share (needRpc, strictRaw, receiptOf, txOf), with their caches.
 * 一个客户端的收件箱读取器（即 createPaymentKit(api) 内建的那个），以及它们共用的严格读取和缓存。
 */
export function createInboxReader(api) {
  const chainId = Number(api.chainId)
  const { hub } = api.addresses
  const needRpc = () => {
    if (!api.rpc) throw new TapeAPIError('INVALID_ARGUMENT', 'strict reads need the chain: create the client with rpcUrls')
    if (api.rpc.degraded || (api.rpc.operators?.length ?? 0) < 2) throw new TapeAPIError('INVALID_ARGUMENT', 'strict reads need nodes of at least two operators (strict agreement); a single-node client cannot make them')
    return api.rpc
  }
  const strictRaw = async (to, sig, types, args) => String(await needRpc().ethCall(to, selector(sig) + bytesToHex(encodeParams(types, args)), 'latest', STRICT))

  // ---- hub reads (TAP-10 §13.5, §13.6) ----
  async function inboxCount(to) { return BigInt(decodeParams(['uint256'], await strictRaw(hub, 'inboxCount(bytes32)', ['bytes32'], [to]))[0]) }
  // inboxPage returns offset (0x20) ‖ length ‖ length × 4 words; reject a length over 200, a byte length that does not
  // match, or a field wider than its type (address 160 bits, blockNumber 56, timestamp 40) (§13.6)
  async function inboxPage(to, start, n) {
    const raw = hexToBytes(await strictRaw(hub, 'inboxPage(bytes32,uint256,uint256)', ['bytes32', 'uint256', 'uint256'], [to, BigInt(start), BigInt(n)]))
    const word = (i) => BigInt('0x' + bytesToHex(raw.subarray(i * 32, i * 32 + 32)))
    const malformed = (why) => { throw new TapeAPIError('RPC_ERROR', `inboxPage answer is malformed: ${why}`) }
    if (raw.length < 64 || word(0) !== 32n) malformed('bad offset')
    const len = word(1)
    if (len > BigInt(INBOX_PAGE_MAX)) malformed(`length ${len} over ${INBOX_PAGE_MAX}`)
    if (raw.length !== 64 + Number(len) * 128) malformed('byte length does not match')
    const out = []
    for (let k = 0; k < Number(len); k++) {
      const [from, block, time, digest] = [0, 1, 2, 3].map((j) => word(2 + k * 4 + j))
      if (from >> 160n || block >> 56n || time >> 40n) malformed('a field exceeds its width')
      out.push({ index: Number(start) + k, from: checksumAddress('0x' + from.toString(16).padStart(40, '0')), blockNumber: Number(block), timestamp: Number(time), digest: '0x' + digest.toString(16).padStart(64, '0') })
    }
    return out
  }

  // ---- logs of one block (TAP-10 §18.3): eth_getLogs, or eth_getBlockReceipts when the nodes do not serve logs ----
  const blockLogs = new Map()
  const SENT_FACTS = (l) => ({ tx: lower(l.transactionHash), topics: (l.topics || []).map(lower), data: lower(l.data) })
  function sentLogsOf(block) {
    if (blockLogs.has(block)) return blockLogs.get(block)
    const hexB = '0x' + block.toString(16)
    const fromHub = (l) => l && eqAddr(l.address, hub) && lower(l.topics?.[0]) === SENT_TOPIC
    const p = (async () => {
      try {
        return await needRpc().call('eth_getLogs', [{ fromBlock: hexB, toBlock: hexB, address: hub, topics: [SENT_TOPIC] }], { ...ANSWERS, project: (ls) => { if (!Array.isArray(ls)) throw new Error('not an array'); return ls.filter(fromHub).map(SENT_FACTS) } })
      } catch (e) {
        if (!chainFailure(e)) throw e
        return needRpc().call('eth_getBlockReceipts', [hexB], { ...ANSWERS, project: (rs) => { if (!Array.isArray(rs)) throw new Error('not an array'); return rs.flatMap((r) => (Array.isArray(r?.logs) ? r.logs : []).filter(fromHub).map((l) => SENT_FACTS({ ...l, transactionHash: l.transactionHash ?? r.transactionHash }))) } })
      }
    })()
    blockLogs.set(block, p)
    p.catch(() => blockLogs.delete(block))
    if (blockLogs.size > 256) blockLogs.delete(blockLogs.keys().next().value)
    return p
  }
  const decodeSent = (l) => {
    if (l.topics.length !== 4) return null
    try {
      const [inboxIndex, , payload] = decodeParams(['uint256', 'uint256', 'bytes'], l.data)
      return { to: l.topics[1], from: '0x' + l.topics[2].slice(26), ref: l.topics[3], inboxIndex: Number(inboxIndex), payload: hexToBytes(payload), tx: l.tx, data: l.data }
    } catch { return null }
  }
  const digestOf = (ref, payload) => toHex(keccak_256(concatBytes(hexToBytes(ref), keccak_256(payload))))
  // The payload, ref and hint of one entry; null when no node gave a log matching the entry (unavailable)
  async function sentOf(to, entry) {
    let logs
    try { logs = await sentLogsOf(entry.blockNumber) } catch (e) { if (chainFailure(e)) return null; throw e }
    for (const l of logs) {
      const s = decodeSent(l)
      if (s && s.to === lower(to) && eqAddr(s.from, entry.from) && s.inboxIndex === entry.index && digestOf(s.ref, s.payload) === lower(entry.digest)) return s
    }
    return null
  }
  // ---- strict transaction reads, reduced to facts before agreement ----
  const receipts = new Map()
  function receiptOf(tx) {
    if (!receipts.has(tx)) {
      const p = needRpc().call('eth_getTransactionReceipt', [tx], { ...STRICT, project: (r) => (r == null ? null : { status: Number(BigInt(r.status)), blockNumber: Number(BigInt(r.blockNumber)), logs: (r.logs || []).map((l) => ({ address: lower(l.address), topics: (l.topics || []).map(lower), data: lower(l.data) })) }) })
      receipts.set(tx, p); p.catch(() => receipts.delete(tx))
      if (receipts.size > 512) receipts.delete(receipts.keys().next().value)
    }
    return receipts.get(tx)
  }
  const txOf = (tx) => needRpc().call('eth_getTransactionByHash', [tx], { ...STRICT, project: (t) => (t == null ? null : { from: lower(t.from), to: t.to == null ? null : lower(t.to), value: BigInt(t.value ?? 0).toString() }) })

  /** TAP-10 §18.5: { wallet } | { indirect: true } | { unavailable: reason }, from the message's own transaction. */
  async function sendingWallet(to, entry, sent) {
    sent ??= await sentOf(to, entry)
    if (!sent) return { unavailable: 'no node returned a payload matching the entry' }
    let r, t
    try { r = await receiptOf(sent.tx) } catch (e) { if (chainFailure(e)) return { unavailable: e.message }; throw e }
    if (!r || r.status !== 1 || r.blockNumber !== entry.blockNumber) return { unavailable: 'the hint\'s receipt does not confirm the entry' }
    const confirms = r.logs.some((l) => l.address === lower(hub) && l.topics[0] === SENT_TOPIC && l.topics[1] === lower(to) && l.topics[2] === '0x' + '00'.repeat(12) + lower(entry.from).slice(2) && l.topics[3] === lower(sent.ref) && l.data === sent.data)
    if (!confirms) return { unavailable: 'the hint\'s receipt has no matching Sent log' }
    if (r.logs.some((l) => l.topics[0] === TRANSFER_TOPIC && l.topics.length === 4)) return { indirect: true, reason: 'an ERC-721 transfer in the same transaction' }
    try { t = await txOf(sent.tx) } catch (e) { if (chainFailure(e)) return { unavailable: e.message }; throw e }
    if (!t) return { unavailable: 'the transaction could not be read' }
    if (t.to === lower(hub) || (t.to !== null && t.to === t.from)) return { wallet: checksumAddress(t.from) }
    return { indirect: true, reason: `the transaction went to ${t.to}, not the hub` }
  }

  // TAP-10 §17 finality: F = the smallest block at the chain's finality tag among nodes of at least min(3, operators)
  // operators (strict); without F, a `finalized` chain counts the 30 blocks below the head as pending, a `safe` chain all.
  async function isPending(block) {
    const tag = chainById(chainId)?.finality ?? 'safe'
    const seen = []
    try {
      await needRpc().call('eth_getBlockByNumber', [tag, false], { ...STRICT, project: (b) => { seen.push(Number(BigInt(b.number))); return 0 } })
      return block > Math.min(...seen)
    } catch (e) {
      if (!chainFailure(e)) throw e
      if (tag !== 'finalized') return true
      return block > (await needRpc().blockNumber()) - PENDING_WINDOW_BLOCKS
    }
  }

  return { inboxCount, inboxPage, sentOf, sendingWallet, isPending, chainId, hub, needRpc, strictRaw, receiptOf, txOf }
}
