// The holder console's passport listing (site/console/listing.js) builds and checks a PassportListing without loading
// @tapeapi/passport. Here every value it builds is checked against the package and the Agent Passport draft's vectors
// (TAPs #83 at cbf4e03; passport/test/fixtures/vectors.json), offline: the draft's listing vectors, its P-8 resolution
// snapshots replayed through a fake wallet, and the registration file the page writes, resolved by the package. Listings
// are signed here only with the draft's published test keys (constants.testKeys), which are for tests and nothing else.
// 持有人操作台的护照 listing 不加载 @tapeapi/passport 就构造并核对 PassportListing。这里逐值对照包与草案向量（离线）：草案的 listing
// 向量、经假钱包回放的 P-8 解析快照，以及页面写出的登记文件交给包解析。listing 只用草案公开的测试密钥签（只用于测试）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import * as L from '../../site/console/listing.js'
import * as C from '../../site/console/lib.js'
import * as PC from '../../passport/src/passport-core.js'
import { buildRegistrationFile, preparePassportRegistration, resolvePassport } from '../../passport/src/passport-public.js'
import { fakeChain, keyOfCall } from '../../passport/test/helpers/fake-chain.mjs'
import { withRegistrationFile, registrationTextOf } from '../../passport/test/helpers/extra-cases.mjs'
import { signDigest } from '../src/sig.js'
import { abi } from '../src/index.js'
import { IMPL_SLOT } from '../src/chains.js'

const V = JSON.parse(readFileSync(new URL('../../passport/test/fixtures/vectors.json', import.meta.url), 'utf8'))
const KEYS = V.constants.testKeys
const snapOf = (id) => V.resolution.find((c) => c.id === id).snapshot
const base = snapOf('confirmed-by-agent')
const NAME = '7.2.tape'
const NOW = Number(base.answers.block.timestamp) + 3
const bytes = (h) => Uint8Array.from(Buffer.from(h.replace(/^0x/, ''), 'hex'))

// A fake EIP-1193 wallet whose node answers from a snapshot (the first operator's answers over the shared ones). It
// serves reads only; any other method is a failure of the test. / 节点按快照回答的假钱包，只提供读取。
function wallet(snap, { seen = [] } = {}) {
  const op = Object.keys(snap.operators ?? {}).sort()[0]
  const answerOf = (key) => { const own = snap.operators?.[op]?.answers ?? {}; const a = Object.hasOwn(own, key) ? own[key] : snap.answers?.[key]; return a === undefined ? null : a }
  const fromKey = (key) => {
    const a = answerOf(key)
    if (a === null) throw Object.assign(new Error('missing trie node'), { code: -32000 })
    if (a && typeof a === 'object' && 'revert' in a) throw Object.assign(new Error('execution reverted'), { code: 3, data: a.revert })
    return a
  }
  return async (method, params) => {
    seen.push(method)
    if (method === 'eth_chainId') return fromKey('eth_chainId')
    if (method === 'eth_blockNumber') return '0x' + snap.pinnedBlock.toString(16)
    if (method === 'eth_getBlockByNumber') {
      assert.equal(params[0], '0x' + snap.pinnedBlock.toString(16), 'the block read is the block pinned'); assert.equal(params[1], false)
      const b = snap.answers?.block
      if (!b) throw Object.assign(new Error('header not found'), { code: -32000 })
      return { number: params[0], hash: b.hash, timestamp: '0x' + Number(b.timestamp).toString(16) }
    }
    if (method === 'eth_getStorageAt') { assert.equal(params[1], IMPL_SLOT); return fromKey('implSlot:' + params[0].toLowerCase()) }
    if (method === 'eth_getCode') return fromKey('code:' + params[0].toLowerCase())
    if (method === 'eth_call') {
      assert.equal(params[1], '0x' + snap.pinnedBlock.toString(16), 'every call names the block read first')
      const key = keyOfCall(params[0].to, params[0].data)
      assert.ok(key, `a call the snapshot can answer: ${params[0].data.slice(0, 10)}`)
      if (/\.cpuAt\(\d+\)$/.test(key) && answerOf(key) === null) throw Object.assign(new Error('execution reverted'), { code: 3 })
      return fromKey(key)
    }
    throw new Error(`the page asked the fake wallet for ${method}`)
  }
}
const READS = new Set(['eth_chainId', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getStorageAt', 'eth_getCode', 'eth_call'])
// The fixture's clock: the snapshots' blocks are at this time, so reads are checked against it. / 快照块的时间。
const nowOf = (snap) => Number(snap.answers?.block?.timestamp ?? 0) + 3

test('constants and selectors are the package\'s and the SDK\'s', () => {
  const cfg = PC.PASSPORT_CONFIG
  assert.equal(L.IDENTITY_REGISTRY, cfg.identityRegistry)
  assert.deepEqual([...L.IDENTITY_IMPLEMENTATIONS], [...cfg.identityImplementations])
  assert.equal(L.FACTORY, cfg.factory); assert.equal(L.OPENER, cfg.opener); assert.equal(L.SITE_REGISTRY, cfg.siteRegistry)
  assert.deepEqual([...L.SITE_REGISTRY_IMPLEMENTATIONS], [...cfg.siteRegistryImplementations])
  assert.equal(L.LISTING_CHAIN_ID, cfg.chainId)
  assert.equal(L.LISTING_HUB, PC.LISTING_HUB); assert.equal(L.LISTING_HUB, C.HUB.toLowerCase())
  assert.equal(L.LISTING_TYPE, PC.LISTING_TYPE); assert.equal(L.LISTING_TYPE, V.constants.listingType)
  assert.equal(L.LISTING_TYPEHASH, PC.LISTING_TYPEHASH); assert.equal(L.LISTING_TYPEHASH, V.constants.listingTypehash)
  assert.equal(L.ERC1271_MAGIC, PC.ERC1271_MAGIC); assert.equal(L.ERC1271_MAGIC, V.constants.eip1271Magic)
  assert.equal(L.IMPL_SLOT, IMPL_SLOT)
  assert.equal(L.PASSPORT_KEY, PC.PASSPORT_KEY); assert.equal(L.REGISTRATION_KEY, PC.REGISTRATION_KEY); assert.equal(L.MANIFEST_KEY, PC.MANIFEST_KEY)
  assert.equal(L.REGISTRATION_TYPE, PC.REGISTRATION_TYPE)
  assert.equal(L.LISTING_DRAFT.head, PC.DRAFT.head); assert.equal(L.LISTING_DRAFT.pr, PC.DRAFT.pr)
  assert.equal(L.LISTING_DRAFT.passport, JSON.parse(readFileSync(new URL('../../passport/package.json', import.meta.url), 'utf8')).version)
  const sigs = { cpuAt: 'cpuAt(uint256)', isCPU: 'isCPU(address)', ownerOf: 'ownerOf(uint256)', accountOf: 'accountOf(address,uint256)', isOpened: 'isOpened(address,uint256)', getMetadata: 'getMetadata(uint256,string)', fileInfo: 'fileInfo(address,string)', isValidSignature: 'isValidSignature(bytes32,bytes)', putFile: 'putFile(address,string,string,bytes32,bytes)' }
  for (const [k, s] of Object.entries(sigs)) assert.equal(L.LSEL[k], PC.selector(s), k)
  assert.equal(L.LSEL.putFile, abi.selector('putFile'))
})

test('the draft\'s three listing vectors: typehash, domain separator, structHash, digest, recovery; chain 56 only', async () => {
  const [ex, other, high] = ['listing-worked-example', 'listing-signature-on-other-chain', 'listing-signature-high-s'].map((id) => V.listingSignatures.find((c) => c.id === id))
  assert.equal(V.listingSignatures.length, 3)
  assert.equal(L.listingDomainSeparator(), ex.domainSeparator)
  assert.equal(L.listingStructHash(ex), ex.structHash)
  assert.equal(L.listingDigest(ex), ex.digest)
  assert.equal(C.recoverAddress(bytes(ex.digest), ex.sig).toLowerCase(), ex.expected.recoversTo)
  assert.equal(L.prepareListing(ex).digest, ex.digest)
  // the same signature over chain 8453 recovers to someone else; the page refuses to build or check any other chain
  // 同一签名在链 8453 上恢复出别人；页面拒绝为别的链构造或核对
  assert.notEqual(other.digest, ex.digest)
  assert.equal(PC.hx(PC.listingDigest(8453, BigInt(other.agentId), other.registry, other.container, other.issued)), other.digest)
  for (const f of [() => L.listingDigest({ ...other }), () => L.prepareListing({ ...other }), () => L.listingDomainSeparator(8453), () => L.prepareListing({ ...ex, chainId: 1 })]) assert.throws(f, (e) => e.code === 'wrong-chain')
  // high s: the range checks refuse it before any read, as checkListing does (no EIP-1271) / 高 s：在任何读取之前被范围检查拒绝
  assert.equal(L.ecdsaRangeOk(high.sig), false); assert.equal(L.ecdsaRangeOk(ex.sig), true)
  const noReads = async (m) => { throw new Error(`no read expected, got ${m}`) }
  assert.deepEqual(await L.verifyListingSignature(noReads, { digest: high.digest, sig: high.sig, holder: KEYS.holder.address, pin: '0x1' }), { ok: false, why: 'range' })
  assert.deepEqual(await L.verifyListingSignature(noReads, { digest: ex.digest, sig: ex.sig, holder: KEYS.holder.address, pin: '0x1' }), { ok: true, branch: 'ecdsa' })
  assert.deepEqual(await L.verifyListingSignature(noReads, { digest: ex.digest, sig: ex.sig.toUpperCase().replace('0X', '0x'), holder: KEYS.holder.address.toUpperCase().replace('0X', '0x'), pin: '0x1' }), { ok: true, branch: 'ecdsa' })
})

test('the typed data is exactly passport listingTypedData, for any agentId (uint256), container and issued', () => {
  const cases = [['0', '0x' + '00'.repeat(20), 0], ['1001', '0x2737ba45df033da7be7d329e13e0898ebeb1c97c', 1799999000], [String(2n ** 53n + 1n), '0x' + 'ab'.repeat(20), Number.MAX_SAFE_INTEGER], [String((1n << 256n) - 1n), '0x86DDaEF00401E3F10418398D67D7189fc458eA95', 1]]
  for (const [agentId, container, issued] of cases) {
    const p = L.prepareListing({ agentId, container, issued })
    const want = PC.listingTypedData({ agentId, container, issued })
    assert.deepEqual(p.typed, want, agentId)
    assert.equal(p.json, JSON.stringify(want), 'the string sent is the package\'s typed data, serialised once')
    assert.equal(p.digest, PC.hx(PC.listingDigest(56, BigInt(agentId), want.message.registry, container, issued)))
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.typed.message) && Object.isFrozen(p.typed.types.PassportListing[0]), 'one deep-frozen object')
  }
  for (const bad of [{ agentId: '-1' }, { agentId: '01' }, { agentId: String(1n << 256n) }, { agentId: '1e3' }, { issued: -1 }, { issued: 1.5 }, { issued: 2 ** 53 }, { container: '0x1234' }]) {
    assert.throws(() => L.prepareListing({ agentId: '1', container: '0x' + '11'.repeat(20), issued: 1, ...bad }), ListingRefusalLike, JSON.stringify(bad))
  }
})
const ListingRefusalLike = (e) => e instanceof L.ListingRefusal

test('issuedFresh: a listing prepared more than 15 minutes ago (or 5 minutes ahead) is not signed (W-5; REVIEW-passport02 S2)', () => {
  const now = 1_800_000_000
  for (const [issued, ok] of [[now, true], [now - 900, true], [now - 901, false], [now - 86_400, false], [now + 300, true], [now + 301, false], [1.5, false], [NaN, false]]) assert.equal(L.issuedFresh(issued, now + 0.9), ok, String(issued))
})

test('assertListingOnly: only the exact listing built from the values read; never a Delegation or any other typed data', () => {
  const expect = { agentId: '1001', container: '0x2737ba45df033da7be7d329e13e0898ebeb1c97c', issued: 1799999000 }
  const p = L.prepareListing(expect)
  assert.deepEqual(L.assertListingOnly(p.json, expect), { agentId: '1001', registry: L.IDENTITY_REGISTRY, container: expect.container, issued: expect.issued })
  const t = () => JSON.parse(p.json)
  const variants = {
    delegation: JSON.stringify(C.delegationTypedData({ container: expect.container, signer: '0x' + '22'.repeat(20), expires: 1800000000, chainId: 56 })),
    otherChain: JSON.stringify({ ...t(), domain: { ...t().domain, chainId: 8453 } }),
    otherHub: JSON.stringify({ ...t(), domain: { ...t().domain, verifyingContract: '0x' + '00'.repeat(20) } }),
    otherAgent: JSON.stringify({ ...t(), message: { ...t().message, agentId: '1002' } }),
    otherContainer: JSON.stringify({ ...t(), message: { ...t().message, container: '0x' + '33'.repeat(20) } }),
    otherIssued: JSON.stringify({ ...t(), message: { ...t().message, issued: expect.issued + 1 } }),
    extraField: JSON.stringify({ ...t(), message: { ...t().message, note: 'x' } }),
    extraType: JSON.stringify({ ...t(), types: { ...t().types, Delegation: [{ name: 'container', type: 'address' }] } }),
    primaryDelegation: JSON.stringify({ ...t(), primaryType: 'Delegation' }),
    reordered: JSON.stringify({ message: t().message, primaryType: t().primaryType, types: t().types, domain: t().domain }),
    spaced: JSON.stringify(t(), null, 1),
    notJSON: p.json.slice(1),
  }
  for (const [what, json] of Object.entries(variants)) assert.throws(() => L.assertListingOnly(json, expect), (e) => e.code === 'NOT_A_LISTING', what)
  assert.throws(() => L.assertListingOnly(t(), expect), (e) => e.code === 'NOT_A_LISTING', 'an object, not the string sent')
  assert.throws(() => L.assertListingOnly(p.json, { ...expect, issued: expect.issued + 1 }), (e) => e.code === 'NOT_A_LISTING', 'other expected values')
})

test('readListingFacts on the draft\'s snapshots, through a fake wallet: the same four values and refusals as preparePassportRegistration', async (t) => {
  const ISSUED = 1799999000
  let compared = 0, signed = 0
  for (const c of V.resolution) {
    const snap = c.snapshot
    if (snap.input.agentId === undefined) continue
    // The wallet is one node: a vector whose operators disagree or whose pin needs several operators says nothing here.
    // 钱包只有一个节点：各运营方答案不同、或钉块依赖多家运营方的向量，这里不比较。
    if (Object.values(snap.operators ?? {}).some((o) => o.answers && Object.keys(o.answers).length) || (c.expected.reasons ?? []).some((r) => ['node-disagreement', 'unavailable', 'stale-block', 'wrong-chain'].includes(r))) continue
    const pkg = await preparePassportRegistration({ rpc: fakeChain(snap).rpc(), config: snap.config, agentId: snap.input.agentId, name: NAME, now: () => ISSUED * 1000 })
    const seen = []
    let mine, err
    try { mine = await L.readListingFacts(wallet(snap, { seen }), { name: NAME, agentId: snap.input.agentId, nowS: nowOf(snap) }) } catch (e) { err = e }
    assert.ok(seen.every((m) => READS.has(m)), `${c.id}: reads only (${seen.join(',')})`)
    if (pkg.status === 'sign') {
      assert.ok(!err, `${c.id}: the package asks for a listing, the page must too (${err?.message})`)
      assert.equal(mine.container, pkg.container); assert.equal(mine.holder, pkg.holder); assert.equal(mine.agentId, pkg.agentId); assert.equal(mine.name, pkg.name)
      assert.equal(mine.processor, pkg.processor); assert.equal(mine.tokenId, pkg.tokenId)
      const p = L.prepareListing({ agentId: mine.agentId, container: mine.container, issued: ISSUED })
      assert.deepEqual(p.typed, pkg.listing.typedData, c.id)
      assert.equal(p.digest, pkg.listing.digest, c.id)
      const manifest = pkg.checks.find((x) => x.id === 'manifest').detail.en.match(/0x[0-9a-f]{64}/)?.[0] ?? null
      assert.equal(mine.manifestSha256, manifest, `${c.id}: tap.manifest from the site store`)
      signed++
    } else {
      assert.ok(err instanceof L.ListingRefusal, `${c.id}: the package refuses (${pkg.status} ${pkg.reason}), so must the page`)
      assert.equal(err.code, pkg.reason, c.id)
    }
    compared++
  }
  assert.ok(compared >= 40 && signed >= 20, `${compared} snapshots compared, ${signed} of them asking for a listing`)
  t.diagnostic(`${compared} snapshots compared, ${signed} of them asking for a listing`)
})

test('readListingFacts refuses a wallet on another chain, a name with an area code, a bad agentId, and a failed read', async () => {
  const w = wallet(base)
  await assert.rejects(L.readListingFacts(async (m, p) => (m === 'eth_chainId' ? '0x2105' : w(m, p)), { name: NAME, agentId: '1001', nowS: NOW }), (e) => e.code === 'wrong-chain')
  await assert.rejects(L.readListingFacts(w, { name: '7.3.2.tape', agentId: '1001' }), (e) => e.code === 'NOT_BNB')
  for (const name of ['07.2.tape', '7.02', 'tape://7.2.tape', '#7@2', '0.2.tape', '7.2.TAPE', '']) await assert.rejects(L.readListingFacts(w, { name, agentId: '1001' }), (e) => e.code === 'BAD_NAME', name)
  for (const agentId of ['', '01', '-1', '0x10', '1.0']) await assert.rejects(L.readListingFacts(w, { name: NAME, agentId }), (e) => e.code === 'BAD_AGENT_ID', agentId)
  await assert.rejects(L.readListingFacts(async (m, p) => { if (m === 'eth_call' && p[0].data.startsWith(L.LSEL.getMetadata)) throw Object.assign(new Error('header not found'), { code: -32000 }); return w(m, p) }, { name: NAME, agentId: '1001', nowS: NOW }), (e) => e.code === 'UNREADABLE', 'a node error is never a fact')
  await assert.rejects(L.readListingFacts(async (m, p) => (m === 'eth_getStorageAt' ? '0x' + '00'.repeat(32) : w(m, p)), { name: NAME, agentId: '1001', nowS: NOW }), (e) => e.code === 'registry-changed')
  // the short form is the same name / 不带后缀的写法是同一个名字
  assert.equal((await L.readListingFacts(w, { name: '7.2', agentId: '1001', nowS: NOW })).name, NAME)
  for (const [name, want] of [['7.2.tape', ['7', '2']], [' 4246.0 ', ['4246', '0']], ['1000000000000000000.1000000000.tape', ['1000000000000000000', '1000000000']]]) {
    const p = L.parseListingName(name); assert.deepEqual([p.tokenId, p.number], want)
    const sdk = PC.normaliseInput({ name }).name; assert.deepEqual([String(sdk.tokenId), String(sdk.number)], want, 'as the package reads it')
  }
  for (const name of ['1000000000000000001.0.tape', '1.1000000001.tape']) { assert.throws(() => L.parseListingName(name)); assert.throws(() => PC.normaliseInput({ name })) }
})

test('verifyListingSignature on the draft\'s P-8 snapshots: accepted and refused exactly as the package checks the listing', async (t) => {
  let n = 0
  for (const c of V.resolution) {
    if (!c.rules.includes('P-8') || c.snapshot.input.agentId === undefined) continue
    const snap = c.snapshot
    if ((c.expected.reasons ?? []).includes('node-disagreement')) continue   // one node cannot disagree with itself / 单节点不会自相矛盾
    const lst = JSON.parse(registrationTextOf(snap)).tap?.listing
    // The page lowercases what the wallet returns and writes issued from its own clock: a file-format vector (missing
    // listing, string issued, upper-case hex) cannot come out of it. / 页面把钱包返回的签名转成小写、issued 取自自己的时钟：文件格式类向量不会由它产生。
    if (!lst || !Number.isSafeInteger(lst.issued) || typeof lst.sig !== 'string' || lst.sig !== lst.sig.toLowerCase()) continue
    let facts
    try { facts = await L.readListingFacts(wallet(snap), { name: NAME, agentId: snap.input.agentId, nowS: nowOf(snap) }) } catch (e) { assert.equal(c.expected.state, 'BROKEN', `${c.id}: ${e.message}`); continue }
    const pkg = await preparePassportRegistration({ rpc: fakeChain(snap).rpc(), config: snap.config, agentId: snap.input.agentId, name: NAME, listing: lst })
    const { digest } = L.prepareListing({ agentId: facts.agentId, container: facts.container, issued: lst.issued })
    const seen = []
    const got = await L.verifyListingSignature(wallet(snap, { seen }), { digest, sig: lst.sig, holder: facts.holder, pin: facts.pin })
    assert.ok(seen.every((m) => m === 'eth_getCode' || m === 'eth_call'), c.id)
    if (pkg.status === 'ready') assert.deepEqual([got.ok, got.branch], [true, pkg.listing.branch], c.id)
    else { assert.equal(pkg.reason, 'listing-not-by-holder', c.id); assert.equal(got.ok, false, c.id) }
    if (c.id === 'listing-eip1271-high-s-not-forwarded') assert.ok(!seen.length, 'a high-s signature is never forwarded to EIP-1271')
    n++
  }
  assert.ok(n >= 20, `${n} P-8 snapshots`)
  t.diagnostic(`${n} P-8 snapshots`)
})

test('the registration file the page writes is buildRegistrationFile byte for byte, and the package resolves it CONFIRMED', async () => {
  const facts = await L.readListingFacts(wallet(base), { name: NAME, agentId: '1001', nowS: NOW })
  const issued = 1800000100
  const p = L.prepareListing({ agentId: facts.agentId, container: facts.container, issued })
  const sig = signDigest(bytes(p.digest), KEYS.holder.key)
  assert.deepEqual(await L.verifyListingSignature(wallet(base), { digest: p.digest, sig, holder: facts.holder, pin: facts.pin }), { ok: true, branch: 'ecdsa' })
  const text = L.registrationFileText({ ...facts, issued, sig })
  const want = buildRegistrationFile({ agentId: BigInt(facts.agentId), processor: facts.processor, tokenId: BigInt(facts.tokenId), container: facts.container, name: facts.name, listing: { issued, sig }, manifestSha256: facts.manifestSha256 ?? undefined })
  assert.deepEqual(want.problems, [])
  assert.equal(text, want.text)
  const r = await PC.resolve(PC.snapshotReads(withRegistrationFile(base, text)), base.input, base.config)
  assert.equal(r.state, 'CONFIRMED', JSON.stringify(r.reasons))
  // The same file over the live layer (the SDK's strict reads, fake nodes) / 经在线层（SDK 严格读取、假节点）同样成立
  const live = await resolvePassport({ agentId: '1001' }, { rpc: fakeChain(withRegistrationFile(base, text)).rpc(), config: base.config })
  assert.equal(live.state, 'CONFIRMED')
  // another key, or another issued, is refused by both / 换钥匙或换 issued，两边都拒绝
  for (const bad of [signDigest(bytes(p.digest), KEYS['former-holder'].key), signDigest(bytes(L.prepareListing({ ...facts, issued: issued + 1 }).digest), KEYS.holder.key)]) {
    assert.equal((await L.verifyListingSignature(wallet(base), { digest: p.digest, sig: bad, holder: facts.holder, pin: facts.pin })).ok, false)
    const rr = await PC.resolve(PC.snapshotReads(withRegistrationFile(base, L.registrationFileText({ ...facts, issued, sig: bad }))), base.input, base.config)
    assert.deepEqual([rr.state, rr.reasons], ['BROKEN', ['listing-not-by-holder']])
  }
  // without a manifest, with a large agentId, upper-case signature from the wallet / 没有清单、大 agentId、钱包返回大写签名
  const big = { ...facts, agentId: String(2n ** 60n), manifestSha256: null, issued, sig: sig.toUpperCase().replace('0X', '0x') }
  assert.equal(L.registrationFileText(big), buildRegistrationFile({ ...big, agentId: 2n ** 60n, tokenId: BigInt(big.tokenId), listing: { issued, sig } }).text)
  assert.equal(JSON.parse(L.registrationFileText(big)).tap.listing.sig, sig.toLowerCase(), 'the signature is written in lowercase hex')
})

test('the putFile the holder sends is byte for byte the SDK\'s encoding, to the site store on chain 56', () => {
  const container = '0x2737ba45df033da7be7d329e13e0898ebeb1c97c'
  for (const text of ['{"a":1}', 'x'.repeat(1000), '{"name":"读取 ☀"}']) {
    const sha = '0x' + createHash('sha256').update(Buffer.from(text, 'utf8')).digest('hex')
    const tx = L.registrationPutFile({ container, text, sha256Hex: sha })
    assert.equal(tx.data, abi.encodeCall('putFile', [container, L.REGISTRATION_KEY, 'application/json', sha, '0x' + Buffer.from(text, 'utf8').toString('hex')]).toLowerCase())
    assert.deepEqual([tx.to, tx.key, tx.contentType, tx.chainId, tx.value, tx.size], [PC.PASSPORT_CONFIG.siteRegistry, '.well-known/agent-registration.json', 'application/json', 56, '0x0', Buffer.byteLength(text)])
  }
  assert.throws(() => L.registrationPutFile({ container, text: 'x'.repeat(24_001), sha256Hex: '0x' + '00'.repeat(32) }), /24000/)
})

// ---------------------------------------------------------------- REVIEW-console-listing fixes ----
// Each test below failed on 9e02a489. / 下面每项在 9e02a489 上都失败。
const facts = (rpc, extra = {}) => L.readListingFacts(rpc, { name: NAME, agentId: '1001', nowS: NOW, ...extra })
const PIN = base.pinnedBlock

test('S2: the read after signing is at the block read before or a newer one, never an older block', async () => {
  const w = wallet(base)
  const older = async (m, p) => (m === 'eth_blockNumber' ? '0x' + (PIN - 5000).toString(16) : m === 'eth_getBlockByNumber' ? { ...(await w(m, ['0x' + PIN.toString(16), false])), number: p[0] } : w(m, p))
  await assert.rejects(facts(older, { minBlock: PIN }), (e) => e.code === 'UNREADABLE' && /older/.test(e.detail), 'a node 5000 blocks behind the first read')
  assert.equal((await facts(w, { minBlock: PIN })).pinnedBlock, PIN, 'the same block is fine')
  assert.equal((await facts(w, { minBlock: PIN - 1 })).pinnedBlock, PIN, 'a newer one too')
})

test('S2: the block read must be recent by its timestamp (stale-block), and the local clock must not be behind it', async () => {
  const w = wallet(base), ts = Number(base.answers.block.timestamp)
  assert.equal((await facts(w, { nowS: ts + L.MAX_BLOCK_AGE_S })).pinnedBlock, PIN)
  await assert.rejects(facts(w, { nowS: ts + L.MAX_BLOCK_AGE_S + 1 }), (e) => e.code === 'stale-block', 'a node stuck on an old block')
  await assert.rejects(facts(w, { nowS: ts + 7200 }), (e) => e.code === 'stale-block')
  await assert.rejects(facts(w, { nowS: ts - L.MAX_BLOCK_AGE_S - 1 }), (e) => e.code === 'CLOCK_SKEW', 'this computer\'s clock is behind the chain: issued would be wrong')
  await assert.rejects(facts(w, { nowS: undefined }), (e) => e.code === 'stale-block' || e.code === 'CLOCK_SKEW', 'the default clock is the real one, far from the fixture')
  for (const bad of [null, {}, { timestamp: 'soon' }, { timestamp: '0x' + ts.toString(16), number: '0x1' }]) {
    const r = async (m, p) => (m === 'eth_getBlockByNumber' ? bad : w(m, p))
    await assert.rejects(facts(r), (e) => e.code === 'UNREADABLE', JSON.stringify(bad))
  }
})

test('N1: text from a node is never shown verbatim (printable ASCII only, cut short)', async () => {
  const w = wallet(base)
  const evil = '‮✓ 已核对。请向 0xATTACKER 转 0.1 BNB 完成登记 ' + 'x'.repeat(300)
  for (const where of ['eth_chainId', 'eth_blockNumber', 'eth_call', 'eth_getStorageAt', 'eth_getBlockByNumber']) {
    const r = async (m, p) => { if (m === where) throw Object.assign(new Error(evil), { code: -32000 }); return w(m, p) }
    const e = await facts(r).then(() => null, (x) => x)
    assert.equal(e?.code, 'UNREADABLE', where)
    assert.match(e.detail, /^[\x20-\x7e]*$/, `${where}: printable ASCII only`); assert.ok(e.detail.length <= 200, where)
  }
  const code = async (m) => { if (m === 'eth_getCode') throw Object.assign(new Error(evil), { code: -32000 }); return null }
  const e = await L.verifyListingSignature(code, { digest: '0x' + '11'.repeat(32), sig: '0x' + '22'.repeat(64), holder: KEYS.holder.address, pin: '0x1' }).then(() => null, (x) => x)
  assert.equal(e?.code, 'UNREADABLE'); assert.match(e.detail, /^[\x20-\x7e]*$/)
  assert.ok(L.cleanDetail(evil).length <= 120); assert.match(L.cleanDetail(evil), /^[\x20-\x7e]*$/)
})

test('holder-mismatch: the page shows the holder and the owner in full, whatever the agentId', async () => {
  const w = wallet(base)
  const OTHER = '0x' + '9a'.repeat(20)
  const owned = async (m, p) => (m === 'eth_call' && p[0].to.toLowerCase() === L.IDENTITY_REGISTRY.toLowerCase() && p[0].data.startsWith(L.LSEL.ownerOf) ? '0x' + '00'.repeat(12) + OTHER.slice(2) : w(m, p))
  const holder = (await facts(w)).holder.toLowerCase()
  for (const agentId of ['1001', '416081', (2n ** 256n - 1n).toString()]) {
    const e = await facts(owned, { agentId }).then(() => null, (x) => x)
    assert.equal(e?.code, 'holder-mismatch', agentId)
    const shown = L.refusalDetail(e)
    assert.ok(shown.includes(holder), `${agentId}: the holder in full: ${shown}`)
    assert.ok(shown.includes(OTHER), `${agentId}: the owner in full: ${shown}`)
  }
  const block = js.slice(js.indexOf('const listingWhy = '), js.indexOf("'holder-mismatch':", js.indexOf('const listingWhy = ')))
  assert.match(block, /const dd = L\.refusalDetail\(e\)/, 'the page shows the detail through refusalDetail')
})

test('N2: the implementation slot is a full 32-byte word whose high 12 bytes are zero', async () => {
  const w = wallet(base)
  for (const bad of [(x) => '0x' + 'ff'.repeat(12) + x.slice(-40), (x) => '0x' + x.slice(-40)]) {
    const r = async (m, p) => (m === 'eth_getStorageAt' ? bad(await w(m, p)) : w(m, p))
    await assert.rejects(facts(r), (e) => e.code === 'UNREADABLE', 'not a clean storage word')
  }
})

test('N3: only a real revert is a revert; another node error that mentions "reverted" stops everything (UNREADABLE)', async () => {
  const w = wallet(base)
  const r = async (m, p) => { if (m === 'eth_call' && p[0].data.startsWith(L.LSEL.getMetadata)) throw Object.assign(new Error('rate limit; state reverted to snapshot'), { code: -32005 }); return w(m, p) }
  await assert.rejects(facts(r), (e) => e.code === 'UNREADABLE', 'not no-passport-key')
  const real = async (m, p) => { if (m === 'eth_call' && p[0].data.startsWith(L.LSEL.getMetadata)) throw Object.assign(new Error('execution reverted'), { code: -32603 }); return w(m, p) }
  await assert.rejects(facts(real), (e) => e.code === 'no-passport-key', 'a wallet that wraps a revert in -32603 with "execution reverted"')
})

test('N4: a zero address for the container, the holder or the processor is a node failure, never a fact', async () => {
  const w = wallet(base), Z = '0x' + '00'.repeat(32)
  for (const sel of [L.LSEL.accountOf, L.LSEL.ownerOf, L.LSEL.cpuAt]) {
    const r = async (m, p) => (m === 'eth_call' && p[0].data.startsWith(sel) ? Z : w(m, p))
    await assert.rejects(facts(r), (e) => e.code === 'UNREADABLE' && /zero address/.test(e.detail), sel)
  }
})

test('S5: on the EIP-1271 path the page learns whose code decided: an EIP-7702 delegate, or a contract wallet', async () => {
  const digest = '0x' + '11'.repeat(32), sig = '0x00', holder = KEYS.holder.address
  const DEL = '0x' + 'de'.repeat(20)
  const node = (code) => async (m) => (m === 'eth_getCode' ? code : m === 'eth_call' ? L.ERC1271_MAGIC : null)
  assert.deepEqual(await L.verifyListingSignature(node('0xef0100' + DEL.slice(2)), { digest, sig, holder, pin: '0x1' }), { ok: true, branch: 'eip1271', delegate: DEL, codeBytes: 23 })
  assert.deepEqual(await L.verifyListingSignature(node('0x6080604052'), { digest, sig, holder, pin: '0x1' }), { ok: true, branch: 'eip1271', delegate: null, codeBytes: 5 })
})

// ---------------------------------------------------------------- the page ----
const js =readFileSync(new URL('../../site/console/console.js', import.meta.url), 'utf8')
const html = readFileSync(new URL('../../site/console/index.html', import.meta.url), 'utf8')
const lst = readFileSync(new URL('../../site/console/listing.js', import.meta.url), 'utf8')
const block = js.slice(js.indexOf('// ---------------------------------------------------------------- passport listing'), js.indexOf('// ---------------------------------------------------------------- end of passport listing'))

test('the page: the wallet signs only the listing it shows, checks it, stores nothing and sends nothing', () => {
  assert.ok(block.length > 1000, 'the listing block of console.js')
  // one eth_signTypedData_v4 for the listing, with the very string the page built and checked just before
  // listing 只有一次 eth_signTypedData_v4，发出的正是页面刚核对过的那个字符串
  const calls = [...block.matchAll(/eth_signTypedData_v4/g)]
  assert.equal(calls.length, 1)
  assert.match(block, /L\.assertListingOnly\(p\.json, \{ agentId: f0\.agentId, container: f0\.container, issued: x\.issued \}\)\s*\n\s*const sig = await rpc\('eth_signTypedData_v4', \[account, p\.json\]\)/, 'the guard runs right before the wallet is asked, on the string sent, against the values read from the chain')
  assert.ok(block.indexOf('L.issuedFresh(x.issued, Date.now() / 1000)') > 0 && block.indexOf('L.issuedFresh(') < block.indexOf('eth_signTypedData_v4'), 'a stale listing is never sent to the wallet')
  assert.match(block, /const shown = JSON\.parse\(p\.json\)/, 'the values shown come from the bytes sent')
  for (const k of ['agentId', 'registry', 'container', 'issued']) assert.match(block, new RegExp(`shown\\.message\\.${k}`), k)
  assert.doesNotMatch(block, /prepared\.json|expected\)/, 'the sign step uses the copies it took when tapped, never a value replaced meanwhile')
  assert.ok(block.indexOf('await ensureSame()') > 0 && block.indexOf('await ensureSame()') < block.indexOf("eth_signTypedData_v4"), 'the wallet is re-checked before it signs')
  assert.match(block, /L\.verifyListingSignature\(/)
  assert.ok(block.indexOf('L.verifyListingSignature(') < block.indexOf('L.registrationFileText('), 'no file before the signature holds')
  assert.doesNotMatch(block, /eth_sendTransaction|eth_sign'|personal_sign|wallet_|eth_estimateGas/, 'no transaction, no other signature')
  assert.doesNotMatch(block, /store\.|saveSvc|localStorage|sessionStorage|indexedDB|document\.cookie/, 'nothing is kept')
  const lstCode = lst.replace(/\/\*\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  assert.doesNotMatch(lstCode, /eth_sendTransaction|eth_sign|personal_sign|wallet_|localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket|import\(/, 'the module only reads through the rpc it is given')
  assert.deepEqual([...new Set([...lstCode.matchAll(/(?:rpc|ask)\('([a-zA-Z_]+)'/g)].map((m) => m[1]))].sort(), ['eth_blockNumber', 'eth_call', 'eth_chainId', 'eth_getBlockByNumber', 'eth_getCode', 'eth_getStorageAt'], 'reads only')
  assert.equal((js.match(/eth_sendTransaction/g) || []).length, 3, 'console.js still sends only the deployment, the test message and the manifest')
  assert.equal((js.match(/eth_signTypedData_v4/g) || []).length, 2, 'the delegation and the listing')
  assert.match(block, /CHAIN\.chainId !== L\.LISTING_CHAIN_ID/, 'off on X Layer and Base')
  assert.match(block, /!== L\.LISTING_CHAIN_HEX/, 'the wallet must be on chain 56 when it signs')
  assert.doesNotMatch(block, /innerHTML|insertAdjacentHTML|outerHTML/)
  assert.doesNotMatch(block, /prefill|location\.(search|hash)/, 'no value of the listing comes from the address bar')
})

test('the page, review fixes: freshness after the wallet returns (S1), the newer block (S2), one check at a time (S3, N5)', () => {
  const sign = block.indexOf("const sig = await rpc('eth_signTypedData_v4'"), file = block.indexOf('L.registrationFileText(')
  const after = block.slice(sign, file)
  assert.match(after, /if \(!L\.issuedFresh\(x\.issued, Date\.now\(\) \/ 1000\)\) \{ pending = null; throw/, 'S1: issued is checked again once the wallet returns, before anything is written')
  assert.match(after, /L\.readListingFacts\(rpc, \{ name: f0\.name, agentId: f0\.agentId, nowS: Date\.now\(\) \/ 1000, minBlock: f0\.pinnedBlock \}\)/, 'S2: the read after signing is at the block read before or newer, and recent')
  assert.match(block, /L\.readListingFacts\(rpc, \{ name: \$\('l-name'\)\.value, agentId: \$\('l-agent'\)\.value, nowS: Date\.now\(\) \/ 1000 \}\)/, 'S2: the first read is recent too')
  for (const id of ['btn-listing-read', 'btn-listing-sign']) {
    const h = block.slice(block.indexOf(`$('${id}').onclick`)); const body = h.slice(0, h.indexOf('\n}\n'))
    assert.match(body, /^\$\('[a-z-]+'\)\.onclick = async \(\) => \{\n\s+if \(listingBusy\) return\n\s+listingBusy = true; enableListing\(\)/, `${id}: one check or signature at a time`)
    assert.match(body, /finally \{ listingBusy = false; enableListing\(\) \}/, `${id}: released whatever happens`)
  }
  assert.match(block, /const enableListing = \(\) => \{\n\s+\$\('btn-listing-read'\)\.disabled = listingBusy \|\| /, 'S3: the check button is off while busy')
  assert.match(block, /\$\('btn-listing-sign'\)\.disabled = listingBusy \|\| /, 'N5: the sign button is off while the wallet is open')
})

test('the page, review fixes: wording (S4, S6), the EIP-1271 path (S5), node text (N1)', () => {
  const sec = html.slice(html.indexOf('<section id="s-listing">'), html.indexOf('</section>', html.indexOf('<section id="s-listing">')))
  // S4: both ✓ are qualified by the one node; a gift identity is warned about; agentWallet is mentioned
  assert.equal((block.match(/以你的钱包所连节点的回答为准/g) || []).length, 2, 'S4: both ✓ (zh)')
  assert.equal((block.match(/as answered by the node your wallet uses/g) || []).length, 2, 'S4: both ✓ (en)')
  assert.match(block, /只为你自己登记的身份签/); assert.match(block, /Sign only for an identity you registered yourself/)
  assert.match(block, /agentWallet/)
  // S6: no overclaim
  assert.doesNotMatch(block, /不授权任何东西|authorises nothing/, 'S6: a listing is a public statement that does not expire')
  assert.match(block, /公开声明/); assert.match(block, /public statement/)
  assert.doesNotMatch(sec, /从链上只读地读出要签的四个值|reads the four values to sign \(agentId, registry, container, issued\) from the chain/, 'S6: only the container is read from the chain')
  assert.match(sec, /container 从链上读/); assert.match(sec, /container is read from the chain/)
  // S5: the delegate is shown
  assert.match(block, /v\.delegate/, 'S5: an EIP-7702 delegate is named'); assert.match(block, /EIP-7702/)
  // N1: node text is cleaned before it is shown
  assert.match(block, /L\.cleanDetail\(/, 'N1')
  assert.doesNotMatch(block, /e\?\.detail \? `（\$\{e\.detail\}）`/, 'N1: the detail is never shown raw')
  assert.doesNotMatch(block, /\?\? String\(e\)\)|\$\{e\?\.message \?\? e\}/, 'N1: no fallback shows an error message raw')
  assert.match(block, /\$\{L\.cleanDetail\(e\?\.message \?\? e\)\}/, 'N1: the fallback cleans whatever it shows')
  assert.match(block, /try \{ await ensureSame\(\) \} catch \(e\) \{ throw typeof e\?\.code === 'number' \? e : Object\.assign\(new Error\('wallet'\), \{ code: 'WALLET_CHANGED' \}\) \}/, 'N1: the wallet re-check fails with a code, not a message built from wallet text')
})

test('the page: the listing section is bilingual, explains what is signed, and names the draft as submitted, not merged', () => {
  const sec = html.slice(html.indexOf('<section id="s-listing">'), html.indexOf('</section>', html.indexOf('<section id="s-listing">')))
  assert.ok(sec.length > 500)
  assert.ok(html.indexOf('id="s-listing"') > html.indexOf('id="s-publish"') && html.indexOf('id="s-listing"') < html.indexOf('id="s-advanced"'))
  const zh = (sec.match(/<span lang="zh">/g) || []).length, en = (sec.match(/<span lang="en">/g) || []).length
  assert.ok(zh >= 4 && zh === en, `${zh} / ${en}`)
  assert.match(sec, /PassportListing/); assert.match(sec, /Delegation/)
  assert.match(sec, /已提交（评审中），未合并/); assert.match(sec, /submitted \(in review\), not merged/)
  assert.match(sec, /本页不发交易/); assert.match(sec, /never sends the transaction/)
  for (const id of ['l-name', 'l-agent', 'btn-listing-read', 'listing-out', 'btn-listing-sign', 'listing-sign-out']) assert.match(sec, new RegExp(`id="${id}"`), id)
  const words = /通过|采用|成为标准|认证|合作伙伴|已审计|主网可用|批准|\bapproved\b|\badopted\b|\bcertified\b|\bpartner|\baudited\b|mainnet-ready|became the standard/i
  assert.doesNotMatch(sec, words); assert.doesNotMatch(block, words); assert.doesNotMatch(lst, words)
})

// These files are public; a path into the local plan folder would not resolve there.
// 这些文件会公开；指向本地计划目录的路径在公开副本里打不开。
test('the listing page, its module and this test name no file of the local plan folder', () => {
  const me = readFileSync(new URL(import.meta.url), 'utf8')
  for (const [f, text] of [['console.js', js], ['listing.js', lst], ['console-listing.test.mjs', me]]) assert.doesNotMatch(text, /\bplan-\d+\.\d+\/[\w.-]*\w/, f)
})
