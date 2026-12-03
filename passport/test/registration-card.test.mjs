// T8 (the registration file tapeapi init writes, with the holder's listing signature of §5.5) and T9 (the A2A card,
// display only), on the draft's synthetic chain. Listings are signed here with the draft's published test keys
// (constants.testKeys: TAP-11's test holder key and two more), which are for tests and nothing else.
// T8：tapeapi init 写出的登记文件（带 §5.5 的持有人 listing 签名）；T9：A2A 名片（只用于显示）。用草案的合成链；listing 用草案公开的
// 测试密钥签（只用于测试）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as P from '../src/passport-core.js'
import { buildRegistrationFile, checkRegistrationFile, canonicalAgentUri, preparePassportRegistration, agentCardFromPassport, DISPLAY_FORBIDDEN, listingTypedData, listingSignatureHex, checkListingSignature } from '../src/passport-public.js'
import { toolsDigest } from '@tapeapi/sdk/mcp'
import { signDigest } from '@tapeapi/sdk/sig'
import { V, withRegistrationFile, registrationTextOf } from './helpers/extra-cases.mjs'
import { fakeChain } from './helpers/fake-chain.mjs'

const base = V.resolution.find((c) => c.id === 'confirmed-by-agent').snapshot
const MANIFEST_SHA = '0x' + base.answers[`${base.config.siteRegistry}.fileInfo(0x2737ba45df033da7be7d329e13e0898ebeb1c97c,.well-known/tapeapi.json)`].slice(2 + 128, 2 + 192)
const FACTS = { agentId: 1001n, processor: '0xf8c2c2e6fac0cb46b5771ecad7d5d52aa84c6af9', tokenId: 7n, container: '0x2737ba45df033da7be7d329e13e0898ebeb1c97c', name: '7.2.tape' }
const KEYS = V.constants.testKeys
const ISSUED = 1799999000
const signListing = (key, over = {}) => { const l = { agentId: 1001n, registry: base.config.identityRegistry, container: FACTS.container, issued: ISSUED, ...over }; return signDigest(P.listingDigest(56, l.agentId, l.registry, l.container, l.issued), key) }
const LISTING = { issued: ISSUED, sig: signListing(KEYS.holder.key) }

test('T8: the listing the holder signs (§5.5): the typed data names the chain values, the signature is the draft worked example', () => {
  const td = listingTypedData({ agentId: 1001n, container: FACTS.container, issued: ISSUED })
  assert.deepEqual(td.domain, { name: 'TapeAPI', version: '1', chainId: 56, verifyingContract: '0xe61a9c7213a6aa616c246a2b569e555b417b25ee' })
  assert.equal(td.primaryType, 'PassportListing')
  assert.deepEqual(td.message, { agentId: '1001', registry: '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432', container: FACTS.container, issued: ISSUED })
  assert.equal(`PassportListing(${td.types.PassportListing.map((f) => `${f.type} ${f.name}`).join(',')})`, P.LISTING_TYPE)
  const ex = V.listingSignatures.find((c) => c.id === 'listing-worked-example')
  assert.equal(LISTING.sig, ex.sig, 'the worked example of §5.5 item 8')
  assert.deepEqual(checkListingSignature({ agentId: 1001n, container: FACTS.container, issued: ISSUED, sig: LISTING.sig, owner: KEYS.holder.address }), { ok: true, branch: 'ecdsa', digest: ex.digest })
  assert.equal(checkListingSignature({ agentId: 1001n, container: FACTS.container, issued: ISSUED, sig: LISTING.sig, owner: KEYS['former-holder'].address }).ok, false)
  assert.equal(checkListingSignature({ agentId: 1002n, container: FACTS.container, issued: ISSUED, sig: LISTING.sig, owner: KEYS.holder.address }).ok, false, 'another identity')
  const high = V.listingSignatures.find((c) => c.id === 'listing-signature-high-s')
  assert.match(checkListingSignature({ agentId: 1001n, container: FACTS.container, issued: ISSUED, sig: high.sig, owner: KEYS.holder.address }).why, /range checks/)
  // r ‖ s and a recovery identifier assemble to the 65-byte form (W-5, S-3) / r ‖ s 与恢复标识拼成 65 字节
  const b = LISTING.sig.slice(2)
  assert.equal(listingSignatureHex({ r: '0x' + b.slice(0, 64), s: '0x' + b.slice(64, 128), yParity: parseInt(b.slice(128), 16) - 27 }), LISTING.sig)
  assert.equal(listingSignatureHex(LISTING.sig.toUpperCase().replace('0X', '0x')), LISTING.sig)
  assert.throws(() => listingSignatureHex('0x123'), /even number/)
  assert.throws(() => listingSignatureHex({ r: '0x1', s: '0x2', v: 29 }), /v \(or yParity\)/)
})

test('T8: buildRegistrationFile writes canonical JSON that its own check accepts and that resolves CONFIRMED on the synthetic chain', async () => {
  assert.throws(() => buildRegistrationFile({ ...FACTS }), /listing: \{ issued/, 'no file without the holder\'s listing')
  const f = buildRegistrationFile({ ...FACTS, listing: LISTING, manifestSha256: MANIFEST_SHA, description: 'Example.', gatewayDomain: 'gateway.example' })
  assert.deepEqual(f.problems, [])
  assert.ok(f.bytes.length <= 65_536)
  assert.equal(f.text, P.canonicalJson(JSON.parse(f.text)), 'canonical form')
  assert.equal(f.agentUri, 'https://7-2.gateway.example/.well-known/agent-registration.json')
  assert.equal(f.key, '.well-known/agent-registration.json')
  assert.deepEqual(checkRegistrationFile(f.bytes, FACTS), { ok: true })
  const doc = JSON.parse(f.text)
  assert.deepEqual(doc.registrations, [{ agentId: 1001, agentRegistry: 'eip155:56:0x8004a169fb4a3325136eb29fa0ceb6d2e539a432' }])
  assert.deepEqual(doc.services[0], { endpoint: 'tape://7.2.tape', name: 'tape', version: '1' })
  assert.deepEqual(doc.tap, { chainId: 56, container: FACTS.container, listing: LISTING, manifest: { path: '/.well-known/tapeapi.json', sha256: MANIFEST_SHA }, processor: FACTS.processor, tokenId: '7', v: 1 })
  const snap = withRegistrationFile(base, f.text)
  const r = await P.resolve(P.snapshotReads(snap), snap.input, snap.config)
  assert.deepEqual([r.state, r.reasons, r.warnings], ['CONFIRMED', [], []])
  assert.deepEqual(r.listing, { digest: V.listingSignatures[0].digest, issued: ISSUED, branch: 'ecdsa' })
  // a listing by another key, or for another container: the file is well formed, the passport is not / 别的密钥或别的容器签的
  for (const sig of [signListing(KEYS['former-holder'].key), signListing(KEYS.holder.key, { container: '0x' + '12'.repeat(20) })]) {
    const g = buildRegistrationFile({ ...FACTS, listing: { issued: ISSUED, sig }, manifestSha256: MANIFEST_SHA })
    assert.deepEqual(g.problems, [])
    const s2 = withRegistrationFile(base, g.text)
    const r2 = await P.resolve(P.snapshotReads(s2), s2.input, s2.config)
    assert.deepEqual([r2.state, r2.reasons], ['BROKEN', ['listing-not-by-holder']])
  }
  // a 0.1.0 file (no tap.listing) is registration-file-invalid under cbf4e03 / 0.1.0 的文件（没有 tap.listing）在 cbf4e03 下无效
  const old = JSON.parse(f.text); delete old.tap.listing
  assert.deepEqual(checkRegistrationFile(new TextEncoder().encode(P.canonicalJson(old))), { ok: false, reason: 'registration-file-invalid', detail: 'tap.listing missing' })
  // The file's own check: another identity, another circuit, a forbidden name. / 自检：别的身份、别的电路、禁用名。
  assert.equal(checkRegistrationFile(f.bytes, { ...FACTS, agentId: 7n }).reason, 'not-listed')
  assert.equal(checkRegistrationFile(f.bytes, { ...FACTS, tokenId: 8n }).reason, 'file-chain-mismatch')
  assert.equal(checkRegistrationFile(new TextEncoder().encode(f.text.replace('"v":1', '"v":1,"reward":1'))).reason, 'forbidden-name')
  assert.throws(() => buildRegistrationFile({ ...FACTS, name: '8.2.tape' }), /on-chain name/)
  assert.throws(() => canonicalAgentUri(7n, 2, 'not a domain'), /gatewayDomain/)
})

test('T8: preparePassportRegistration reads only (fake chain), asks for the listing, checks the returned signature, then builds the file from chain reads', async () => {
  const READS = ['eth_blockNumber', 'eth_getBlockByNumber', 'eth_chainId', 'eth_getStorageAt', 'eth_call', 'eth_getCode']
  let w = fakeChain(base)
  // 1. no signature yet: what to sign, issued from the clock, no file / 还没有签名：要签什么，issued 取自时钟，不生成文件
  const ask = await preparePassportRegistration({ rpc: w.rpc(), config: base.config, agentId: '1001', name: '7.2.tape', now: () => ISSUED * 1000 + 999 })
  assert.equal(ask.status, 'sign')
  assert.deepEqual(ask.checks.map((c) => [c.id, c.ok]), [['chain', true], ['circuit', true], ['identity', true], ['key', true], ['manifest', true], ['listing', true]])
  assert.equal(ask.file, undefined)
  assert.deepEqual(ask.listing.typedData, listingTypedData({ agentId: 1001n, container: FACTS.container, issued: ISSUED }))
  assert.equal(ask.listing.digest, V.listingSignatures[0].digest)
  assert.ok(ask.steps.some((t) => /eth_signTypedData_v4/.test(t.en)) && ask.steps.every((t) => t.zh))
  assert.ok(w.calls.every((c) => READS.includes(c.method)), 'reads only')
  // 2. the holder's signature: checked at the pinned block, then the file / 持有人的签名：在钉块上核对，然后生成文件
  w = fakeChain(base)
  const r = await preparePassportRegistration({ rpc: w.rpc(), config: base.config, agentId: '1001', name: '7.2.tape', gatewayDomain: 'gateway.example', listing: LISTING })
  assert.equal(r.status, 'ready')
  assert.deepEqual(r.checks.map((c) => [c.id, c.ok]), [['chain', true], ['circuit', true], ['identity', true], ['key', true], ['manifest', true], ['listing', true], ['file', true]])
  assert.equal(r.holder, KEYS.holder.address); assert.equal(r.name, '7.2.tape'); assert.equal(r.listing.branch, 'ecdsa')
  assert.equal(r.file.text, buildRegistrationFile({ ...FACTS, listing: LISTING, manifestSha256: MANIFEST_SHA }).text)
  assert.equal(r.agentUri, 'https://7-2.gateway.example/.well-known/agent-registration.json')
  assert.ok(r.steps.length >= 3)
  assert.ok(w.calls.every((c) => READS.includes(c.method)), 'reads only')
  // 3. a signature that is not the holder's listing: no file / 不是持有人的 listing：不生成文件
  for (const sig of [signListing(KEYS['former-holder'].key), signListing(KEYS.holder.key, { issued: ISSUED + 1 })]) {
    const bad = await preparePassportRegistration({ rpc: fakeChain(base).rpc(), config: base.config, agentId: '1001', name: '7.2.tape', listing: { issued: ISSUED, sig } })
    assert.deepEqual([bad.status, bad.reason, bad.file], ['fail', 'listing-not-by-holder', undefined])
  }
  // 4. a contract holder: accepted through EIP-1271 at the pinned block (the draft's vector) / 合约持有人：经 EIP-1271
  const safe = V.resolution.find((c) => c.id === 'listing-eip1271-valid').snapshot
  const sl = JSON.parse(registrationTextOf(safe)).tap.listing
  const viaSafe = await preparePassportRegistration({ rpc: fakeChain(safe).rpc(), config: safe.config, agentId: safe.input.agentId, name: '7.2.tape', listing: sl })
  assert.deepEqual([viaSafe.status, viaSafe.listing.branch], ['ready', 'eip1271'])
  const cases = [['identity-changed-hands', 'fail', 'holder-mismatch'], ['not-opened', 'fail', 'not-opened'], ['no-passport-key', 'fail', 'no-passport-key'], ['registry-changed', 'unavailable', 'registry-changed'], ['key-chain-mismatch', 'fail', 'chain-mismatch']]
  for (const [id, status, reason] of cases) {
    const snap = V.resolution.find((c) => c.id === id).snapshot
    const agentId = snap.input.agentId ?? '1001'
    const name = id === 'not-opened' || id === 'no-passport-key' ? null : '7.2.tape'
    const circuit = name ? undefined : await (async () => { const k = Object.keys(snap.answers).find((x) => x.includes('.isOpened(')); const m = /isOpened\((0x[0-9a-f]{40}),([0-9]+)\)/.exec(k); return { processor: m[1], tokenId: m[2] } })()
    const got = await preparePassportRegistration({ rpc: fakeChain(snap).rpc(), config: snap.config, agentId, ...(name ? { name } : { circuit }) })
    assert.deepEqual([got.status, got.reason], [status, reason], id)
    assert.equal(got.file, undefined)
  }
})

const manifest = { tapeapi: '0.1', name: 'digits-agent ‮evil', endpoints: { live: ['https://agent.example/a2a', 'https://agent.example/rpc'], async: false },
  agent: { capabilities: ['vision'], tasks: [{ kind: 'classify-digits', pricing: { mode: 'free' }, description: 'One 8x8 image in, one digit out.' }], mandates: { accepts: false } } }
const confirmedResult = async () => P.resolve(P.snapshotReads(base), base.input, base.config)

test('T9: the A2A card only for CONFIRMED, every A2A 1.0 member Appendix B names, no signatures, holder text as plain text', async () => {
  const result = await confirmedResult()
  const { card, notes } = agentCardFromPassport({ result, manifest, manifestSha256: MANIFEST_SHA, registrationFile: { description: 'Classifies 8x8 digit images.' }, a2aEndpoints: ['https://agent.example/a2a'] })
  assert.deepEqual(Object.keys(card).sort(), ['capabilities', 'defaultInputModes', 'defaultOutputModes', 'description', 'name', 'skills', 'supportedInterfaces', 'version'])
  assert.equal(card.name, 'digits-agent evil', 'the bidi override is removed')
  assert.equal(card.version, `0.1+${MANIFEST_SHA.slice(2, 10)}`)
  assert.deepEqual(card.supportedInterfaces, [{ url: 'https://agent.example/a2a', protocolBinding: 'JSONRPC', protocolVersion: '1.0' }])
  assert.deepEqual(card.skills, [{ id: 'classify-digits', name: 'classify-digits', description: 'One 8x8 image in, one digit out.', tags: ['vision'] }])
  assert.equal(card.signatures, undefined)
  assert.ok(notes.some((n) => /never a source of signers/.test(n.en)))
  for (const t of [JSON.stringify(card), ...notes.flatMap((n) => [n.en, n.zh])]) for (const bad of DISPLAY_FORBIDDEN) assert.ok(!t.toLowerCase().includes(bad), bad)
  // No card for any other state, nor without an A2A endpoint the manifest lists. / 其它状态、没有清单所列的 A2A 端点：没有名片。
  for (const id of ['stale-agent-wallet', 'registration-file-missing', 'double-registration-both-listed', 'registry-changed', 'transferred-in-wallet-unset']) {
    const snap = V.resolution.find((c) => c.id === id).snapshot
    const r = await P.resolve(P.snapshotReads(snap), snap.input, snap.config)
    assert.deepEqual(agentCardFromPassport({ result: r, manifest, manifestSha256: MANIFEST_SHA, registrationFile: {}, a2aEndpoints: ['https://agent.example/a2a'] }).card, null, id)
  }
  assert.equal(agentCardFromPassport({ result, manifest, manifestSha256: MANIFEST_SHA, registrationFile: {}, a2aEndpoints: [] }).why, 'no-a2a-endpoint')
  assert.equal(agentCardFromPassport({ result, manifest, manifestSha256: MANIFEST_SHA, registrationFile: {}, a2aEndpoints: ['https://elsewhere.example/'] }).why, 'a2a-endpoint-not-in-manifest')
})

test("T9: with the manifest's mcp member, #16's digest check applies and the card never replaces it", async () => {
  const result = await confirmedResult()
  const tools = [{ name: 'classify', description: 'Classify one image', inputSchema: { type: 'object' } }]
  const m = { ...manifest, mcp: { endpoint: 'https://agent.example/mcp', toolsSha256: toolsDigest(tools) } }
  const p = { result, manifest: m, manifestSha256: MANIFEST_SHA, registrationFile: {}, a2aEndpoints: ['https://agent.example/a2a'] }
  let out = agentCardFromPassport({ ...p, tools })
  assert.ok(out.card); assert.ok(out.notes.some((n) => /toolsSha256/.test(n.en)))
  assert.equal(JSON.stringify(out.card).includes('classify"'), false, 'no tool list in the card')
  out = agentCardFromPassport({ ...p, tools: [{ ...tools[0], description: 'changed' }] })
  assert.deepEqual([out.card, out.why], [null, 'mcp-digest-mismatch'])
})
