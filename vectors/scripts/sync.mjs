#!/usr/bin/env node
// Build or check the vector package: copy every listed vector file byte for byte (from this repository, and from a local,
// read-only clone of TapeOutProtocol/TAPs at the commits named below), then write manifest.json and SHA256SUMS. Nothing is
// generated or edited: a file is either copied unchanged or refused. Not part of the published package.
//   node vectors/scripts/sync.mjs --taps <clone>   copy and write (the clone must have the commits below; no network here)
//   node vectors/scripts/sync.mjs --check          check without a clone: copies of this repository's files, sums, manifest
// 构建或核对向量包：把列出的每个向量文件逐字节复制过来（来自本仓库，以及 TapeOutProtocol/TAPs 在下列提交上的本地只读克隆），
// 再写 manifest.json 与 SHA256SUMS。不生成、不改任何向量：要么原样复制，要么拒绝。不进发布包。
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = join(PKG, '..')
const FILES = join(PKG, 'files')

// What was read, and when: `git rev-parse` of a read-only clone on 2026-11-11 (origin/main and pull/N/head).
// 读取的内容与时间：2026-11-11 对只读克隆做 git rev-parse 的结果。
export const TAPS = {
  repo: 'TapeOutProtocol/TAPs',
  readAt: '2026-11-11',
  refs: {
    main: '527477ecb7cf68ee9e86d8292669d57fe1680572',
    pr52: 'b93cfb2d5812ebd483bc212986d6c33984df4218',
    pr54: 'c7f9d0d69599a106da6623e85dbcc7a78327398f',
    pr77: '9df84695885964680ce4df87076e18b4a440ad07',
    pr83: 'cbf4e03d2990d44bf3c8c6b0f4bc3da6e0a17a3d',
    pr84: '0b7317445be976cb750a979bb4ef7385eea245f6',
  },
}

// The status of each text, in the four phrases of scripts/tap-status-snapshot.json (read 2026-11-11).
// 每份文本的状态，只用 scripts/tap-status-snapshot.json 的四种说法。
const MERGED = { 'TAP-11': 8, 'TAP-13': 10, 'TAP-14': 12, 'TAP-15': 16, 'TAP-16': 18, 'TAP-17': 26, 'TAP-18': 47, 'TAP-19': 20, 'TAP-21': 28 }
const DRAFTS = {
  pr52: { pr: 52, title: 'Payment Vouchers for Container Services', state: 'in-review', file: 'TAPs/TAP-draft-payment-vouchers.md' },
  pr54: { pr: 54, title: 'Evidence-Backed Reviews between Containers', state: 'draft-pr', file: 'TAPs/TAP-draft-container-reviews.md' },
  pr77: { pr: 77, title: 'Visitor Grants for Container Service Calls', state: 'draft-pr', file: 'TAPs/TAP-draft-visitor-grants.md' },
  pr83: { pr: 83, title: 'Agent Passports for Container Services', state: 'in-review', file: 'TAPs/TAP-draft-agent-passport.md' },
  pr84: { pr: 84, title: 'Policy Circuit Gate', state: 'draft-pr', file: 'TAPs/TAP-draft-policy-circuit-gate.md' },
}

// Sections exactly as each TAP's Test Cases section states them for the file; null where it states none.
// 各 TAP 的 Test Cases 一节为该文件写明的章节，原样照抄；没写的为 null。
const MAIN = {
  'TAP-11': { 'canonical-json.json': '§6', 'content-signature.json': '§5', 'delegation.json': '§4', 'mainnet-11-1013.json': '§2', 'mainnet-11-1013-resolved.json': null, 'mainnet-12-1013-resolved.json': null },
  'TAP-13': { 'canonical-json-extra.json': '§2, TAP-11 §6', 'envelope.json': '§4, §5' },
  'TAP-14': { 'channel-keys.json': '§2, §3', 'inbox.json': '§6.1', 'handshake.json': '§5, §7, §8', 'session.json': '§9, §10.1', 'wire.json': '§10.2, §11, §12', 'channel-bus.json': '§12.1', 'negative.json': '§4 to §10' },
  'TAP-15': { 'tools-digest.json': '§3', 'envelopes.json': '§4.2, §5.1', 'hidden-text.json': '§3.4, §6 step 4' },
  'TAP-16': { 'attested-read.json': '§2–§7', 'contradiction-record.json': '§8' },
  'TAP-17': { 'receipts.json': '§4–§10', 'receipts-extra.json': '§4–§10', 'amounts.json': '§4', 'sse-hash.json': '§5.2', 'field-validation.json': '§3', 'stream-shapes.json': '§5.2, §6.1, §9.2, §9.3 item 8', 'receipts-done.json': '§6.1, §6.2, §7, §9.2' },
  'TAP-18': { 'vectors.json': null, 'worked-examples.json': null, 'thread-revocation-vectors.json': null },
  'TAP-19': { 'epoch.json': '§4, §5.1 to §5.3', 'messages.json': '§6.1, §6.2', 'membership.json': '§5.5, §6.3, §7, §8', 'negative.json': '§5.4, §5.5, §6.3' },
  'TAP-21': { 'trie.json': '§5', 'layouts-mainnet.json': '§3, §7, §8.1', 'negative.json': '§4 to §7.1', 'mainnet-bsc-11.1013.json': null },
}
// Draft vector files; the drafts' Test Cases sections name no section per file (the files cover the whole draft).
// 草案的向量文件；草案的 Test Cases 没有按文件写章节（文件覆盖整份草案）。
const DRAFT_FILES = {
  pr52: ['conversion.json', 'envelopes.json', 'rate-source.json', 'voucher.json'].map((n) => `assets/tap-draft-payment-vouchers/${n}`),
  pr54: ['assets/tap-draft-container-reviews/reviews.json'],
  pr77: ['assets/tap-draft-visitor-grants/visitor-grant.json'],
  pr83: ['assets/tap-draft-agent-passport/vectors.json'],
  pr84: ['vectors.json', ...['allowlist', 'daily-cap', 'deny-all', 'per-asset-limits', 'time-window'].map((n) => `policies/${n}.tapnet`)].map((n) => `assets/tap-draft-policy-circuit-gate/${n}`),
}
// Copies of a TAPs file that this repository already holds (byte for byte; checked by --check and the tests).
// 本仓库已有的 TAPs 文件副本（逐字节相同；--check 与测试会核对）。
const REPO_COPIES = {
  'pr77:assets/tap-draft-visitor-grants/visitor-grant.json': 'spec/vectors/interop-visitor-grant.json',
  'pr83:assets/tap-draft-agent-passport/vectors.json': 'passport/test/fixtures/vectors.json',
  'pr84:assets/tap-draft-policy-circuit-gate/vectors.json': 'policy-circuit/test/vectors/vectors.json',
  ...Object.fromEntries(['allowlist', 'daily-cap', 'deny-all', 'per-asset-limits', 'time-window'].map((n) => [`pr84:assets/tap-draft-policy-circuit-gate/policies/${n}.tapnet`, `policy-circuit/test/vectors/policies/${n}.tapnet`])),
  'main:assets/tap-15/tools-digest.json': 'server/test/fixtures/tap-draft-mcp-tools-digest.json',
}
// TapeAPI's own vector files (TAPI documents and proposals), with the text each names in its own `tap` or `description`.
// TapeAPI 自己的向量文件，以及文件自己的 `tap` 或 `description` 字段写的对应文本。
const OWN = [
  'spec/vectors/tapi-20-delegation.json', 'spec/vectors/tapi-20-content.json', 'spec/vectors/tapi-20-proof.json',
  'spec/vectors/tapi-21-canon.json', 'spec/vectors/tapi-21-envelope.json', 'spec/vectors/tapi-21-price-ref.json', 'spec/vectors/tapi-21-receipt-ref.json',
  'spec/vectors/tapi-22-voucher.json', 'spec/vectors/tapi-22-usd.json', 'spec/vectors/tapi-23-attested.json',
  'spec/vectors/tapi-26-channel.json', 'spec/vectors/tapi-26-identity.json', 'spec/vectors/tapi-26-v2-channel.json', 'spec/vectors/tapi-26-v2-identity.json',
  'spec/vectors/tapi-27-group.json', 'spec/vectors/tapi-27-group-v2.json', 'spec/vectors/tapi-27-v2-group.json', 'spec/vectors/tapi-27-v2-group-format2.json',
  'spec/vectors/container-agent.json', 'spec/vectors/tap-draft-container-reviews.json', 'spec/vectors/interop-visitor-grant-negative.json',
  'sdk/test/fixtures/ai-receipt-vectors.json',
]

const sha256 = (b) => createHash('sha256').update(b).digest('hex')
const git = (clone, ...a) => execFileSync('git', ['-C', clone, ...a], { maxBuffer: 64 << 20 })

export function plan() {
  const out = []
  for (const [tap, files] of Object.entries(MAIN)) {
    const dir = `assets/${tap.toLowerCase()}`
    for (const [name, section] of Object.entries(files)) {
      out.push({ ref: 'main', path: `${dir}/${name}`, follows: { text: tap, pr: MERGED[tap], state: 'merged', file: `TAPs/${tap}.md` }, section, sectionFrom: section ? `${tap}, Test Cases` : null })
    }
  }
  for (const [ref, files] of Object.entries(DRAFT_FILES)) {
    const d = DRAFTS[ref]
    for (const path of files) out.push({ ref, path, follows: { text: `TAPs #${d.pr} (${d.title})`, pr: d.pr, state: d.state, head: TAPS.refs[ref], file: d.file }, section: null, sectionFrom: null })
  }
  out.push({ ref: 'main', path: 'LICENSE', follows: null, section: null, sectionFrom: null, license: true })
  for (const e of out) { e.to = `taps/${e.ref}/${e.path}`; e.source = { repo: TAPS.repo, ref: e.ref === 'main' ? 'main' : `pull/${e.ref.slice(2)}/head`, commit: TAPS.refs[e.ref], path: e.path }; const c = REPO_COPIES[`${e.ref}:${e.path}`]; if (c) e.alsoIn = c }
  for (const path of OWN) out.push({ own: true, to: `tapeapi/${path}`, source: { repo: 'BruceLanLan/tapeapi', path } })
  out.push({ own: true, license: true, to: 'tapeapi/LICENSE-SPEC', source: { repo: 'BruceLanLan/tapeapi', path: 'LICENSE-SPEC' } })
  return out
}

// The text a TapeAPI file names for itself: its `tap` member, else the first sentence of `description` or `note`.
// TapeAPI 文件自己写的对应文本：`tap` 字段，没有就取 `description` 或 `note` 的第一句。
function ownStatement(buf) {
  let j; try { j = JSON.parse(buf.toString('utf8')) } catch { return null }
  if (typeof j.tap === 'string') return { field: 'tap', text: j.tap }
  for (const k of ['description', 'note']) if (typeof j[k] === 'string') return { field: k, text: j[k].split(/(?<=[.:])\s/)[0] }
  return null
}

const BUILD = { taps: TAPS, files: 'files/', sums: 'SHA256SUMS', states: {
  merged: 'merged as Draft (merging is not adoption) / 合并为 Draft（合并不等于被采纳）',
  'in-review': 'submitted (in review) / 已提交（评审中）',
  'draft-pr': 'submitted, now a draft PR / 已提交，目前转为 draft PR',
} }

export function manifestFor(entries, read) {
  const files = entries.map((e) => {
    const b = read(e)
    const m = { path: `files/${e.to}`, bytes: b.length, sha256: sha256(b), source: e.source }
    if (e.license) m.license = true
    if (e.alsoIn) m.sameBytesAs = `BruceLanLan/tapeapi ${e.alsoIn}`
    // A TapeAPI file follows whatever text it names itself (a TAPI document, a proposal or a draft); nothing is added.
    // TapeAPI 的文件对应它自己写明的文本（TAPI 文档、提案或草案），这里不另加说法。
    if (e.own && !e.license) m.follows = { text: 'as stated in the file', statedInFile: ownStatement(b) }
    else if (e.follows) { m.follows = { ...e.follows }; m.section = e.section; m.sectionFrom = e.sectionFrom }
    return m
  })
  return { name: '@tapeapi/vectors', note: 'Every file under files/ is a byte-for-byte copy of the source named here; nothing in it was generated for this package. Sections are as the source text states them; null means it states none. / files/ 下每个文件都是这里所列来源的逐字节副本，没有为本包生成任何内容。章节照抄来源文本，null 表示来源没写。', ...BUILD, entries: files }
}

const sumsOf = (m) => m.entries.map((e) => `${e.sha256}  ${e.path}`).join('\n') + '\n'

function walk(dir) { return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p] }) }

export function check() {
  const problems = []
  const m = JSON.parse(readFileSync(join(PKG, 'manifest.json'), 'utf8'))
  const listed = new Set(m.entries.map((e) => e.path))
  for (const p of walk(FILES).map((p) => relative(PKG, p).split('\\').join('/'))) if (!listed.has(p)) problems.push(`${p}: not in manifest.json`)
  const want = new Map(plan().map((e) => [`files/${e.to}`, e]))
  for (const e of m.entries) {
    if (!want.has(e.path)) problems.push(`${e.path}: not in the plan of sync.mjs`)
    const p = join(PKG, e.path)
    if (!existsSync(p)) { problems.push(`${e.path}: missing`); continue }
    const b = readFileSync(p)
    if (sha256(b) !== e.sha256 || b.length !== e.bytes) problems.push(`${e.path}: bytes differ from manifest.json`)
    const repoCopy = e.source.repo === 'BruceLanLan/tapeapi' ? e.source.path : e.sameBytesAs?.replace(/^BruceLanLan\/tapeapi /, '')
    if (repoCopy && sha256(readFileSync(join(REPO, repoCopy))) !== e.sha256) problems.push(`${e.path}: differs from ${repoCopy} in this repository`)
  }
  for (const e of want.values()) if (!listed.has(`files/${e.to}`)) problems.push(`files/${e.to}: in the plan, not in manifest.json`)
  if (readFileSync(join(PKG, 'SHA256SUMS'), 'utf8') !== sumsOf(m)) problems.push('SHA256SUMS does not match manifest.json')
  return problems
}

function build(clone) {
  for (const [ref, commit] of Object.entries(TAPS.refs)) {
    const got = git(clone, 'rev-parse', `${commit}^{commit}`).toString().trim()
    if (got !== commit) throw new Error(`${ref}: the clone does not have ${commit}`)
  }
  const entries = plan()
  const read = (e) => (e.own ? readFileSync(join(REPO, e.source.path)) : git(clone, 'cat-file', 'blob', `${e.source.commit}:${e.source.path}`))
  for (const e of entries) {
    const b = read(e)
    if (e.alsoIn && sha256(readFileSync(join(REPO, e.alsoIn))) !== sha256(b)) throw new Error(`${e.to}: ${e.alsoIn} in this repository is not the same bytes`)
    mkdirSync(dirname(join(FILES, e.to)), { recursive: true })
    writeFileSync(join(FILES, e.to), b)
  }
  const m = manifestFor(entries, (e) => readFileSync(join(FILES, e.to)))
  writeFileSync(join(PKG, 'manifest.json'), JSON.stringify(m, null, 2) + '\n')
  writeFileSync(join(PKG, 'SHA256SUMS'), sumsOf(m))
  return m
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2)
  if (a[0] === '--taps' && a[1]) { const m = build(a[1]); process.stdout.write(`wrote ${m.entries.length} files, manifest.json and SHA256SUMS\n`); const p = check(); if (p.length) { process.stderr.write(p.join('\n') + '\n'); process.exit(1) } }
  else if (a[0] === '--check') { const p = check(); if (p.length) { process.stderr.write(p.join('\n') + '\n'); process.exit(1) } process.stdout.write('vectors: every copy, sum and manifest entry agrees\n') }
  else { process.stderr.write('usage: node vectors/scripts/sync.mjs --taps <clone of TapeOutProtocol/TAPs> | --check\n'); process.exit(2) }
}
