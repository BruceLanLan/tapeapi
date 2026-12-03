// Internal, not a package export: the 4.0 check of `tapeapi-doctor --upgrade-4.0` (3.3). A static, read-only scan of the
// text of a user's project for what 4.0 really changes. The 4.0 candidate (fused, Bruce 11-17) removes no export: the
// payment names and the tapeapi-* commands stay in @tapeapi/sdk, so an import of them or a command line is not a
// finding any more, and neither are `conform: false`, `--no-conform` and `labels: 'v1'`, which the candidate keeps
// (deprecated, not removed; decided 2026-11-17). What is left: an `engines.node` below the 4.0 Node floor, only
// when that floor is above the 3.x one (NODE_FLOOR_4; 4.0 raises it to 24, decided 2026-11-17).
// Pure: it gets the files as { path, text } (sdk/bin/tapeapi-doctor.js reads them, never writes, and sends nothing
// anywhere); no network, no module of the user's project is run. Each finding names its section of the 4.0 upgrade
// guide. A finding is a pointer for a person to look at, not a proof: the scan reads text, not a parsed program, so a
// comment or a string can make one, and a name passed through a variable is missed.
// 内部模块，不导出：`tapeapi-doctor --upgrade-4.0` 的 4.0 体检（3.3）。对用户项目文本的静态只读扫描，只找 4.0 真正会变的东西。
// 4.0 候选（融合，Bruce 11-17）不删任何导出：付款名字和 tapeapi-* 命令都留在 @tapeapi/sdk，所以导入它们、调用命令都不再算发现。
// 候选版也保留 `conform: false`、`--no-conform` 和 `labels: 'v1'`（仍弃用，但不删；2026-11-17 已定），它们也不再算发现。剩下的只有
// 低于 4.0 Node 下限的 `engines.node`（只在这个下限高于 3.x 下限时才查；4.0 把 Node 下限升到 24，2026-11-17 已定，见 NODE_FLOOR_4）。纯函数：文件以 { path, text } 传入（由 sdk/bin/tapeapi-doctor.js
// 只读地读取，不写、不外发）；不联网，不运行用户项目的任何模块。每条发现都指向 4.0 升级指南的对应小节。发现只是提示人去看，不是证明：
// 扫描读的是文本而不是解析后的程序，注释或字符串也可能命中，经变量传递的名字会漏掉。
import { UPGRADE_4_GUIDE } from './deprecation.js'

// The 82 names `./agent` forwards from the five payment files, by file (sdk/src/agent-public.js), and the root's
// `usdPricing`: they stay in @tapeapi/sdk in 4.0 (fused), and @tapeapi/pay has every one, the same objects. Not a
// finding any more; scripts/check-upgrade-4-guide.mjs uses the list to hold the 4.0 guide to saying each one stays. The
// test holds this list to agent-public.js and to pay/src/index.js.
// `./agent` 从五个付款文件转发的 82 个名字（按文件）与根上的 `usdPricing`：4.0（融合）照旧留在 @tapeapi/sdk，@tapeapi/pay 也全都有，
// 对象相同。不再算发现；check-upgrade-4-guide.mjs 用这份名单要求 4.0 指南写明每一个都照旧可用。
export const PAYMENT_NAMES_4 = Object.freeze({
  'agent-pay': Object.freeze(['createPaymentKit', 'paymentOrder', 'encodeContent', 'decodeContent', 'checkAssetAttachment', 'describeTx', 'SENT_TOPIC', 'TRANSFER_TOPIC', 'ATTACHMENT_STALE_S', 'ATTACHMENT_CROWDED', 'MAX_ATTACHMENTS', 'INBOX_PAGE_MAX', 'PENDING_WINDOW_BLOCKS', 'ATTACHMENT_RESULTS', 'TRANSFER_SELECTOR', 'EXECUTE_SELECTOR', 'escrowPlan', 'ESCROW_PLAN_PATHS', 'MAX_SESSION_S', 'closeOutPlan', 'planApplied', 'sessionHistory', 'sessionEntry', 'EXECUTE_FEE_SELECTOR', 'closeOutNext', 'closeOutSent', 'CLOSE_OUT_STATE_VERSION', 'CLOSE_OUT_RESEND_S', 'CLOSE_OUT_STAGES', 'createSpendLimiter', 'spendDecision', 'spendRecheck', 'spendPin', 'spendRecord', 'SPEND_REFUSALS', 'SPEND_STOPS', 'SPEND_RECORD_VERSION', 'SPEND_DEFAULT_CALL_PRICE_PERCENT', 'spendResume', 'SPEND_RESUME_REFUSALS', 'spendStatement', 'spendEvidence', 'SPEND_EVIDENCE_PROBLEMS', 'SPEND_EVIDENCE_WARNINGS']),
  'agent-vault': Object.freeze(['passphraseKeyVault', 'keyVaultKey', 'keyVaultSeal', 'keyVaultOpen', 'keyVaultParse', 'keyVaultAad', 'spendKeyContext', 'KEY_VAULT_VERSION', 'KEY_VAULT_SCRYPT', 'KEY_VAULT_SALT_BYTES', 'KEY_VAULT_NONCE_BYTES', 'KEY_VAULT_MIN_PASSPHRASE', 'KEY_VAULT_PREFIX']),
  enforcement: Object.freeze(['ENFORCEMENTS', 'enforcementBackend']),
  'x402-batch': Object.freeze(['ENFORCEMENT_X402_BATCH', 'X402_SETTLEMENT', 'X402_PERMIT2_COLLECTOR', 'PERMIT2', 'X402_SPEC_COMMIT', 'X402_MIN_WITHDRAW_DELAY_S', 'X402_MAX_WITHDRAW_DELAY_S', 'X402_DEFAULT_MAX_WITHDRAW_DELAY_S', 'X402_DEFAULT_SESSION_S', 'X402_EOA_ONLY', 'x402ChannelConfig', 'x402ChannelId', 'x402VoucherDigest', 'x402ClaimBatchDigest', 'permit2DomainSeparator', 'x402DepositDigest', 'x402Tx', 'x402ChannelState', 'x402CheckPayer', 'x402Terms', 'x402VoucherSigner', 'x402Payer', 'x402Acceptance']),
})
export const ROOT_PAYMENT_NAMES_4 = Object.freeze(['usdPricing'])
/** The commands of @tapeapi/sdk's `bin` field; they stay in the SDK in 4.0 (fused) / @tapeapi/sdk 的 bin 命令，4.0（融合）照旧留在 SDK */
export const SDK_BINS = Object.freeze(['tapeapi', 'tapeapi-doctor', 'tapeapi-mcp', 'tapeapi-verify'])
/** The Node floor of 3.x (engines.node >=22) / 3.x 的 Node 下限 */
export const NODE_FLOOR_3 = 22
/** The Node floor of 4.0: 24, decided 2026-11-17 (22, the 3.x floor, would turn the engines finding off).
 *  / 4.0 的 Node 下限：24，2026-11-17 已定（设回 3.x 的 22 即关掉 engines 这条）。 */
export const NODE_FLOOR_4 = 24

/** The kinds of finding, each with its section of the 4.0 upgrade guide / 发现的种类，各自对应 4.0 升级指南的小节 */
export const UPGRADE_4_RULES = Object.freeze({
  'node-engines': { anchor: 'node-24', en: `engines.node admits a Node below ${NODE_FLOOR_4}: 4.0 needs Node ${NODE_FLOOR_4} or later`, zh: `engines.node 允许低于 ${NODE_FLOOR_4} 的 Node：4.0 需要 Node ${NODE_FLOOR_4} 或更高` },
})

const lineAt = (text, i) => text.slice(0, i).split('\n').length
const snippet = (text, i) => { const s = text.lastIndexOf('\n', i - 1) + 1, e = text.indexOf('\n', i); return text.slice(s, e < 0 ? undefined : e).trim().slice(0, 160) }

/**
 * Whether a semver range of engines.node admits a version below `floor`: true when any comparator set has no lower bound
 * at `floor` or above (">=22", "^20 || ^22", "18.x", "*", ">=16 <25"). Ranges it cannot read are reported as admitting one.
 * engines.node 的 semver 范围是否允许低于 floor 的版本：任一比较组没有 >= floor 的下界即为 true。读不懂的范围也按允许处理。
 */
export function admitsBelow(range, floor = NODE_FLOOR_4) {
  if (typeof range !== 'string' || !range.trim()) return true
  return range.split('||').some((set) => {
    const parts = set.trim().split(/\s+/).filter(Boolean)
    if (!parts.length) return true
    // "a - b" hyphen range / 连字符范围
    if (parts.length === 3 && parts[1] === '-') return majorOf(parts[0]) < floor
    let lower = null
    for (const p of parts) {
      const m = /^(>=|>|\^|~|=)?v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?/.exec(p)
      if (!m) { if (/^<=?/.test(p)) continue; return true }
      const major = /^\d+$/.test(m[2]) ? Number(m[2]) : -1
      if (major < 0) return true
      // >N (or >N.x) starts at N+1; >N.M.P still admits more of N / >N 从 N+1 起；>N.M.P 仍允许 N 的更高版本
      const low = m[1] === '>' ? (m[3] === undefined || /[xX*]/.test(m[3]) ? major + 1 : major) : major
      lower = Math.max(lower ?? -1, low)
    }
    return lower === null || lower < floor
  })
}
const majorOf = (v) => { const m = /^v?(\d+)/.exec(v ?? ''); return m ? Number(m[1]) : -1 }

/**
 * Scan the files of a project. `files`: [{ path, text }] with paths relative to the project, '/'-separated. Returns the
 * findings in file and line order: { rule, path, line, text, names?, anchor, url, en, zh }.
 * 扫描项目文件。返回按文件、行排序的发现。
 */
export function scanUpgrade4(files) {
  const out = []
  const add = (rule, path, text, i, extra = {}) => {
    const r = UPGRADE_4_RULES[rule]
    out.push({ rule, path, line: lineAt(text, i), text: snippet(text, i), ...extra, anchor: r.anchor, url: `${UPGRADE_4_GUIDE}#${r.anchor}`, en: r.en, zh: r.zh })
  }
  for (const { path, text } of files) {
    if (typeof path !== 'string' || typeof text !== 'string') continue
    const base = path.split('/').pop()
    // engines.node only when 4.0 raises the Node floor (NODE_FLOOR_4, 24) / 只在 4.0 升 Node 下限时才查（24）
    if (base === 'package.json' && NODE_FLOOR_4 > NODE_FLOOR_3) {
      let pkg = null
      try { pkg = JSON.parse(text) } catch { /* not JSON: nothing to read / 不是 JSON */ }
      const node = pkg?.engines?.node
      if (node !== undefined && admitsBelow(String(node))) {
        const i = Math.max(0, text.search(/"node"\s*:/))
        add('node-engines', path, text, i, { engines: String(node) })
      }
    }
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line))
}

/** The text report, in English, Chinese or both / 文本报告 */
export function formatUpgrade4(findings, { lang = 'both', root = '.' } = {}) {
  const en = lang !== 'zh', zh = lang !== 'en'
  const lines = []
  if (en) lines.push(`tapeapi-doctor --upgrade-4.0: ${root}: a read-only scan of the source for what 4.0 changes (no export is removed: payment names and the commands stay in @tapeapi/sdk)`)
  if (zh) lines.push(`tapeapi-doctor --upgrade-4.0：${root}：只读扫描源码，找 4.0 会变的东西（不删任何导出：付款名字和命令都留在 @tapeapi/sdk）`)
  if (!findings.length) {
    if (en) lines.push('nothing found (the scan reads text: a name passed through a variable is not seen)')
    if (zh) lines.push('没有发现（扫描读的是文本：经变量传递的名字看不到）')
    return lines.join('\n')
  }
  for (const f of findings) {
    lines.push('', `${f.path}:${f.line}  ${f.text}`)
    if (f.names?.length) lines.push(`  ${f.names.join(', ')}`)
    if (en) lines.push(`  ${f.en}`)
    if (zh) lines.push(`  ${f.zh}`)
    lines.push(`  ${f.url}`)
  }
  const n = findings.length
  lines.push('')
  if (en) lines.push(`${n} finding${n === 1 ? '' : 's'}; nothing was changed. Each is a place to look at, not a proof.`)
  if (zh) lines.push(`共 ${n} 条发现；没有改动任何文件。每条只是值得看一下的地方，不是证明。`)
  return lines.join('\n')
}
