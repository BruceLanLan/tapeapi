// 3.3: the phase-0 and phase-1 payment facts the SDK core reads (agent-verify.js, review-verify.js): the TAP-10 §16
// content decoder and its attachment check, the inbox page size, the execute selectors, the escrow's MAX_SESSION, the
// session-history entry and the two history rules, the read-back of a sent plan (planApplied) and the reconciliation of
// a delivery's spend statement (spendEvidence), and the registry of a payment kit's inbox readers. They only look at
// data: nothing here reads the chain, signs, sends or pays. Moved here verbatim from agent-pay.js (which imports and
// re-exports them, the same objects) so that no core module imports agent-pay.js; the private helpers they use are
// copied unchanged, and agent-pay.js keeps its own. Internal, not a package export.
// 3.3：SDK 核心（agent-verify.js、review-verify.js）读取的阶段 0 与阶段 1 付款事实：TAP-10 §16 内容解码与附件检查、收件箱分页大小、
// execute 选择器、托管的 MAX_SESSION、会话历史条目与两条历史规则、计划发出后的读回（planApplied）、交付花费说明的对账
// （spendEvidence），以及付款工具收件箱读取器的登记表。只看数据：不读链、不签名、不发送、不付款。从 agent-pay.js 原样移来
// （agent-pay.js 再导入并转发，对象相同），使核心模块不再 import agent-pay.js；用到的私有小函数原样复制一份，agent-pay.js 保留自己那份。
// 内部模块，不导出。
import { TapeAPIError } from './errors.js'
import { findDuplicateKey } from './canon.js'
import { selector, isAddress, eqAddr, checksumAddress, ZERO_ADDRESS } from './abi.js'
import { normalizeMandate, mandateHashOf } from './agent-sig.js'

export const MAX_ATTACHMENTS = 4                // TAP-10 §16
export const INBOX_PAGE_MAX = 200               // TAP-10 §13.6
// ERC-6551 account execute(to, value, data, operation); operation 0 = CALL
export const EXECUTE_SELECTOR = selector('execute(address,uint256,bytes,uint8)')
const HEX32 = /^0x[0-9a-fA-F]{64}$/
const AMOUNT_RE = /^[1-9][0-9]{0,77}$/
const TOKEN_ID_RE = /^(0|[1-9][0-9]{0,77})$/
const bad = (msg, reason) => { throw new TapeAPIError('INVALID_ARGUMENT', msg, reason ? { reason } : undefined) }

// ---------- TAP-10 §16 content, §16.1 asset attachments ----------
/** §16.1 for the three asset types; returns the attachment with hex in lowercase, or null when it fails. Images are not
 *  asset attachments and are not checked here. / 只核对三种资产附件 */
export function checkAssetAttachment(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null
  if (!['native', 'erc20', 'erc721'].includes(a.type)) return null
  if (!Number.isSafeInteger(a.chainId) || a.chainId <= 0) return null
  if (typeof a.tx !== 'string' || !HEX32.test(a.tx)) return null
  const out = { type: a.type, chainId: a.chainId, tx: a.tx.toLowerCase() }
  if (a.type !== 'native') { if (!isAddress(a.token)) return null; out.token = a.token.toLowerCase() }
  if (a.type === 'erc721') { if (typeof a.tokenId !== 'string' || !TOKEN_ID_RE.test(a.tokenId)) return null; out.tokenId = a.tokenId }
  else { if (typeof a.amount !== 'string' || !AMOUNT_RE.test(a.amount)) return null; out.amount = a.amount }
  return out
}
function depthOver(v, max, d = 1) {
  if (d > max) return true
  if (v && typeof v === 'object') for (const x of Object.values(v)) if (depthOver(x, max, d + 1)) return true
  return false
}
function loneSurrogate(v) {
  const s = (x) => typeof x === 'string' && /(?:[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF])/.test(x)
  if (s(v)) return true
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (s(k) || loneSurrogate(x)) return true
  return false
}
/**
 * TAP-10 §16 decoding, in its order: { status: 'ok' | 'damaged' | 'unsupported', message?, attachments, dropped, images }.
 * Attachments never make a message damaged: each asset attachment that fails §16.1 is dropped and counted, elements
 * beyond the fourth count as dropped, a non-array `attachments` counts as one. `images` counts image attachments, which
 * this SDK neither checks nor drops. Subject and body are plain text (TAP-10 §16 rendering is the caller's).
 */
export function decodeContent(bytes) {
  const out = (status, extra = {}) => ({ status, attachments: [], dropped: 0, images: 0, ...extra })
  if (!(bytes instanceof Uint8Array)) bad('content must be bytes')
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return out('damaged', { reason: 'byte order mark' })
  let text, v
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return out('damaged', { reason: 'not UTF-8' }) }
  try { v = JSON.parse(text) } catch { return out('damaged', { reason: 'not JSON' }) }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out('damaged', { reason: 'not a JSON object' })
  if (depthOver(v, 32)) return out('damaged', { reason: 'nested deeper than 32 levels' })
  if (findDuplicateKey(text) !== null) return out('damaged', { reason: 'duplicate member name' })
  if (loneSurrogate(v)) return out('damaged', { reason: 'unpaired surrogate' })
  if (typeof v.v === 'number' && v.v !== 1) return out('unsupported', { reason: `v ${v.v}` })
  if (typeof v.kind === 'string' && v.kind !== 'message') return out('unsupported', { reason: `kind ${v.kind.slice(0, 40)}` })
  if (v.v !== 1 || v.kind !== 'message' || typeof v.body !== 'string' || (v.subject !== undefined && typeof v.subject !== 'string')) return out('damaged', { reason: 'v, kind, body or subject missing or of another type' })
  const message = { v: 1, kind: 'message', body: v.body }
  if (v.subject !== undefined) message.subject = [...v.subject].slice(0, 200).join('')
  if (Number.isSafeInteger(v.ts) && v.ts >= 0) message.ts = v.ts
  const res = out('ok', { message })
  if (v.attachments === undefined) return res
  if (!Array.isArray(v.attachments)) { res.dropped = 1; return res }
  res.dropped = Math.max(0, v.attachments.length - MAX_ATTACHMENTS)
  for (const a of v.attachments.slice(0, MAX_ATTACHMENTS)) {
    if (a && a.type === 'image') { res.images++; continue }
    const c = checkAssetAttachment(a)
    if (c) res.attachments.push(c); else res.dropped++
  }
  return res
}
const PAY_INTERNALS = new WeakMap()
/** @internal The inbox readers of a createPaymentKit() result (review-verify.js only); null for anything else. */
export function paymentKitInternals(kit) { return PAY_INTERNALS.get(kit) ?? null }
export const MAX_SESSION_S = 30 * 86400   // the escrow's MAX_SESSION / 托管的 MAX_SESSION
// The container's execute reverts with this selector and (paid, required) when the TapeOut fee is short (read on BNB
// Smart Chain mainnet by simulation; no getter) / 容器 execute 费用不足时以此选择器与 (paid, required) 回滚
export const EXECUTE_FEE_SELECTOR = '0xafd49700'
const uintOf = (v, name) => {
  let n
  if (typeof v === 'bigint') n = v
  else if (typeof v === 'number' && Number.isSafeInteger(v)) n = BigInt(v)
  else if (typeof v === 'string' && TOKEN_ID_RE.test(v)) n = BigInt(v)
  else bad(`${name} must be a whole number (a decimal string without leading zeros, a safe integer or a bigint)`)
  if (n < 0n || n >= 1n << 256n) bad(`${name} must be 0 or more and fit uint256`)
  return n
}
// ---- the session history (S4b): what the holder's console authorised / 会话历史：持有人控制台授权过的会话 ----
const HASH_RE = /^0x[0-9a-f]{64}$/
/**
 * @experimental (phase 1) One session the console authorised (or found in SessionAuthorized logs): { chainId, escrow,
 * consumer, provider, key, expires, mandateHash } with addresses checksummed, expires Unix seconds and mandateHash the
 * mandate it was authorised for, or null when not known (an entry read from the logs). claimedAtPlan (review p1m3 B1):
 * the channel's claimedOf when this mandate's plan first funded it (a decimal string), carried forward by every re-run;
 * null when not known (an entry read from the logs, or a plan made without the claimedOf fact). block (review p1m3
 * recheck 3): the block the plan's facts were read at (the kit's holderPlan writes its pin into `record`), or for a log
 * entry the block of its SessionAuthorized log; null when not known. Throws INVALID_ARGUMENT.
 * 一条会话记录；mandateHash 未知（取自日志）时为 null。claimedAtPlan：本授权书的计划第一次为该通道充值时的 claimedOf，重跑沿用；未知为 null。
 */
export function sessionEntry(e) {
  if (!e || typeof e !== 'object') bad('a session entry is an object')
  if (!Number.isSafeInteger(e.chainId) || e.chainId <= 0) bad('session entry: chainId must be a positive integer')
  for (const k of ['escrow', 'consumer', 'provider', 'key']) if (!isAddress(e[k]) || eqAddr(e[k], ZERO_ADDRESS)) bad(`session entry: ${k} must be a non-zero address`)
  if (!Number.isSafeInteger(e.expires) || e.expires <= 0) bad('session entry: expires must be Unix seconds')
  if (e.mandateHash != null && (typeof e.mandateHash !== 'string' || !HASH_RE.test(e.mandateHash.toLowerCase()))) bad('session entry: mandateHash must be a bytes32 or null')
  const claimedAtPlan = e.claimedAtPlan == null ? null : uintOf(e.claimedAtPlan, 'session entry: claimedAtPlan').toString()
  if (e.block != null && (!Number.isSafeInteger(e.block) || e.block < 0)) bad('session entry: block must be a block number or null')
  return { chainId: e.chainId, escrow: checksumAddress(e.escrow), consumer: checksumAddress(e.consumer), provider: checksumAddress(e.provider), key: checksumAddress(e.key), expires: e.expires, mandateHash: e.mandateHash == null ? null : e.mandateHash.toLowerCase(), claimedAtPlan, block: e.block ?? null }
}
// A session-history entry belongs to mandate `m` (planned for `consumer`) when it carries m's hash, or, read from the
// logs (no hash), when it is on one of m's capped channels for that consumer and ends at m's expires (§2.4)
// 历史条目属于授权书 m：带 m 的哈希；或取自日志（无哈希）、在本 consumer 的带金额通道上且到期等于 m 的 expires
function belongsTo(m, mandateHash, consumer) {
  const cappedSet = new Set(m.scope.filter((s) => s.cap !== '0').map((s) => s.provider.toLowerCase()))
  return (e) => (e.mandateHash !== null ? e.mandateHash === mandateHash : eqAddr(e.consumer, consumer) && e.expires === m.expires && cappedSet.has(e.provider.toLowerCase()))
}
/**
 * Review p1m3 recheck (CE-3, CE-4): the channels (escrow, consumer) to `provider` other than (escrow, consumer) on which
 * the session history records this mandate's agent key: a provider that moved its escrow, a holder that changed (or a
 * second wallet), the other funding path. The kit reads each at its pinned block and passes them to escrowPlan as the
 * provider's `elsewhere` fact. Internal (not exported by @tapeapi/sdk/agent).
 * 复核 CE-3、CE-4：会话历史里本授权书的钥匙出现过、而不是 (escrow, consumer) 的通道；kit 在钉块上逐一读取，作为 `elsewhere` 事实交给 escrowPlan。
 */
export function mandateChannelsElsewhere(mandate, { chainId, hub, consumer, provider, escrow, history }) {
  const m = normalizeMandate(mandate)
  const belongs = belongsTo(m, mandateHashOf(chainId, hub, m), consumer)
  const out = new Map()
  for (const h of history.map(sessionEntry)) {
    if (h.chainId !== chainId || !eqAddr(h.provider, provider) || !eqAddr(h.key, m.agentKey) || !belongs(h)) continue
    if (escrow && eqAddr(h.escrow, escrow) && eqAddr(h.consumer, consumer)) continue
    out.set(`${h.escrow}:${h.consumer}`.toLowerCase(), { escrow: h.escrow, consumer: h.consumer })
  }
  return [...out.values()]
}
/**
 * Review p1m3 recheck 3 (N1): the kit's holderPlan and closeOut never run without a session history. It is the only thing
 * that makes the cap hold over several channels (another escrow, another consumer); left out, key-reused, funded-elsewhere
 * and channel-session-live were skipped in silence. [] is the console saying it has no record. Returns the history;
 * INVALID_ARGUMENT otherwise. Internal (not exported by @tapeapi/sdk/agent).
 * 复核 3（N1）：kit 的 holderPlan 与 closeOut 必须给会话历史；[] 表示控制台确认没有记录。内部函数。
 */
export function requireHistory(o, what) {
  if (!Array.isArray(o?.history)) bad(`${what} needs history: the console's session history (sessionHistory().entries(), with every plan's record), or [] when the console confirms it has none. Without it a channel this mandate's key was authorised on elsewhere (another escrow, another consumer) cannot be seen, and the cap could be funded twice (review p1m3 recheck 3; draft §10.5)`)
  return o.history
}
/**
 * @experimental (phase 1) After the holder sent a plan: the readings at a block after it (createAgentKit(api).afterPlan
 * reads them) compared with the plan, draft §2.5 step 4 and M3: for each check, allowance(consumer, escrow) must be 0
 * (allowance-not-zero, with the plan's approve(escrow, 0) to send); for each capped item, the channel plus what the
 * agent key has spent since the plan must be exactly the cap (channel-not-at-cap), and the agent key's session exactly
 * expires (session-not-set). What the key spent is claimed − the record's claimedAtPlan (review p1m3 B1: a channel the
 * key legitimately spent is not short); when the record has no claimedAtPlan (a plan made without the claimed fact) the
 * channel alone is compared with the cap, and a channel below it may have been spent: never top it up from this alone.
 *   readings  { allowances: [{ escrow, allowance }], channels: [{ provider, channel, session, claimed }] } (claimed is
 *             required for an item whose record has claimedAtPlan; the kit's afterPlan reads it)
 * Returns { ok, problems: [{ code, message, escrow?, provider?, cause? }], approveZero: [steps] }. A channel-not-at-cap
 * has a cause (review p1m3 recheck): 'excess' (above the target), 'fund-failed' (below, and its escrow's allowance is not
 * 0), 'withdrawn-or-not-sent' (below with the allowance at 0: withdrawn by the holder, or a step never sent; nothing to
 * top up unless the holder wants it), 'spent-unknown' (below, and the record has no claimedAtPlan).
 * The target is cap − the record's spentElsewhere (review p1m3 recheck), the cap when it has none.
 * 计划发出后的读回：额度为 0、通道恰为 cap、会话恰为 expires；额度不为 0 时给出 approve(escrow, 0)。
 */
export function planApplied(plan, mandate, readings = {}) {
  if (!plan || !Array.isArray(plan.checks) || !Array.isArray(plan.totals)) bad('plan must be an escrowPlan result')
  const m = normalizeMandate(mandate)
  const problems = [], approveZero = []
  const allowances = new Map((readings.allowances ?? []).map((a) => [String(a.escrow).toLowerCase(), uintOf(a.allowance ?? 0n, 'allowance')]))
  const channels = new Map((readings.channels ?? []).map((c) => [String(c.provider).toLowerCase(), c]))
  for (const k of plan.checks) {
    const a = allowances.get(k.escrow.toLowerCase())
    if (a === undefined) bad(`readings: no allowance for escrow ${k.escrow}`)
    if (a !== 0n) { problems.push({ code: 'allowance-not-zero', escrow: k.escrow, message: `${k.owner} still lets ${k.escrow} pull ${a} of ${k.token}: a fund failed midway; send the approve(escrow, 0)` }); approveZero.push(k.ifNot) }
  }
  for (const s of m.scope.filter((x) => x.cap !== '0')) {
    const c = channels.get(s.provider.toLowerCase())
    if (!c) bad(`readings: no channel for ${s.provider}`)
    const ch = uintOf(c.channel ?? 0n, 'channel'), se = uintOf(c.session ?? 0n, 'session')
    const rec = (Array.isArray(plan.record) ? plan.record : []).find((r) => eqAddr(r.provider, s.provider))
    const start = rec?.claimedAtPlan == null ? null : uintOf(rec.claimedAtPlan, 'record claimedAtPlan')
    // review p1m3 recheck: what the key spent on the mandate's earlier channels to this provider is part of the cap
    // 复核：钥匙在本授权书到该 provider 的早先通道上花掉的也占 cap
    const elsewhere = rec?.spentElsewhere == null ? 0n : uintOf(rec.spentElsewhere, 'record spentElsewhere')
    const target = elsewhere >= BigInt(s.cap) ? 0n : BigInt(s.cap) - elsewhere
    const ofTarget = elsewhere ? `cap ${s.cap} minus the ${elsewhere} the key spent on this mandate's earlier channels: ${target}` : `the cap is ${s.cap}`
    if (start !== null) {
      // review p1m3 B1: what the key spent since the plan counts toward the cap / 审查 p1m3 B1：钥匙自计划以来花掉的计入 cap
      if (c.claimed === undefined || c.claimed === null) bad(`readings: no claimed (claimedOf) for ${s.provider}: the plan recorded claimedAtPlan, and without it a spent channel cannot be told from a short one`)
      const claimed = uintOf(c.claimed, 'claimed')
      if (claimed < start) bad(`readings: claimedOf of ${s.provider} is ${claimed}, below the plan's claimedAtPlan ${start}: not this plan's channel`)
      const spent = claimed - start
      // review p1m3 recheck (3): short of the target, a fund that failed midway leaves its allowance; with the allowance
      // back to 0 the channel was withdrawn from (or a fund step was never sent), which needs nothing
      // 复核建议 3：低于目标时，中途失败的 fund 会留下额度；额度已为 0 即通道被取回过（或某笔 fund 没发），不需要补
      const funded = Array.isArray(plan.steps) && plan.steps.some((st) => st.kind === 'fund' && eqAddr(st.provider, s.provider))
      const left = funded && rec?.escrow ? allowances.get(String(rec.escrow).toLowerCase()) : undefined
      const short = ch + spent < target
      const cause = !short ? 'excess' : left !== undefined && left !== 0n ? 'fund-failed' : 'withdrawn-or-not-sent'
      const what = { excess: ': withdraw the excess', 'fund-failed': `: a fund failed midway (the allowance is still ${left}): send the approve(escrow, 0), then run the plan again with the session history`, 'withdrawn-or-not-sent': ': no allowance is left over, so no fund failed with its approve outstanding: either the channel was withdrawn from since the plan (requestWithdraw + withdraw: expected, nothing to send), or a fund step was never sent; run the plan again with the session history only to fund it back (it funds only what the key has not spent)' }[cause]
      if (ch + spent !== target) problems.push({ code: 'channel-not-at-cap', cause, provider: s.provider, message: `the channel (${plan.consumer}, ${s.provider}) holds ${ch} and the agent key spent ${spent} on it since the plan: ${ch + spent} in all, ${ofTarget}${what}` })
    } else if (ch !== target) problems.push({ code: 'channel-not-at-cap', cause: ch > target ? 'excess' : 'spent-unknown', provider: s.provider, message: `the channel (${plan.consumer}, ${s.provider}) holds ${ch}, ${ofTarget}${ch < target ? ' (if the agent key has spent on it since, this is expected: never top it up from this reading alone; read claimedOf)' : ''}` })
    if (se !== BigInt(m.expires)) problems.push({ code: 'session-not-set', provider: s.provider, message: `the agent key's session on (${plan.consumer}, ${s.provider}) ends at ${se}, the mandate at ${m.expires}` })
  }
  return { ok: problems.length === 0, problems, approveZero }
}
const U256_STR = /^(0|[1-9][0-9]*)$/
const u256Str = (v) => typeof v === 'string' && U256_STR.test(v) && BigInt(v) < 1n << 256n
/**
 * @experimental (phase 1, M7) A delivery's spend statement reconciled (draft §6.1 S8, R16). Inputs:
 *   spend      the deliver result's `spend` member
 *   mandate    the thread's mandate (its capped scope items)
 *   calls      the delivery's receipts that verified, as [{ provider, method, ok }]; only ok ones count
 *   readings   the verifier's own channel readings at its pinned block, [{ provider, escrow, claimedAtCheck }] (the
 *              phase-1 check's `scope`), or null: no comparison with the chain
 *   prices     { [provider, lower case]: { [method]: price } } (decimal strings, the manifest's priceBEM in base units),
 *              or null: no reconciliation with the receipts
 * Problems, in this order: spend-evidence-malformed (not an array, or more entries than capped providers: nothing else is
 * checked; an entry that is not an object with a provider and a non-zero escrow address and the three amounts as decimal
 * strings, or a provider named twice); spend-provider-out-of-scope (not a capped scope item); spend-evidence-inconsistent
 * (claimedAtDelivery below claimedAtStart, or spent not their difference). Warnings, per entry left: spend-escrow-changed
 * (the verifier reads the provider on another escrow: no comparison), spend-above-chain (the verifier's claimedOf on the
 * same escrow is below claimedAtDelivery: the statement is not on chain at the verifier's block), spend-above-cap (the
 * amount measured, spentNow when it is known, else spent, above the cap: someone else settled on the channel too), then
 * spend-exceeds-receipts or spend-below-receipts (the amount
 * compared, spentNow = the verifier's claimedOf − claimedAtStart when it reads the same escrow at or above the start, else
 * spent, against expected = the sum of the prices of the provider's ok calls, when every such call's method has a price);
 * last, spend-evidence-incomplete for each capped provider no entry names. Items: { provider, escrow, claimedAtStart,
 * claimedAtDelivery, spent, claimedNow, spentNow, calls, expected, reconciled: 'equal' | 'above' | 'below' | null }.
 * ok when there is no problem. Pure.
 * 交付花费说明的对账。问题：格式错、写了不带金额的 provider、算不平；其余不符一律是警告（换了托管、链上读数低于说明、超过 cap、
 * 多于或少于回执 × 单价、漏写带金额的 provider）。纯函数。
 */
export function spendEvidence(spend, { mandate, calls = [], readings = null, prices = null } = {}) {
  const m = normalizeMandate(mandate)
  const capped = m.scope.filter((s) => s.cap !== '0')
  const problems = [], warnings = [], items = []
  const out = { ok: false, problems, warnings, items }
  if (!Array.isArray(spend) || spend.length > capped.length) {
    problems.push({ code: 'spend-evidence-malformed', message: `spend must be an array of at most ${capped.length} entries, one per capped provider` })
    return out
  }
  const named = new Set()
  const seen = new Set()
  for (const [i, e] of spend.entries()) {
    const at = `spend[${i}]`
    const pv = e && typeof e === 'object' && isAddress(e.provider) ? e.provider.toLowerCase() : null
    if (pv) named.add(pv)
    if (!pv || !isAddress(e.escrow) || eqAddr(e.escrow, ZERO_ADDRESS) || !u256Str(e.claimedAtStart) || !u256Str(e.claimedAtDelivery) || !u256Str(e.spent)) {
      problems.push({ code: 'spend-evidence-malformed', message: `${at}: { provider, escrow, claimedAtStart, claimedAtDelivery, spent }, addresses and decimal strings` })
      continue
    }
    if (seen.has(pv)) { problems.push({ code: 'spend-evidence-malformed', provider: checksumAddress(e.provider), message: `${at}: ${checksumAddress(e.provider)} is named twice` }); continue }
    seen.add(pv)
    const s = capped.find((x) => eqAddr(x.provider, pv))
    if (!s) { problems.push({ code: 'spend-provider-out-of-scope', provider: checksumAddress(e.provider), message: `${at}: ${checksumAddress(e.provider)} is not a provider with a cap in the mandate's scope` }); continue }
    const start = BigInt(e.claimedAtStart), atDel = BigInt(e.claimedAtDelivery), spent = BigInt(e.spent)
    if (atDel < start || spent !== atDel - start) { problems.push({ code: 'spend-evidence-inconsistent', provider: s.provider, message: `${at}: spent ${spent} is not claimedAtDelivery ${atDel} − claimedAtStart ${start}` }); continue }
    const item = { provider: s.provider, escrow: checksumAddress(e.escrow), claimedAtStart: e.claimedAtStart, claimedAtDelivery: e.claimedAtDelivery, spent: e.spent, claimedNow: null, spentNow: null, calls: 0, expected: null, reconciled: null }
    items.push(item)
    const warn = (code, message) => warnings.push({ code, provider: s.provider, message })
    const rd = Array.isArray(readings) ? readings.find((x) => x && isAddress(x.provider) && eqAddr(x.provider, s.provider)) : null
    if (rd && isAddress(rd.escrow) && u256Str(rd.claimedAtCheck)) {
      if (!eqAddr(rd.escrow, e.escrow)) warn('spend-escrow-changed', `${s.provider} is read on escrow ${checksumAddress(rd.escrow)}; the statement is for ${item.escrow}: not compared with the chain`)
      else {
        const now = BigInt(rd.claimedAtCheck)
        item.claimedNow = now.toString()
        if (now >= start) item.spentNow = (now - start).toString()
        if (now < atDel) warn('spend-above-chain', `the statement says claimedOf ${atDel} at delivery; the chain reads ${now} at the verifier's block`)
      }
    }
    // review m7 F2: the verifier's own reading wins over the statement's word (spentNow when it reads the same escrow at or
    // above the start, else spent): a statement that says 50 under a cap of 50 does not hide a chain that reads 60
    // 审查 m7 F2：核验方自己的读数优先于说明的话（读到同一托管且不低于开工值时用 spentNow，否则用 spent）
    const paid = item.spentNow !== null ? BigInt(item.spentNow) : spent
    if (paid > BigInt(s.cap)) warn('spend-above-cap', `the channel paid ${paid} since the start, above the cap ${s.cap}: something else settled on it too`)
    const mine = (Array.isArray(calls) ? calls : []).filter((c) => c && c.ok === true && isAddress(c.provider) && eqAddr(c.provider, s.provider))
    item.calls = mine.length
    const table = prices && typeof prices === 'object' ? prices[s.provider.toLowerCase()] : undefined
    if (table && typeof table === 'object' && mine.every((c) => typeof c.method === 'string' && Object.hasOwn(table, c.method) && u256Str(table[c.method]))) {
      const expected = mine.reduce((a, c) => a + BigInt(table[c.method]), 0n)
      item.expected = expected.toString()
      const measured = item.spentNow !== null ? BigInt(item.spentNow) : spent
      item.reconciled = measured === expected ? 'equal' : measured > expected ? 'above' : 'below'
      if (item.reconciled === 'above') warn('spend-exceeds-receipts', `the channel paid ${measured} since the start, more than the ${mine.length} receipted call(s) at their prices (${expected}): calls left out of the evidence, or someone else settled on the channel`)
      if (item.reconciled === 'below') warn('spend-below-receipts', `the channel paid ${measured} since the start, less than the ${mine.length} receipted call(s) at their prices (${expected}): a provider that has not settled yet (it may, for 48 hours), or calls paid from another channel (R16)`)
    }
  }
  for (const s of capped) if (!named.has(s.provider.toLowerCase())) warnings.push({ code: 'spend-evidence-incomplete', provider: s.provider, message: `the statement names no entry for ${s.provider}` })
  out.ok = problems.length === 0
  return out
}

export { PAY_INTERNALS }   // 3.3: createPaymentKit (agent-pay.js) registers each kit's inbox readers here / 3.3：createPaymentKit 在这里登记
