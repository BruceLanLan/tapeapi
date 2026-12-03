#!/usr/bin/env node
// tapeapi-doctor (@experimental): the provider-side check of an AI service on TapeAPI, from a TapeOut name, a container
// address or a sidecar's URL to a receipt that verifies (sdk/src/doctor.js lists the checks). Every failed check says what
// is missing, where to fix it and the next command, in English and Chinese; the exit status is for CI. Reads only: it
// signs nothing, sends no transaction, and its one request per endpoint carries a key that cannot be valid unless
// --key-env names the operator's own. Its own command, not a mode of tapeapi-verify, whose exit 0 means "stopped".
// tapeapi-doctor（实验性）：服务方对自己 AI 服务的逐项检查，失败时用中英双语给出缺什么、去哪改、下一条命令；退出码供 CI 使用。只读。
//
//   npx -y --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz tapeapi-doctor 42.1013.tape
//   node sdk/bin/tapeapi-doctor.js --offline http://127.0.0.1:8080      (from a checkout / 从检出运行)
import { readFileSync, realpathSync, existsSync, readdirSync, lstatSync } from 'node:fs'
import { dirname, join, relative, isAbsolute, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createTapeAPI, rpcUrlsFor, operatorOf, CHAINS, chainByKey, usdPricing } from '../src/index.js'
// 3.3: the commands pass the SDK's own usdPricing explicitly (then to keep a usd-pricing notice off their users'
// terminals; since the 3.3 core quote checks (usd-quote.js) createTapeAPI writes no such notice either way, and passing it gives the same results)
// 3.3：命令显式传入 SDK 的 usdPricing（当时为了不让命令使用者看到 usd-pricing 提示；3.3 的核心报价核验（usd-quote.js）起，createTapeAPI 两种写法都不发这条
// 提示，传入与否结果相同）
const PAYMENT = { usdPricing }
import { diagnose, formatReport, redactSecret, doctorCommands } from '../src/doctor.js'
import { scanUpgrade4, formatUpgrade4 } from '../src/upgrade-4-check.js'

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const DEFAULT_RPC = rpcUrlsFor(56)
const self = (() => { try { return realpathSync(fileURLToPath(import.meta.url)) } catch { return null } })()

/** How this command was run, so the commands the report names paste as they are (ONB2-1, ONB2-3). / 本命令的运行方式。 */
export function howRun(file = self, cwd = process.cwd(), version = VERSION) {
  if (!file) return {}
  const trial = join(dirname(file), '..', '..', 'examples', 'relay-trial', 'trial.mjs')
  const rel = (p) => { const r = relative(cwd, p); return r && !isAbsolute(r) ? r.split('\\').join('/') : p }
  if (existsSync(trial)) return { run: 'checkout', bin: rel(file), trial: rel(trial) }
  return { run: /[\\/]_npx[\\/]/.test(file) ? 'npx' : 'installed', version }
}
const CMDS = doctorCommands(howRun())

/**
 * @experimental (3.0) The separate package @tapeapi/passport, loaded only when a passport is asked for: installed, or
 * next to this SDK in a checkout. null when it is not there. Only the bin layer (Node) loads it; src/ never imports it.
 * 独立包 @tapeapi/passport，只在需要护照时加载：已安装，或检出里与 SDK 并列。没有时为 null。只有 bin 层加载它。
 */
export async function loadPassport(binDir = dirname(fileURLToPath(import.meta.url))) {
  try { return await import('@tapeapi/passport') } catch (e) { if (e?.code !== 'ERR_MODULE_NOT_FOUND') throw e }
  const file = join(binDir, '..', '..', 'passport', 'src', 'passport-public.js')
  return existsSync(file) ? import(pathToFileURL(file).href) : null
}

const USAGE = `tapeapi-doctor ${VERSION} (experimental): check an AI service on TapeAPI, step by step, from the provider's side.
检查 TapeAPI 上的 AI 服务（服务方视角），逐项给出结论与中英双语的修复提示。

Usage: ${CMDS.doctor('[options] <target>')}

14 checks, in order: name, circuit, container, activation, manifest-file, manifest-format, delegation, ai-field, prices,
endpoints, reach, cors, receipt, receipt-lookup. "activation" (TAP-10 §6.3): since 2.0 the checks resolve as TAP-10 / TAP-11
say (the default of createTapeAPI()), so an unpaid name FAILS: a 2.0 client answers "unpaid" and does not resolve the service
(its site files stay readable). With --no-conform the checks resolve as 1.x did and activation only warns (--strict: fails).
14 项检查，依次为：名字、电路、容器、激活、清单文件、清单格式、委托、ai 字段、价目表、端点、可访问、CORS、回执、按 id 取回执。
“激活”（TAP-10 §6.3）：2.0 起各项检查按 TAP-10 / TAP-11 解析（createTapeAPI() 的默认），未付费的名字算失败：2.0 客户端得到 unpaid、
不解析此服务（站点文件仍可读）。--no-conform 时按 1.x 解析，激活只警告（--strict 时算失败）。

  <target>             your TapeOut name (42.1013.tape is an example name; on X Layer or Base with its area code,
                       1.2.344.tape), your container address (0x...), or your sidecar's URL (https://api.example.com;
                       http only on 127.0.0.1 / localhost)
  --offline            URL only: do not read the chain (a local or throwaway identity, e.g. the local trial)
  --key-env <VAR>      also make one real call per endpoint with the API key held in environment variable VAR (your
                       own key: your gateway charges it a few input tokens and 1 output token, 16 on
                       openai-responses, whose minimum is 16). The key goes only to the host you name (for a name:
                       the hosts of its signed endpoints), only over https, and is shown as *** in every report.
                       Without it, the one request per endpoint carries a key that cannot be valid: no tokens are
                       spent, unless your gateway accepts any key (then the same few tokens; the doctor warns)
  --allow-http         with --key-env: allow sending your key over plain http to a loopback sidecar
                       (127.0.0.1 / localhost) only
  --model <id>         the model for those requests (default: the first model of each format in your price table)
  --origin <url>       the Origin sent in the CORS checks (default https://example.org)
  --json               print the report as JSON on stdout (for CI and scripts)
  --lang <en|zh|both>  language of the text report (default both)
  --strict             a warning fails too (exit 1)
  --timeout <s>        per HTTP request (default 15)
  --rpc <url,url,...>  BNB Chain nodes; each chain read needs 2 to agree (default: ${DEFAULT_RPC.length} public nodes of distinct operators)
  --rpc-xlayer <urls>  X Layer nodes      --rpc-base <urls>  Base nodes
  --no-conform         resolve as 1.x did (createTapeAPI({ conform: false }), deprecated): activation only warns.
                       Ignored for a sidecar URL, which is always read the 1.x way (dev: true counts as conform: false)
                       按 1.x 解析（conform: false，已弃用）：激活只警告。对 sidecar 的网址无效：网址模式始终按 1.x 读取
                       （dev: true 视同 conform: false）
  --escrows <a,b,...>  experimental: escrow instances to compare your contribution across (read-only; a difference is
                       a note, never a failure)
  --passport           experimental (3.0): one more check after manifest-format, the Agent Passport of this circuit as
                       the open draft TAPs #83 says (needs @tapeapi/passport; not one of the 14; no passport published
                       is a skip, not a failure)
                       实验性：在清单格式之后多查一项 Agent 护照（按未合并的 TAPs #83 草案；需要 @tapeapi/passport；
                       不属于 14 项；没有发布护照记为跳过，不算失败）
  --upgrade-4.0 [dir]  3.3: instead of the checks above, a read-only scan of the source of a project (default: the
                       current directory) for what 4.0 changes: engines.node, below 4.0's Node floor (24, decided
                       2026-11-17). 4.0 removes no export: payment names, the tapeapi-* commands, conform: false and
                       labels: 'v1' stay and are not findings. Each finding names its section of the 4.0 upgrade
                       guide. No network; no file is changed. Exit 0 nothing found, 1 findings
                       3.3：不做上面的检查，改为只读扫描项目源码（默认当前目录），找 4.0 会变的东西：查低于 4.0 Node 下限（24，
                       11-17 已定）的 engines.node。4.0 不删任何导出：付款名字、tapeapi-* 命令、conform: false、labels: 'v1'
                       都留着，不算发现。每条指向 4.0 升级指南的对应小节。不联网，不改任何文件。退出码 0 没有发现，1 有发现
  --version, --help

No service yet? Run the local trial first (no key, no circuit, no cost):
还没有自己的服务？先跑本地试跑（不需要密钥、电路，也不花钱）：
  ${CMDS.trial}

Exit status: 0 every check passed (warnings allowed unless --strict); 1 a check failed; 2 a usage mistake; 3 the
chain or the network could not be read (a timeout, a refused connection, DNS), so nothing was decided: run it again.
退出码：0 全部通过（除非 --strict，否则允许警告）；1 有检查失败；2 用法错误；3 链或网络读不到（超时、拒绝连接、DNS）、无法判定：请重试。
`

// Usage mistakes in both languages: --lang is not read yet (ONB2-7) / 用法错误双语
const usage = (en, zh) => Object.assign(new Error(en), { zh })
function parseArgs(argv) {
  const o = { target: null, offline: false, allowHttp: false, keyEnv: null, model: null, origin: null, json: false, lang: 'both', strict: false, timeout: 15, rpc: null, chainRpc: {}, noConform: false }
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i], v
    const eq = a.startsWith('--') ? a.indexOf('=') : -1
    if (eq > 0) { v = a.slice(eq + 1); a = a.slice(0, eq) }
    const value = () => {
      if (v !== undefined) return v
      if (i + 1 >= argv.length) throw usage(`${a} needs a value`, `${a} 需要一个值`)
      return argv[++i]
    }
    switch (a) {
      case '--help': case '-h': o.help = true; break
      case '--version': case '-v': o.version = true; break
      case '--offline': o.offline = true; break
      case '--allow-http': o.allowHttp = true; break
      case '--json': o.json = true; break
      case '--passport': o.passport = true; break
      case '--strict': o.strict = true; break
      // 3.3: the 4.0 check of a project's source (upgrade-4-check.js) / 3.3：项目源码的 4.0 体检
      case '--upgrade-4.0': o.upgrade4 = true; break
      // 2.0: the 1.x resolution (conform: false, deprecated) / 2.0：1.x 的解析（conform: false，已弃用）
      case '--no-conform': o.noConform = true; break
      case '--key-env': o.keyEnv = value(); if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(o.keyEnv)) throw usage('--key-env takes the NAME of an environment variable, not the key itself', '--key-env 接收环境变量的名字，而不是密钥本身'); break
      case '--model': o.model = value(); break
      case '--origin': o.origin = value(); if (!/^https?:\/\/[^/\s]+$/.test(o.origin)) throw usage('--origin must be an origin, like https://example.org', '--origin 必须是一个源，例如 https://example.org'); break
      case '--lang': o.lang = value(); if (!['en', 'zh', 'both'].includes(o.lang)) throw usage('--lang must be en, zh or both', '--lang 只能是 en、zh 或 both'); break
      case '--timeout': o.timeout = Number(value()); if (!Number.isFinite(o.timeout) || o.timeout <= 0) throw usage('--timeout must be a positive number of seconds', '--timeout 必须是正数（秒）'); break
      case '--escrows': o.escrows = value().split(',').map((s) => s.trim()).filter(Boolean); if (!o.escrows.length || !o.escrows.every((e) => /^0x[0-9a-fA-F]{40}$/.test(e))) throw usage('--escrows takes escrow addresses separated by commas', '--escrows 接收以逗号分隔的托管地址'); break
      case '--rpc': o.rpc = value().split(',').map((s) => s.trim()).filter(Boolean); break
      case '--rpc-xlayer': case '--rpc-base': o.chainRpc[chainByKey(a.slice(6)).chainId] = value().split(',').map((s) => s.trim()).filter(Boolean); break
      default:
        if (a.startsWith('-')) throw usage(`unknown option ${a}`, `未知选项 ${a}`)
        if (o.target) throw usage('give one target only', '只能给一个检查对象')
        o.target = a
    }
  }
  if (o.upgrade4) {
    // only the report options go with it: the scan reads files, never the chain or the network / 只能配报告选项：扫描只读文件
    const net = ['offline', 'allowHttp', 'keyEnv', 'model', 'origin', 'rpc', 'escrows', 'passport', 'noConform'].filter((k) => o[k] && (!Array.isArray(o[k]) || o[k].length))
    if (net.length || Object.keys(o.chainRpc).length || o.timeout !== 15) throw usage('--upgrade-4.0 reads files only: it takes a directory, --json, --lang and --strict', '--upgrade-4.0 只读文件：只接受一个目录、--json、--lang 与 --strict')
    return o
  }
  if (o.target && /^http:\/\//i.test(o.target)) {
    let h = ''
    try { h = new URL(o.target).hostname } catch { throw usage(`${o.target} is not a URL`, `${o.target} 不是网址`) }
    if (!/^(127\.0\.0\.1|localhost|\[::1\])$/.test(h)) throw usage('http is accepted only on 127.0.0.1 / localhost; a public sidecar must be https', '只有 127.0.0.1 / localhost 接受 http；公开的旁路必须用 https')
  }
  if (o.passport && o.offline) throw usage('--passport reads the chain: it does not go with --offline', '--passport 要读链：不能与 --offline 同用')
  if (o.offline && o.target && !/^https?:\/\//i.test(o.target)) throw usage('--offline applies to a sidecar URL only: a name or a container is read on chain', '--offline 只用于旁路地址：名字或容器要读链')
  if (o.allowHttp && o.target && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/|$)/i.test(o.target)) throw usage('--allow-http applies to a loopback sidecar URL only (http://127.0.0.1:PORT or http://localhost:PORT)', '--allow-http 只用于回环地址上的旁路（http://127.0.0.1:端口 或 http://localhost:端口）')
  return o
}

async function main() {
  let opts
  try { opts = parseArgs(process.argv.slice(2)) } catch (e) { process.stderr.write(`tapeapi-doctor: ${e.message}\ntapeapi-doctor: ${e.zh ?? e.message}\n\n${USAGE}`); process.exit(2) }
  if (opts.help) { process.stdout.write(USAGE); return }
  if (opts.version) { process.stdout.write(`${VERSION}\n`); return }
  if (opts.upgrade4) return upgrade4(opts)
  if (!opts.target) { process.stderr.write(`tapeapi-doctor: no target: give your TapeOut name, your container address or your sidecar's URL\ntapeapi-doctor: 没有检查对象：请给出你的 TapeOut 名字、容器地址或旁路地址\n\n${USAGE}`); process.exit(2) }
  let key = null
  if (opts.keyEnv) {
    key = process.env[opts.keyEnv]
    if (!key) { process.stderr.write(`tapeapi-doctor: the environment variable ${opts.keyEnv} is empty\ntapeapi-doctor: 环境变量 ${opts.keyEnv} 是空的\n`); process.exit(2) }
  }
  const urlMode = /^https?:\/\//i.test(opts.target)
  const rpcUrls = opts.rpc ?? DEFAULT_RPC
  if (new Set(rpcUrls.map(operatorOf)).size < 2) { process.stderr.write('tapeapi-doctor: --rpc needs nodes of at least 2 independent operators (every chain read must be agreed by 2)\ntapeapi-doctor: --rpc 至少需要 2 家独立运营方的节点（每次读链须 2 家一致）\n'); process.exit(2) }
  for (const [id, urls] of Object.entries(opts.chainRpc)) {
    if (new Set(urls.map(operatorOf)).size < 2) { process.stderr.write(`tapeapi-doctor: --rpc-${CHAINS[id].key} needs nodes of at least 2 independent operators\ntapeapi-doctor: --rpc-${CHAINS[id].key} 至少需要 2 家独立运营方的节点\n`); process.exit(2) }
  }
  const chains = Object.fromEntries(Object.entries(opts.chainRpc).map(([id, urls]) => [id, { rpcUrls: urls }]))
  // URL mode reads the sidecar's own manifest (a dev-sourced resolve, which still checks the holder on chain).
  // 地址模式读取旁路自己的清单（dev 来源的解析，仍在链上核对持有人）。
  // 2.0: a name or a container is checked with the default resolution (TAP-10 / TAP-11), or the 1.x one with --no-conform
  // (URL mode reads with dev: true, the 1.x resolution, either way) / 2.0：名字或容器按默认解析检查，--no-conform 时按 1.x
  const api = urlMode && opts.offline ? null : createTapeAPI({ rpcUrls, quorum: 2, chains, payment: PAYMENT, ...(urlMode ? { dev: true } : {}), ...(opts.noConform && !urlMode ? { conform: false } : {}) })
  let report
  try {
    report = await diagnose(opts.target, { api, offline: opts.offline, key, ...(opts.allowHttp ? { allowHttp: true } : {}), model: opts.model ?? undefined, origin: opts.origin ?? undefined, timeoutMs: opts.timeout * 1000, commands: CMDS, ...(opts.escrows ? { escrows: opts.escrows } : {}), ...(opts.passport ? { passport: await passportOption(api) } : {}) })
  } catch (e) {
    process.stderr.write(`tapeapi-doctor: ${redactSecret(String(e?.message ?? e), key)}\n`)
    process.exit(e?.code === 'INVALID_ARGUMENT' ? 2 : 3)
  }
  let exit = report.exitCode
  if (opts.strict && exit === 0 && report.counts.warn) exit = 1
  if (opts.json) {
    // No key in the report: every text is redacted (diagnose does it; again here). / 报告里没有密钥：每段文字都已脱敏（diagnose 做过，这里再做一次）。
    process.stdout.write(JSON.stringify(redactSecret({ tool: 'tapeapi-doctor', version: VERSION, target: report.target, mode: report.mode, chainId: report.chainId, resolution: report.resolution, ok: exit === 0, exitCode: exit, strict: opts.strict, counts: report.counts, checks: report.checks, ...(report.warnings ? { warnings: report.warnings } : {}) }, key), null, 2) + '\n')
  } else {
    process.stdout.write(redactSecret(formatReport(report, { lang: opts.lang, version: VERSION }), key) + '\n')
    if (opts.strict && report.exitCode === 0 && exit === 1) process.stdout.write(`${opts.lang === 'zh' ? '--strict：警告按失败计' : opts.lang === 'en' ? '--strict: warnings count as failures' : '--strict: warnings count as failures / 警告按失败计'}\n`)
  }
  process.exit(exit)
}

// 3.3: the 4.0 check (`--upgrade-4.0 [dir]`). Reads the project's files, never writes one, sends nothing. Skips
// node_modules and the dot-directories but .github; does not follow symbolic links; reads at most MAX_FILES files of at
// most MAX_BYTES each and says how many it skipped. --strict changes nothing here (a finding already exits 1).
// 3.3：4.0 体检。只读项目文件，不写、不外发。跳过 node_modules 和除 .github 外的点目录；不跟随符号链接；最多读 MAX_FILES 个、
// 每个最多 MAX_BYTES 字节，并说明跳过了多少。
const MAX_FILES = 20000, MAX_BYTES = 1 << 20
const SCANNED = /\.(?:[cm]?[jt]s|[jt]sx|sh|bash|ya?ml|toml|mk)$|(?:^|\/)(?:package\.json|Makefile|Dockerfile|Procfile|justfile)$/i
export function readProject(root) {
  const files = [], skipped = { large: 0, over: 0 }
  const walk = (dir) => {
    let names
    try { names = readdirSync(dir).sort() } catch { return }
    for (const n of names) {
      const p = join(dir, n)
      let st
      try { st = lstatSync(p) } catch { continue }
      if (st.isSymbolicLink()) continue
      if (st.isDirectory()) { if (n !== 'node_modules' && (!n.startsWith('.') || n === '.github')) walk(p); continue }
      const rel = relative(root, p).split('\\').join('/')
      if (!st.isFile() || !SCANNED.test(rel)) continue
      if (st.size > MAX_BYTES) { skipped.large++; continue }
      if (files.length >= MAX_FILES) { skipped.over++; continue }
      try { files.push({ path: rel, text: readFileSync(p, 'utf8') }) } catch { /* unreadable: left out / 读不了就跳过 */ }
    }
  }
  walk(root)
  return { files, skipped }
}
function upgrade4(opts) {
  const root = resolve(opts.target ?? '.')
  let st = null
  try { st = lstatSync(root) } catch { /* below / 见下 */ }
  if (!st?.isDirectory()) { process.stderr.write(`tapeapi-doctor: ${opts.target ?? '.'} is not a directory\ntapeapi-doctor: ${opts.target ?? '.'} 不是目录\n`); process.exit(2) }
  const { files, skipped } = readProject(root)
  const findings = scanUpgrade4(files)
  const exit = findings.length ? 1 : 0
  if (opts.json) {
    process.stdout.write(JSON.stringify({ tool: 'tapeapi-doctor', check: 'upgrade-4.0', version: VERSION, root: opts.target ?? '.', files: files.length, skipped, ok: exit === 0, exitCode: exit, findings }, null, 2) + '\n')
  } else {
    process.stdout.write(formatUpgrade4(findings, { lang: opts.lang, root: opts.target ?? '.' }) + '\n')
    if (skipped.large || skipped.over) process.stdout.write(`skipped ${skipped.large} file(s) over 1 MiB and ${skipped.over} over ${MAX_FILES} files / 跳过 ${skipped.large} 个超过 1 MiB 的文件、${skipped.over} 个超出 ${MAX_FILES} 个上限的文件\n`)
  }
  process.exit(exit)
}

// The doctor's passport check reads with the doctor's own client (its nodes, its processor table). / 用 doctor 自己的客户端读取。
async function passportOption(api) {
  const mod = await loadPassport()
  return mod ? { resolve: (input) => mod.resolvePassport(input, { api: typeof api?.forChain === 'function' ? api.forChain(56) : api }) } : null
}

const argv1 = (() => { try { return process.argv[1] && realpathSync(process.argv[1]) } catch { return null } })()
if (self && self === argv1) main().catch((e) => { process.stderr.write(`tapeapi-doctor: fatal: ${e?.stack || e}\n`); process.exit(3) })
