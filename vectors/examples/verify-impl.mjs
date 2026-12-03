#!/usr/bin/env node
// Example program under test, built on @tapeapi/verify alone (no @tapeapi/sdk): it answers the operations of the ten
// suites verify covers (canonical JSON, delegation, content signature, envelope, voucher) and skips the passport ones.
// Run it on those suites with
//   tapeapi-conform-run --suite tap11 --suite tap13 --suite tapi20 --suite tapi21 --suite tapi22 -- node examples/verify-impl.mjs
// verify checks signatures and has no signer, so the two operations whose vectors include a signature made from a
// test key (content-signature, envelope with signerKey) sign here with @noble/curves directly (low s, v = 27 + recovery,
// what the SDK's signDigest does). It needs @tapeapi/verify and @noble/curves installed next to it (in this repository,
// workspaces).
// 示例被测程序，只基于 @tapeapi/verify（不用 @tapeapi/sdk）：回答 verify 覆盖的十个套件的操作（规范 JSON、委托、内容签名、信封、凭证），
// 护照相关的操作一律跳过。verify 只核验签名、没有签名函数，所以向量里带「用测试私钥签出的签名」的两种操作（content-signature、带
// signerKey 的 envelope）在这里直接用 @noble/curves 签名（低 s，v = 27 + recovery，与 SDK 的 signDigest 相同）。
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { secp256k1 } from '@noble/curves/secp256k1'
import {
  canonicalJSON, safeParseJSON, keccak256, utf8ToBytes, toHex, hexToBytes,
  domainSeparator, delegationDomain, voucherDomain, hashDelegation, delegationDigest, voucherDigest, recoverAddress,
  personalDigest, responseDigest, manifestContentHash, hashManifestContent, manifestContentDigest, MANIFEST_CONTENT_FIELD,
  RESPONSE_DIGEST_PREFIX,
} from '@tapeapi/verify'

const hx = (b) => (typeof b === 'string' ? b : toHex(b))
const k = (s) => toHex(keccak256(utf8ToBytes(s)))
const tryRecover = (digest, sig, opts) => { try { return recoverAddress(digest, sig, opts) } catch { return null } }
// The test signer of the vectors (never a real key). / 向量用的测试签名（绝不是真私钥）。
const sign = (digest, key) => {
  const s = secp256k1.sign(hexToBytes(hx(digest)), hexToBytes(key), { lowS: true })
  const out = new Uint8Array(65); out.set(s.toCompactRawBytes()); out[64] = 27 + s.recovery
  return toHex(out)
}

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
    const sig = sign(digest, signerKey)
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
    const s = signerKey !== undefined ? sign(pd, signerKey) : sig
    if (signerKey !== undefined) out.sig = s
    out.recoversTo = tryRecover(pd, s)
    return out
  },
  // A voucher is settled by an on-chain ECDSA.recover, so v of 0 or 1 is refused (strictV). / 凭证 v 为 0、1 时拒绝。
  voucher: ({ chainId, verifyingContract, consumer, provider, cumulative, expires, sig }) => {
    const digest = hx(voucherDigest(chainId, verifyingContract, { consumer, provider, cumulative, expires }))
    return { domainSeparator: hx(domainSeparator(voucherDomain(chainId, verifyingContract))), digest, recoversTo: tryRecover(digest, sig, { strictV: true }) }
  },
}

/** One case line in, one result line out. / 读一行用例，写一行结果。 */
export async function answer(line, ops = OPS) {
  const c = JSON.parse(line)
  const f = ops[c.op]
  if (!f) return { id: c.id, skip: `operation ${c.op} not implemented (not in @tapeapi/verify 0.1.0)` }
  try { return { id: c.id, output: await f(c.input) } } catch (e) { return { id: c.id, error: String(e?.message ?? e) } }
}

export async function serve(ops = OPS) {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  for await (const line of rl) if (line.trim()) process.stdout.write(JSON.stringify(await answer(line, ops)) + '\n')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await serve()
