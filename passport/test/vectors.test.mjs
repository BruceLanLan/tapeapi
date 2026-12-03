// The draft's own vectors (TAPs pull request #83 at head cbf4e03, assets/tap-draft-agent-passport/vectors.json), vendored
// byte for byte under test/fixtures/ and pinned by SHA-256, replayed against the pure layer exactly as the draft's
// test_passport.py replays them against passport.py: 175 cases. TapeAPI's own extra cases are in
// passport-tapeapi-extra.test.mjs, never mixed into this file.
// 草案自己的向量（PR #83 头 cbf4e03），逐字节放在 test/fixtures/ 并按 SHA-256 钉住，按草案 test_passport.py 的方式回放：175 例。
// TapeAPI 自己补的用例在 passport-tapeapi-extra.test.mjs，绝不混入本文件。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as P from '../src/passport-core.js'
import { DISPLAY_FORBIDDEN } from '../src/passport-text.js'
import { summariseFeedbackFromSnapshot, feedbackParams, reviewFileKey, SUMMARY_NOT_COMPUTED } from '../src/passport-feedback.js'
import { recoverAddress, signDigest } from '@tapeapi/sdk/sig'

const RAW = readFileSync(new URL('./fixtures/vectors.json', import.meta.url))
const V = JSON.parse(RAW.toString('utf8'))
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const tally = {}
const seen = (sec, ok) => { tally[sec] ??= { pass: 0, fail: 0 }; tally[sec][ok ? 'pass' : 'fail']++ }

test('fixture: vectors.json is the draft file at the pinned SHA-256, format tap-agent-passport-vectors/1, 175 cases', () => {
  assert.equal(createHash('sha256').update(RAW).digest('hex'), P.DRAFT.vectorsSha256)
  assert.equal(P.DRAFT.vectorsSha256, 'a03e690d7ec7e0d96435d0bd71768829e114b324d792bbc2150c527f2c856066', 'the SHA-256 the draft prints under Test Cases')
  assert.equal(P.DRAFT.head, 'cbf4e03d2990d44bf3c8c6b0f4bc3da6e0a17a3d')
  assert.equal(V.format, 'tap-agent-passport-vectors/1')
  assert.equal(V.counts.total, 175)
  const sum = Object.entries(V.counts).filter(([k]) => k !== 'total').reduce((n, [, v]) => n + v, 0)
  assert.equal(sum, 175)
  for (const [k, n] of Object.entries(V.counts)) if (k !== 'total') assert.equal(V[k].length, n, k)
})

test('resolution: 97 snapshots give the expected state, reason, warnings, display (en) and agentId', async () => {
  for (const c of V.resolution) {
    const snap = c.snapshot; const e = c.expected
    const res = await P.resolve(P.snapshotReads(snap), snap.input, snap.config)
    const why = []
    if (res.state !== e.state) why.push(`state ${res.state} != ${e.state}`)
    if (!eq(res.reasons, e.reasons)) why.push(`reasons ${JSON.stringify(res.reasons)}`)
    if ('warnings' in e && !eq(res.warnings, e.warnings)) why.push(`warnings ${JSON.stringify(res.warnings)}`)
    if ('display' in e && res.display.en !== e.display) why.push(`display ${res.display.en}`)
    if ('agentId' in e && !eq(res.agentId, e.agentId)) why.push(`agentId ${JSON.stringify(res.agentId)}`)
    if (!P.STATES.includes(res.state)) why.push('unknown state')
    for (const r of res.reasons) if (!(r in P.REASONS)) why.push(`unknown reason ${r}`)
    for (const w of res.warnings) if (!P.WARNINGS.includes(w)) why.push(`unknown warning ${w}`)
    for (const t of [res.display.en.toLowerCase(), res.display.zh]) for (const bad of DISPLAY_FORBIDDEN) if (t.includes(bad)) why.push(`display says ${bad}`)
    assert.equal(res.draft.head, P.DRAFT.head); assert.equal(res.experimental, true)
    seen('resolution', why.length === 0)
    assert.deepEqual(why, [], c.id)
  }
  assert.equal(tally.resolution.pass, 97)
})

// §6.1 item 4 (cbf4e03), as test_passport.py checks it: removing every log answer from a snapshot changes no state word
// and no reason; a CONFIRMED result then has no holder epoch, says transfer-history-unavailable and never stale-operator.
// 去掉快照里所有日志回答，不改变任何状态词与原因；CONFIRMED 时没有持有人纪元、报 transfer-history-unavailable、绝不报 stale-operator。
test('no state word or reason depends on a log query: every resolution snapshot without its logs.* answers', async () => {
  for (const c of V.resolution) {
    const snap = structuredClone(c.snapshot)
    for (const k of Object.keys(snap.answers)) if (k.startsWith('logs.')) delete snap.answers[k]
    for (const op of Object.values(snap.operators)) for (const k of Object.keys(op.answers ?? {})) if (k.startsWith('logs.')) delete op.answers[k]
    const res = await P.resolve(P.snapshotReads(snap), snap.input, snap.config)
    assert.deepEqual([res.state, res.reasons], [c.expected.state, c.expected.reasons], c.id)
    if (res.state === 'CONFIRMED') {
      assert.equal(res.holderEpoch, null, c.id)
      assert.ok(res.warnings.includes('transfer-history-unavailable'), c.id)
      assert.ok(!res.warnings.includes('stale-operator'), c.id)
    }
  }
})

test('listingSignatures (3, §5.5): the worked example and two rejections; the type hash and the TAP-11 domain', () => {
  assert.equal(P.LISTING_TYPE, V.constants.listingType)
  assert.equal(P.LISTING_TYPEHASH, V.constants.listingTypehash)
  assert.equal(P.LISTING_TYPEHASH, '0x957f9fc36c0b4ad63b2acb914eb16de50ad4623d8a0ff778528d3cc2a6a42ecb', 'as §5.5 item 2 prints it')
  assert.equal(P.ERC1271_MAGIC, V.constants.eip1271Magic)
  assert.equal(P.hx(P.listingDomainSeparator(56)), '0xa73ee348b5672f12dbc174f66a7d162c69e0d64befdba88475d9d7e3c0fd3ac7', "TAP-11's separator on chain 56")
  for (const c of V.listingSignatures) {
    const dg = P.listingDigest(c.chainId, c.agentId, c.registry, c.container, c.issued)
    let who = null; try { who = recoverAddress(dg, c.sig).toLowerCase() } catch { who = null }
    const why = []
    if (P.hx(dg) !== c.digest) why.push(`digest ${P.hx(dg)}`)
    if (who !== c.expected.recoversTo) why.push(`recovers to ${who}`)
    if ('structHash' in c) {
      if (P.hx(P.listingStructHash(c.agentId, c.registry, c.container, c.issued)) !== c.structHash) why.push('structHash')
      if (c.typeHash !== P.LISTING_TYPEHASH) why.push('typeHash')
      if (P.hx(P.listingDomainSeparator(c.chainId)) !== c.domainSeparator) why.push('domainSeparator')
      // the published test key of TAP-11, never anything else: the SDK's signer reproduces the draft's RFC 6979 signature
      // TAP-11 公开的测试密钥（只用于测试）：SDK 的签名函数逐字节复现草案的 RFC 6979 签名
      if (signDigest(dg, c.signerKey) !== c.sig) why.push('signDigest does not reproduce the signature')
    }
    seen('listingSignatures', why.length === 0); assert.deepEqual(why, [], c.id)
  }
})

test('UNAVAILABLE is only ever a P-6 reason (never BROKEN because of a node)', () => {
  for (const c of V.resolution) if (c.expected.state === 'UNAVAILABLE') for (const r of c.expected.reasons) assert.equal(P.REASONS[r], 'P-6', c.id)
})

test('passportKey (10), forbiddenNames (20), canonicalJson (4), runtimeCalls (12), delegationProposals (6)', () => {
  for (const c of V.passportKey) {
    let got
    try { const d = P.decodeKey(P.unhex(c.bytes)); got = { ok: true, chainId: d.chainId, processor: d.processor, tokenId: Number(d.tokenId) } }
    catch (e) { if (!(e instanceof P.Broken)) throw e; got = { ok: false, reason: e.reason } }
    seen('passportKey', eq(got, c.expected)); assert.deepEqual(got, c.expected, c.id)
  }
  for (const c of V.forbiddenNames) { const got = P.forbiddenName(c.name); seen('forbiddenNames', got === c.expected.forbidden); assert.equal(got, c.expected.forbidden, c.name) }
  for (const c of V.canonicalJson) { const got = P.canonicalJson(c.value); seen('canonicalJson', got === c.expected); assert.equal(got, c.expected) }
  for (const c of V.runtimeCalls) { const got = P.checkRuntimeCall(c.config, c.to, c.data, c.fromCounterpartyText).allowed; seen('runtimeCalls', got === c.expected.allowed); assert.equal(got, c.expected.allowed, c.id) }
  for (const c of V.delegationProposals) { const got = P.checkDelegationProposal(c.now, c.expires, c.isDefault, c.signerGeneratedHere).ok; seen('delegationProposals', got === c.expected.ok); assert.equal(got, c.expected.ok, c.id) }
})

test('feedback (22, §10, conditional on #54) and feedbackParams (1)', async () => {
  for (const c of V.feedback) {
    const snap = c.snapshot; const e = c.expected
    const res = await P.resolve(P.snapshotReads(snap), snap.input, snap.config)
    const rep = await summariseFeedbackFromSnapshot(snap, res)
    const why = []
    if (res.state !== e.state) why.push(`state ${res.state}`)
    if (e.computed === false) { if (rep.computed !== false || rep.why !== e.why) why.push(`computed/why ${rep.computed}/${rep.why}`) }
    else {
      for (const k of ['counted', 'excluded', 'getSummaryClientAddresses', 'outsideClientSet', 'earlierHolders']) if (!eq(rep[k], e[k])) why.push(`${k} ${JSON.stringify(rep[k])}`)
      const named = new Set(snap.summary.clientAddresses.map((x) => x.toLowerCase()))
      for (const a of rep.getSummaryClientAddresses || []) if (!named.has(a)) why.push('getSummary address outside the named set')
      if ('level-1' in e && !eq(rep.summary['level-1'], e['level-1'])) why.push('level-1')
    }
    // F-7 as test_passport.py checks it: no holder epoch, no summary (never an empty one) / 没有持有人纪元就没有汇总
    if (res.state === 'CONFIRMED' && res.holderEpoch === null && (rep.computed !== false || rep.why !== 'epoch-unknown')) why.push('a summary without a holder epoch')
    if (rep.computed === false && !SUMMARY_NOT_COMPUTED.includes(rep.why)) why.push(`unknown why ${rep.why}`)
    seen('feedback', why.length === 0); assert.deepEqual(why, [], c.id)
  }
  for (const c of V.feedbackParams) {
    const p = feedbackParams(c.record, c.agentId, c.reviewerName, c.gatewayDomain, c.level)
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort())
    const ok = eq(sorted(p), sorted(c.expected)) && p.feedbackURI.endsWith('/' + reviewFileKey(c.reviewHash))
    seen('feedbackParams', ok); assert.ok(ok, JSON.stringify(p).slice(0, 300))
  }
})

test('interfaces and constants: every selector and event hash the draft names, the confusable table exactly', () => {
  for (const s of V.interfaces.selectors) assert.equal(P.selector(s.signature), s.selector, s.signature)
  for (const h of V.interfaces.hashes) assert.equal(P.hx(P.keccak256(new TextEncoder().encode(h.text))), h.keccak256, h.text)
  const want = Object.fromEntries(Object.entries(V.constants.confusables).map(([k, v]) => [String.fromCodePoint(parseInt(k.slice(2), 16)), v]))
  assert.deepEqual(Object.fromEntries(Object.entries(P.CONFUSABLES).sort()), Object.fromEntries(Object.entries(want).sort()))
  assert.equal(P.forbiddenName('ᴘoints'), false, 'U+1D18 is outside the table')
  assert.equal(V.constants.registrationKey, P.REGISTRATION_KEY)
  assert.equal(V.constants.registrationType, P.REGISTRATION_TYPE)
  assert.equal(V.constants.passportKeyName, P.PASSPORT_KEY)
})

test('rule coverage: every machine-checkable rule of the draft has a vector (as test_passport.py)', () => {
  const MACHINE_RULES = ['P-1', 'P-2', 'P-3', 'P-4', 'P-5', 'P-6', 'P-7', 'P-8', 'P-9', 'P-10', 'P-11', 'R-1', 'R-2', 'R-3', 'R-4', 'R-5', 'E-1', 'E-2',
    'F-0', 'F-1', 'F-2', 'F-3', 'F-4', 'F-5', 'F-6', 'F-7', 'F-8', 'F-9', 'F-10', 'W-1', 'W-2', 'W-3', 'W-4', 'D-1', 'D-2', 'D-3', 'D-4', 'D-5', 'D-6']
  const covered = new Set()
  for (const sec of ['resolution', 'feedback', 'feedbackParams', 'passportKey', 'forbiddenNames', 'canonicalJson', 'runtimeCalls', 'delegationProposals', 'listingSignatures']) for (const c of V[sec]) for (const r of c.rules) covered.add(r)
  assert.deepEqual(MACHINE_RULES.filter((r) => !covered.has(r)), [])
})

test('the key round-trips (§4); the tally is 175 of 175', () => {
  const b = P.encodePassportKey(56, '0x50a994e71615474b55559ff4f500928fbc339dd9', 4246n)
  assert.equal(b.length, 96)
  assert.deepEqual(P.decodeKey(b), { chainId: 56, processor: '0x50a994e71615474b55559ff4f500928fbc339dd9', tokenId: 4246n })
  const total = Object.values(tally).reduce((n, t) => n + t.pass, 0)
  const failed = Object.values(tally).reduce((n, t) => n + t.fail, 0)
  assert.equal(failed, 0)
  assert.equal(total, 175, JSON.stringify(tally))
})
