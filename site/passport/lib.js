// Passport lookup (tapeapi.fun/passport/): the pure part. Reads a TapeOut name out of the link's fragment or the input box,
// and turns a resolution of @tapeapi/passport (the draft's state word, its first reason, its warnings) into what the page
// shows. The sentences are the package's own (displayOf: the draft's English, our Chinese); this file writes no verdict.
// No DOM, no network, no storage: Node tests it offline (scripts/passport-page.test.mjs).
// 护照查询页的纯函数部分：从链接片段或输入框读出 TapeOut 名字，把 @tapeapi/passport 的解析结果（草案的状态词、第一个原因、警告）
// 变成页面要显示的内容。句子用包自己的（displayOf：英文是草案原句，中文是我们的），本文件不自己写结论。不碰 DOM、网络与存储。
import { displayOf, reasonZh, PASSPORT_NOTES } from '../playground/vendor/843f90ef65/tapeapi-passport/passport-text.js'
import { parseTapeName } from '../playground/vendor/843f90ef65/tapeapi-sdk/chains.js'

export const MAX_NAME = 120   // characters of input / 输入的字符上限

/** A name that cannot be looked up. / 不能查询的名字。 */
export class NameError extends Error {
  constructor(code, detail) { super(detail ? `${code}: ${detail}` : code); this.name = 'NameError'; this.code = code; this.detail = detail ?? null }
}

/**
 * The name in a fragment: `#4246.0.tape` (what the page writes) or `#name=4246.0.tape`. '' when there is none.
 * 片段里的名字：`#4246.0.tape`（本页写的形式）或 `#name=4246.0.tape`；没有时为 ''。
 */
export function nameFromFragment(hash) {
  let s = String(hash ?? '')
  if (s.startsWith('#')) s = s.slice(1)
  try { s = decodeURIComponent(s) } catch { return '' }
  if (s.startsWith('name=')) s = s.slice(5)
  return s.trim().slice(0, MAX_NAME + 1)
}

/** The fragment that shares a name. / 分享一个名字用的片段。 */
export const fragmentOf = (name) => `#${name}`

/**
 * A canonical BNB Smart Chain name (`<#ID>.<processor>.tape`), as the passport draft reads only chain 56; else NameError.
 * 只接受 BNB 链的规范名字（护照草案只读链 56），否则抛 NameError。
 */
export function checkName(text) {
  const s = String(text ?? '').trim()
  if (!s) throw new NameError('empty')
  if (s.length > MAX_NAME) throw new NameError('too-long')
  const p = parseTapeName(s)
  if (p === null) throw new NameError('not-a-name')
  if (p.error) throw new NameError('not-canonical', p.error)
  if (p.chainId !== 56) throw new NameError('not-bsc', p.name)
  return p.name
}

/** Messages of NameError, both languages. / NameError 的提示语。 */
export const NAME_ERRORS = Object.freeze({
  empty: { zh: '请输入一个 TapeOut 名字，例如 4246.0.tape。', en: 'Enter a TapeOut name, for example 4246.0.tape.' },
  'too-long': { zh: `名字太长（最多 ${MAX_NAME} 个字符）。`, en: `The name is too long (at most ${MAX_NAME} characters).` },
  'not-a-name': { zh: '这不是 TapeOut 名字。格式是 <#ID>.<处理器号>.tape，例如 4246.0.tape。', en: 'This is not a TapeOut name. The form is <#ID>.<processor>.tape, for example 4246.0.tape.' },
  'not-canonical': { zh: '名字不是规范写法：十进制、不带前导零、小写，#ID 至少为 1。', en: 'The name is not in canonical form: decimal, no leading zeros, lowercase, #ID at least 1.' },
  'not-bsc': { zh: '护照草案只读 BNB 链：名字不能带区号（<#ID>.<处理器号>.tape）。', en: 'The passport draft reads BNB Smart Chain only: the name carries no area code (<#ID>.<processor>.tape).' },
})

/**
 * How the verdict box is drawn: one tone per state word. No tone is a seal: CONFIRMED is drawn plain (D-7: no check
 * mark, no badge). / 结论框的样式：每个状态词一种。没有哪种是"印章"：CONFIRMED 用素色（D-7：无勾号、无徽章）。
 */
export const TONES = Object.freeze({
  CONFIRMED: 'confirmed', BROKEN: 'broken', AMBIGUOUS: 'pending', 'wallet-unset': 'pending', 'stale-agent-wallet': 'pending', UNAVAILABLE: 'unavailable',
})

const str = (v) => (v === null || v === undefined ? null : Array.isArray(v) ? v.map(String).join(', ') : String(v))

/**
 * What the page shows for a resolution `res` (resolvePassport or resolveFromSnapshot): the state word as the draft names
 * it, the package's sentence in both languages, the first reason (its draft name and its Chinese), the warnings by their
 * draft names, and the facts read, as plain strings. / 一次解析要显示的内容，全部是纯字符串。
 */
export function viewOf(res) {
  const sentence = res.display ?? displayOf(res)
  const reason = res.reasons?.[0] ?? null
  const facts = [
    ['name', res.name], ['container', res.container], ['holder', res.holder], ['agentId', res.agentId],
    ['processor', res.processor], ['tokenId', res.tokenId], ['pinnedBlock', res.pinnedBlock], ['blockHash', res.blockHash],
    ['unavailableRead', res.unavailableRead], ['detail', res.detail], ['reads', res.reads],
  ].map(([k, v]) => [k, str(v)]).filter(([, v]) => v !== null && v !== '')
  return {
    state: res.state,
    tone: TONES[res.state] ?? 'unavailable',
    sentence: { zh: sentence.zh, en: sentence.en },
    reason: reason === null ? null : { code: reason, zh: reasonZh(reason) },
    warnings: [...(res.warnings ?? [])],
    facts,
    holderHistoryChecked: res.checked?.holderHistory === true,
    draft: res.draft ? { pr: res.draft.pr, head: String(res.draft.head).slice(0, 7), merged: res.draft.merged === true } : null,
  }
}

/** Labels of the facts. / 事实字段的标签。 */
export const FACT_LABELS = Object.freeze({
  name: { zh: '名字', en: 'Name' }, container: { zh: '容器', en: 'Container' }, holder: { zh: '持有人', en: 'Holder' },
  agentId: { zh: 'agent 身份', en: 'Agent identity' }, processor: { zh: '处理器合约', en: 'Processor contract' }, tokenId: { zh: '#ID', en: '#ID' },
  pinnedBlock: { zh: '钉住的块', en: 'Pinned block' }, blockHash: { zh: '块哈希', en: 'Block hash' },
  unavailableRead: { zh: '没读到的一项', en: 'Read not obtained' }, detail: { zh: '细节', en: 'Detail' }, reads: { zh: '读取次数', en: 'Reads' },
})

/** The line every result carries (the package's). / 每个结果都附带的一行（包里的原文）。 */
export const EXPERIMENTAL = PASSPORT_NOTES.experimental

/** Host names of node URLs, for the page to say whom it asked. / 节点地址的主机名，页面据此说明问了谁。 */
export const hostsOf = (urls) => [...new Set(urls.map((u) => { try { return new URL(u).host } catch { return String(u) } }))]
