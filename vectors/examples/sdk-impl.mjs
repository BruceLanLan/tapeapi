#!/usr/bin/env node
// Example program under test, built on the TapeAPI SDK and @tapeapi/passport: it answers every operation of
// tapeapi-conform-run and should agree with every vector. Run it with
//   tapeapi-conform-run -- node examples/sdk-impl.mjs
// It needs @tapeapi/sdk and @tapeapi/passport installed next to it (in this repository they are workspaces).
// 示例被测程序，基于 TapeAPI SDK 与 @tapeapi/passport：回答 tapeapi-conform-run 的每一种操作，应当与全部向量一致。
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { canonicalJSON, safeParseJSON } from '@tapeapi/sdk'
import { keccak256, utf8ToBytes, toHex } from '@tapeapi/sdk/abi'
import {
  domainSeparator, delegationDomain, voucherDomain, hashDelegation, delegationDigest, voucherDigest, recoverAddress, signDigest,
  personalDigest, responseDigest, manifestContentHash, hashManifestContent, manifestContentDigest, MANIFEST_CONTENT_FIELD,
  RESPONSE_DIGEST_PREFIX,
} from '@tapeapi/sdk/sig'
import * as P from '@tapeapi/passport'

const hx = (b) => (typeof b === 'string' ? b : toHex(b))
const k = (s) => toHex(keccak256(utf8ToBytes(s)))
// null: the signature is refused before or during recovery (the vectors write a refusal as recoversTo null).
// null：签名在恢复之前或之中被拒绝（向量把拒绝写成 recoversTo 为 null）。
const tryRecover = (digest, sig, opts) => { try { return recoverAddress(digest, sig, opts) } catch { return null } }

export const OPS = {
  'canonical-json-text': ({ text }) => {
    let canonical
    try { canonical = canonicalJSON(safeParseJSON(text)) } catch { return { reject: true } }
    return { canonical, keccak256: k(canonical) }
  },
  'canonical-json-value': ({ value }) => {
    let canonical
    try { canonical = canonicalJSON(value) } catch { return { reject: true } }
    return { canonical, keccak256: k(canonical) }
  },
  // The passport draft's own canonicalJson (rule R-5), as @tapeapi/passport implements it. / 护照草案自己的 canonicalJson。
  'passport-canonical-json': ({ value }) => ({ canonical: P.canonicalJson(value) }),
  delegation: ({ chainId, verifyingContract, container, signer, expires, sig }) => {
    const digest = hx(delegationDigest(chainId, verifyingContract, { container, signer, expires }))
    const out = { domainSeparator: hx(domainSeparator(delegationDomain(chainId, verifyingContract))), structHash: hx(hashDelegation({ container, signer, expires })), digest }
    if (sig !== undefined) out.recoversTo = tryRecover(digest, sig)
    return out
  },
  // TAP-11 §4.3: now < expires <= now + 366 days. / 到期须晚于 now，且不超过 now 之后 366 天。
  'delegation-expiry': ({ now, expires }) => ({ valid: expires > now && expires <= now + 31622400 }),
  recover: ({ digest, sig }) => ({ recoversTo: tryRecover(digest, sig) }),
  'content-signature': ({ chainId, verifyingContract, manifest, signerKey }) => {
    const rest = Object.fromEntries(Object.entries(manifest).filter(([key]) => key !== MANIFEST_CONTENT_FIELD))
    const contentHash = hx(manifestContentHash(manifest))
    const digest = hx(manifestContentDigest(chainId, verifyingContract, { container: manifest.container, contentHash }))
    const sig = signDigest(digest, signerKey)
    return { canonical: canonicalJSON(rest), contentHash, structHash: hx(hashManifestContent({ container: manifest.container, contentHash })), digest, sig, recoversTo: tryRecover(digest, sig) }
  },
  envelope: ({ container, id, method, params, ok, body, ts, signerKey, sig }) => {
    const canonicalRequest = canonicalJSON({ method, params: params ?? {} })
    const canonicalBody = canonicalJSON(body)
    const digest = responseDigest({ container, id, method, params, ok, body, ts })
    const pd = hx(personalDigest(digest))
    const ts8 = BigInt(ts).toString(16).padStart(16, '0')
    const preimage = toHex(utf8ToBytes(RESPONSE_DIGEST_PREFIX)) + container.slice(2).toLowerCase() + k(id).slice(2) + k(canonicalRequest).slice(2) + (ok ? '01' : '00') + k(canonicalBody).slice(2) + ts8
    const out = { canonicalRequest, keccakId: k(id), keccakRequest: k(canonicalRequest), canonicalBody, keccakBody: k(canonicalBody), preimage, digest: hx(digest), personalDigest: pd }
    const s = signerKey !== undefined ? signDigest(pd, signerKey) : sig
    if (signerKey !== undefined) out.sig = s
    out.recoversTo = tryRecover(pd, s)
    return out
  },
  // A voucher is settled by an on-chain ECDSA.recover, so v of 0 or 1 is refused (strictV). / 凭证 v 为 0、1 时拒绝。
  voucher: ({ chainId, verifyingContract, consumer, provider, cumulative, expires, sig }) => {
    const digest = hx(voucherDigest(chainId, verifyingContract, { consumer, provider, cumulative, expires }))
    return { domainSeparator: hx(domainSeparator(voucherDomain(chainId, verifyingContract))), digest, recoversTo: tryRecover(digest, sig, { strictV: true }) }
  },
  'passport-resolve': async ({ snapshot }) => {
    const r = await P.resolveFromSnapshot(snapshot)
    return { state: r.state, reasons: r.reasons, warnings: r.warnings, display: r.display.en, agentId: r.agentId }
  },
  'passport-key': ({ bytes }) => {
    try { const d = P.decodePassportKey(Uint8Array.from(Buffer.from(bytes.replace(/^0x/, ''), 'hex'))); return { ok: true, chainId: d.chainId, processor: d.processor, tokenId: Number(d.tokenId) } }
    catch (e) { if (e?.data?.reason) return { ok: false, reason: e.data.reason }; throw e }
  },
  'passport-forbidden-name': ({ name }) => ({ forbidden: P.forbiddenName(name) }),
  'passport-listing': ({ chainId, agentId, registry, container, issued, sig, signerKey }) => {
    const digest = hx(P.listingDigest(chainId, agentId, registry, container, issued))
    const out = { typeHash: P.LISTING_TYPEHASH, domainSeparator: hx(P.listingDomainSeparator(chainId)), structHash: hx(P.listingStructHash(agentId, registry, container, issued)), digest }
    out.recoversTo = tryRecover(digest, sig)?.toLowerCase() ?? null
    if (signerKey !== undefined) out.signature = signDigest(digest, signerKey)
    return out
  },
  'passport-runtime-call': ({ config, to, data, fromCounterpartyText }) => ({ allowed: P.checkRuntimeCall(config, to, data, fromCounterpartyText).allowed }),
  'passport-delegation-proposal': ({ now, expires, isDefault, signerGeneratedHere }) => ({ ok: P.checkDelegationProposal(now, expires, isDefault, signerGeneratedHere).ok }),
}

/** One case line in, one result line out. Exported so that the deliberately wrong example can reuse it. */
export async function answer(line, ops = OPS) {
  const c = JSON.parse(line)
  const f = ops[c.op]
  if (!f) return { id: c.id, skip: `operation ${c.op} not implemented` }
  try { return { id: c.id, output: await f(c.input) } } catch (e) { return { id: c.id, error: String(e?.message ?? e) } }
}

export async function serve(ops = OPS) {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  for await (const line of rl) if (line.trim()) process.stdout.write(JSON.stringify(await answer(line, ops)) + '\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await serve()
