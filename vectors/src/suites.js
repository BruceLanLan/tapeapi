// The runnable suites of @tapeapi/vectors: which vector file, which operation, and how each vector entry becomes one case
// ({ id, op, input }) and the values expected back. Every input and every expected value is read from the vector file at
// run time; nothing is written here except the field names. The program under test never sees the expected values.
// No dependency: this file and run.js use only Node's standard library.
// 可运行的套件：哪个向量文件、哪种操作、每条向量怎样变成一个用例（{ id, op, input }）与期望的返回值。输入与期望值都在运行时
// 从向量文件读出；这里只写字段名。被测程序永远看不到期望值。不依赖任何包：本文件与 run.js 只用 Node 标准库。
import { readFileSync } from 'node:fs'

export const PKG_DIR = new URL('../', import.meta.url)
const load = (path) => JSON.parse(readFileSync(new URL(path, PKG_DIR), 'utf8'))
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => has(o, k)).map((k) => [k, o[k]]))

const T11 = 'files/taps/main/assets/tap-11/'
const T13 = 'files/taps/main/assets/tap-13/'
const OWN = 'files/tapeapi/spec/vectors/'
const PASSPORT = 'files/taps/pr83/assets/tap-draft-agent-passport/vectors.json'

// Each suite: name, file (a manifest path), text (where the rule is written), and build(v) -> [{ key, op, input, expected }]
// plus notRun: entries of the file this suite cannot carry as JSON, with the reason. / notRun：本套件无法用 JSON 传递的条目及原因。
export const SUITES = [
  {
    name: 'tap11.canonical-json', file: `${T11}canonical-json.json`, text: 'TAP-11 §6',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), op: 'canonical-json-text', input: { text: c.input }, expected: has(c, 'reject') ? { reject: true } : pick(c, ['canonical', 'keccak256']) })),
  },
  {
    name: 'tap13.canonical-json-extra', file: `${T13}canonical-json-extra.json`, text: 'TAP-13 §2, TAP-11 §6',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), op: 'canonical-json-text', input: { text: c.input }, expected: has(c, 'reject') ? { reject: true } : pick(c, ['canonical', 'keccak256']) })),
  },
  {
    name: 'tapi21.canon', file: `${OWN}tapi-21-canon.json`, text: 'TAPI-21 §3.3',
    build: (v) => [
      ...v.positive.map((c, i) => ({ key: `positive/${i}`, name: c.name, op: 'canonical-json-value', input: { value: c.input }, expected: pick(c, ['canonical', 'keccak256']) })),
      ...v.negative.flatMap((c, i) => has(c, 'text') ? [{ key: `negative/${i}`, name: c.name, op: 'canonical-json-text', input: { text: c.text }, expected: { reject: true } }]
        : has(c, 'value') ? [{ key: `negative/${i}`, name: c.name, op: 'canonical-json-value', input: { value: { v: c.value } }, expected: { reject: true } }] : []),
    ],
    notRun: (v) => v.negative.map((c, i) => [i, c]).filter(([, c]) => has(c, 'valueExpr')).map(([i, c]) => ({ key: `negative/${i}`, name: c.name, why: `a JavaScript value (${c.valueExpr}) that JSON cannot carry` })),
  },
  {
    name: 'tap11.delegation', file: `${T11}delegation.json`, text: 'TAP-11 §4',
    build: (v) => {
      const vc = v.constants.verifyingContract
      const sep = new Map(v.domainSeparators.map((d) => [d.chainId, d.domainSeparator]))
      return [
        ...v.workedExample.digests.map((d) => ({ key: `workedExample/${d.chainId}`, op: 'delegation', input: { chainId: d.chainId, verifyingContract: vc, ...v.workedExample.input },
          expected: { ...(sep.has(d.chainId) ? { domainSeparator: sep.get(d.chainId) } : {}), structHash: v.workedExample.structHash, digest: d.digest } })),
        ...['valid', 'invalid'].flatMap((g) => v[g].map((c, i) => ({ key: `${g}/${i}`, name: c.name, op: 'delegation',
          input: { chainId: c.chainId, verifyingContract: vc, container: c.container, signer: c.signer, expires: c.expires, sig: c.sig },
          expected: { digest: c.digest, recoversTo: has(c, 'recoversTo') ? c.recoversTo : null } }))),
        { key: 'vNormalisation', name: v.vNormalisation.name, op: 'recover', input: pick(v.vNormalisation, ['digest', 'sig']), expected: { recoversTo: v.vNormalisation.recoversTo } },
        ...v.expiryBounds.cases.map((c, i) => ({ key: `expiryBounds/${i}`, name: c.outcome, op: 'delegation-expiry', input: { now: v.expiryBounds.now, expires: c.expires }, expected: { valid: c.outcome.startsWith('valid') } })),
      ]
    },
  },
  {
    name: 'tapi20.delegation', file: `${OWN}tapi-20-delegation.json`, text: 'TAPI-20 §3.4',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), name: c.name, op: 'delegation',
      input: { chainId: v.domain.chainId, verifyingContract: v.domain.verifyingContract, container: c.container, signer: c.signer, expires: c.expires, sig: c.sig },
      expected: { digest: c.digest, recoversTo: v.holderAddress } })),
  },
  {
    name: 'tap11.content-signature', file: `${T11}content-signature.json`, text: 'TAP-11 §5',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), name: c.name, op: 'content-signature',
      input: { chainId: v.domain.chainId, verifyingContract: v.domain.verifyingContract, manifest: c.published, signerKey: v.holderKey },
      expected: { canonical: c.canonicalWithoutContentSig, ...pick(c, ['contentHash', 'structHash', 'digest', 'sig', 'recoversTo']) } })),
    notRun: (v) => v.invalid.map((c, i) => ({ key: `invalid/${i}`, name: c.name, why: 'gives a contentHash and a signature without the container the digest needs' })),
  },
  {
    name: 'tapi20.content', file: `${OWN}tapi-20-content.json`, text: 'TAPI-20 §3.10',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), name: c.name, op: 'content-signature',
      input: { chainId: v.domain.chainId, verifyingContract: v.domain.verifyingContract, manifest: c.published, signerKey: v.holderKey },
      expected: pick(c, ['canonical', 'contentHash', 'structHash', 'digest', 'sig', 'recoversTo']) })),
    notRun: () => [{ key: 'moved', name: 'moved', why: 'gives a signature and a sentence, not the manifest it is checked against' }],
  },
  {
    name: 'tap13.envelope', file: `${T13}envelope.json`, text: 'TAP-13 §4, §5',
    build: (v) => {
      const base = v.cases.find((c) => c.name === v.signatureEncoding.baseCase)
      const env = (c) => ({ container: v.container, ...pick(c, ['id', 'method', 'params', 'ok', 'body', 'ts']) })
      return [
        ...v.cases.map((c, i) => ({ key: `cases/${i}`, name: c.name, op: 'envelope', input: { ...env(c), signerKey: v.signerKey },
          expected: { ...pick(c, ['canonicalRequest', 'canonicalBody', 'preimage', 'digest']), personalDigest: c.eip191Digest, sig: c.sig, recoversTo: c.recovers } })),
        ...v.signatureEncoding.cases.map((c, i) => ({ key: `signatureEncoding/${i}`, name: c.name, op: 'recover', input: { digest: base.eip191Digest, sig: c.sig }, expected: { recoversTo: has(c, 'recovers') ? c.recovers : null } })),
        ...v.bindingNegatives.cases.map((c, i) => ({ key: `bindingNegatives/${i}`, name: c.name, op: 'envelope', input: { ...c.verifierValues, sig: c.sig }, expected: { digest: c.digest, recoversTo: c.recovers } })),
      ]
    },
  },
  {
    name: 'tapi21.envelope', file: `${OWN}tapi-21-envelope.json`, text: 'TAPI-21 §3.2',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), name: c.name, op: 'envelope',
      input: { container: v.container, ...pick(c, ['id', 'method', 'params', 'ok', 'body', 'ts']), signerKey: v.signerKey },
      expected: { ...c.intermediate, ...pick(c, ['digest', 'personalDigest', 'sig', 'recoversTo']) } })),
  },
  {
    name: 'tapi22.voucher', file: `${OWN}tapi-22-voucher.json`, text: 'TAPI-22 §3.1',
    build: (v) => v.cases.map((c, i) => ({ key: String(i), name: c.name, op: 'voucher',
      input: { chainId: v.domain.chainId, verifyingContract: v.domain.verifyingContract, ...pick(c, ['consumer', 'provider', 'cumulative', 'expires', 'sig']) },
      expected: { digest: c.digest, recoversTo: v.consumerAddress } })),
  },
  {
    name: 'passport.resolution', file: PASSPORT, text: 'TAPs #83 (draft), resolution',
    build: (v) => v.resolution.map((c) => ({ key: c.id, name: c.description, op: 'passport-resolve', input: { snapshot: c.snapshot }, expected: pick(c.expected, ['state', 'reasons', 'warnings', 'display', 'agentId']) })),
  },
  {
    name: 'passport.passport-key', file: PASSPORT, text: 'TAPs #83 (draft), passportKey',
    build: (v) => v.passportKey.map((c) => ({ key: c.id, op: 'passport-key', input: { bytes: c.bytes }, expected: c.expected })),
  },
  {
    name: 'passport.forbidden-name', file: PASSPORT, text: 'TAPs #83 (draft), forbiddenNames',
    build: (v) => v.forbiddenNames.map((c) => ({ key: c.id, op: 'passport-forbidden-name', input: { name: c.name }, expected: c.expected })),
  },
  {
    name: 'passport.canonical-json', file: PASSPORT, text: 'TAPs #83 (draft), canonicalJson (TAP-11 §6)',
    // Its own operation: the draft's canon-2 gives 1e+21 a canonical form, which TAPI-21's vectors refuse (IMPLEMENTING.md).
    // 单独一种操作：草案的 canon-2 给 1e+21 规范形式，而 TAPI-21 的向量拒绝它（见 IMPLEMENTING.md）。
    build: (v) => v.canonicalJson.map((c) => ({ key: c.id, op: 'passport-canonical-json', input: { value: c.value }, expected: { canonical: c.expected } })),
  },
  {
    name: 'passport.listing', file: PASSPORT, text: 'TAPs #83 (draft), listingSignatures',
    build: (v) => v.listingSignatures.map((c) => ({ key: c.id, op: 'passport-listing',
      input: { ...pick(c, ['chainId', 'agentId', 'registry', 'container', 'issued', 'sig']), ...(has(c, 'structHash') ? { signerKey: c.signerKey } : {}) },
      expected: { digest: c.digest, recoversTo: c.expected.recoversTo, ...(has(c, 'structHash') ? { ...pick(c, ['typeHash', 'domainSeparator', 'structHash']), signature: c.sig } : {}) } })),
  },
  {
    name: 'passport.runtime-call', file: PASSPORT, text: 'TAPs #83 (draft), runtimeCalls',
    build: (v) => v.runtimeCalls.map((c) => ({ key: c.id, op: 'passport-runtime-call', input: pick(c, ['config', 'to', 'data', 'fromCounterpartyText']), expected: pick(c.expected, ['allowed']) })),
  },
  {
    name: 'passport.delegation-proposal', file: PASSPORT, text: 'TAPs #83 (draft), delegationProposals',
    build: (v) => v.delegationProposals.map((c) => ({ key: c.id, op: 'passport-delegation-proposal', input: pick(c, ['now', 'expires', 'isDefault', 'signerGeneratedHere']), expected: pick(c.expected, ['ok']) })),
  },
]

// The operations, as the program under test sees them (IMPLEMENTING.md describes each). / 被测程序看到的操作（见 IMPLEMENTING.md）。
export const OPS = {
  'canonical-json-text': { input: ['text'], output: ['canonical', 'keccak256', 'reject'] },
  'canonical-json-value': { input: ['value'], output: ['canonical', 'keccak256', 'reject'] },
  'passport-canonical-json': { input: ['value'], output: ['canonical'] },
  delegation: { input: ['chainId', 'verifyingContract', 'container', 'signer', 'expires', 'sig?'], output: ['domainSeparator', 'structHash', 'digest', 'recoversTo'] },
  'delegation-expiry': { input: ['now', 'expires'], output: ['valid'] },
  recover: { input: ['digest', 'sig'], output: ['recoversTo'] },
  'content-signature': { input: ['chainId', 'verifyingContract', 'manifest', 'signerKey'], output: ['canonical', 'contentHash', 'structHash', 'digest', 'sig', 'recoversTo'] },
  envelope: { input: ['container', 'id', 'method', 'params', 'ok', 'body', 'ts', 'signerKey?', 'sig?'], output: ['canonicalRequest', 'keccakId', 'keccakRequest', 'canonicalBody', 'keccakBody', 'preimage', 'digest', 'personalDigest', 'sig', 'recoversTo'] },
  voucher: { input: ['chainId', 'verifyingContract', 'consumer', 'provider', 'cumulative', 'expires', 'sig'], output: ['digest', 'recoversTo'] },
  'passport-resolve': { input: ['snapshot'], output: ['state', 'reasons', 'warnings', 'display', 'agentId'] },
  'passport-key': { input: ['bytes'], output: ['ok', 'chainId', 'processor', 'tokenId', 'reason'] },
  'passport-forbidden-name': { input: ['name'], output: ['forbidden'] },
  'passport-listing': { input: ['chainId', 'agentId', 'registry', 'container', 'issued', 'sig', 'signerKey?'], output: ['typeHash', 'domainSeparator', 'structHash', 'digest', 'recoversTo', 'signature'] },
  'passport-runtime-call': { input: ['config', 'to', 'data', 'fromCounterpartyText'], output: ['allowed'] },
  'passport-delegation-proposal': { input: ['now', 'expires', 'isDefault', 'signerGeneratedHere'], output: ['ok'] },
}

/**
 * The cases of the chosen suites (all when `only` is empty; a name or a prefix such as "passport" selects).
 * Returns [{ id, suite, op, input, expected, name? }] and the entries not run. / 选中套件的用例与未运行的条目。
 */
export function casesOf(only = []) {
  const chosen = SUITES.filter((s) => only.length === 0 || only.some((o) => s.name === o || s.name.startsWith(o.endsWith('.') ? o : `${o}.`)))
  const unknown = only.filter((o) => !SUITES.some((s) => s.name === o || s.name.startsWith(o.endsWith('.') ? o : `${o}.`)))
  const cases = [], notRun = []
  for (const s of chosen) {
    const v = load(s.file)
    for (const c of s.build(v)) cases.push({ id: `${s.name}/${c.key}`, suite: s.name, op: c.op, input: c.input, expected: c.expected, ...(c.name ? { name: c.name } : {}) })
    for (const n of s.notRun ? s.notRun(v) : []) notRun.push({ id: `${s.name}/${n.key}`, suite: s.name, name: n.name, why: n.why })
  }
  const ids = new Set()
  for (const c of cases) { if (ids.has(c.id)) throw new Error(`duplicate case id ${c.id}`); ids.add(c.id) }
  return { suites: chosen, cases, notRun, unknown }
}

/** The line sent for a case: never the expected values. / 发给被测程序的一行：绝不含期望值。 */
export const caseLine = (c) => JSON.stringify({ id: c.id, op: c.op, input: c.input })

const HEX = /^0x[0-9a-fA-F]*$/
// Equal as JSON values, except that two 0x-hex strings compare without regard to case (addresses may be EIP-55 or lower case).
// 按 JSON 值比较；两个 0x 十六进制字符串不区分大小写（地址可以是 EIP-55 或小写）。
export function same(a, b) {
  if (typeof a === 'string' && typeof b === 'string') return a === b || (HEX.test(a) && HEX.test(b) && a.toLowerCase() === b.toLowerCase())
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort()
    return same(ka, kb) && ka.every((k) => same(a[k], b[k]))
  }
  return a === b
}

/** The fields of `expected` that `output` does not match (only the fields the vector states are compared). / 只比较向量写出的字段。 */
export function diff(expected, output) {
  if (!output || typeof output !== 'object' || Array.isArray(output)) return [{ field: '(output)', expected, got: output }]
  const out = []
  // A refusal where the vector has an answer is a difference, even when the answer's fields are also given.
  // 向量有答案而输出说拒绝，算差异，即使同时给了答案的字段。
  if (output.reject === true && expected.reject !== true) out.push({ field: 'reject', expected: undefined, got: true })
  for (const k of Object.keys(expected)) {
    if (!has(output, k)) out.push({ field: k, expected: expected[k], got: undefined })
    else if (!same(expected[k], output[k])) out.push({ field: k, expected: expected[k], got: output[k] })
  }
  return out
}
