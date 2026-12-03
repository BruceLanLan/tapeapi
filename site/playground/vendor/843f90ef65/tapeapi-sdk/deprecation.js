// Internal, not a package export. 3.3: the deprecation notices (the 4.0 candidate, fused, removes no export; the notices
// that said a path leaves @tapeapi/sdk are withdrawn: review-payment-kit, usd-pricing, agent-kit-plans). Each kind is
// written once per process, to stderr only (console.warn: stderr in Node, the console in a browser), never to stdout and
// never into a result, so every value and every JSON output stays byte for byte the same; TAPEAPI_NO_DEPRECATION=1 in the
// environment turns them all off (read on each notice; a browser has no environment, so there they are always on). Each
// points to its section of the 4.0 upgrade guide (docs/guides/upgrade-4.0.md). The 2.0 `conform: false` warning is not
// one of these: it goes through `onWarning` and its text is GOLDEN (index.js).
// 内部模块，不导出。3.3：弃用提示（4.0 候选（融合）不删任何导出；说某条路径要离开 @tapeapi/sdk 的提示都已收回：review-payment-kit、
// usd-pricing、agent-kit-plans）。每种每个进程只写一次，只写 stderr（console.warn：Node 里
// 是 stderr，浏览器里是控制台），绝不写 stdout、绝不进任何结果，所以所有返回值和 JSON 输出逐字节不变；环境变量
// TAPEAPI_NO_DEPRECATION=1 全部关掉（每次提示时读；浏览器没有环境变量，所以总是开着）。每条都指向 4.0 升级指南的对应小节。
// 2.0 的 `conform: false` 警告不在其中：它走 `onWarning`，文字是 GOLDEN（见 index.js）。
export const UPGRADE_4_GUIDE = 'https://tapeapi.fun/docs/en/upgrade-4.0'

export const DEPRECATIONS = Object.freeze({
  'labels-v1': `labels: 'v1' (the TAPI-26/27 version 1 labels of channels and groups) is deprecated and not recommended: use 'v2', the default since 2.0, for new channels and groups; 'v1' is still accepted, to open a channel or restore a group made under v1; see ${UPGRADE_4_GUIDE}#the-labels-v1-option`,
})

const shown = new Set()
/** True when TAPEAPI_NO_DEPRECATION=1 is in the environment (never in a browser). / 环境里有 TAPEAPI_NO_DEPRECATION=1 时为真 */
export const deprecationsOff = () => globalThis.process?.env?.TAPEAPI_NO_DEPRECATION === '1'
/** Write the notice of `kind` to stderr, the first time in this process only. / 只在本进程第一次时把该种提示写到 stderr */
export function deprecated(kind) {
  if (shown.has(kind) || deprecationsOff() || !Object.prototype.hasOwnProperty.call(DEPRECATIONS, kind)) return
  shown.add(kind)
  try { console.warn(`[tapeapi] DEPRECATED ${kind}: ${DEPRECATIONS[kind]}`) } catch { /* a notice never breaks the caller / 提示绝不影响调用方 */ }
}
