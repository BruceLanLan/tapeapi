// Declarations of @tapeapi/verify 0.1.0 (experimental). Copied from the @tapeapi/sdk declarations of the same names,
// which re-export these functions. / @tapeapi/verify 0.1.0 的声明，取自 @tapeapi/sdk 同名声明（SDK 转发这些函数）。

/** 0x-prefixed hex string (addresses, hashes, signatures). */
export type Hex = string
/** 0x-prefixed 20-byte address (any case accepted; recovered addresses are checksummed). */
export type Address = string
export type BigNumberish = bigint | number | string

// ---- errors ----
/**
 * The one error type TapeAPI throws (@tapeapi/verify and @tapeapi/sdk share this one class). `code` is machine-readable; the full table is in docs/guides/upgrade-1.0.md and
 * TAPI-21 §3.4. `INVALID_ARGUMENT` means the caller's own options or arguments are wrong: never retry it.
 *
 * Top-level fields are fixed: `name`, `code`, `message`, `data`, `signed`, `httpStatus`, `cause`, and on a signed
 * provider error the TAPI-21 envelope fields `ts`, `block`, `id`, `sig`, `error`. Every other detail is in `data`
 * (for example `data.tooLarge`, `data.rpcCode`, `data.rpcRevert`, `data.rpcData`, and for `QUORUM_FAILED` /
 * `ATTEST_DISAGREE` `data.quorum`, `data.agreed`, `data.disagreed`, `data.failed`, `data.groups`; for
 * `ATTEST_DISAGREE` also the verified envelopes and the request, `data.envelopes`, `data.request`; for the experimental
 * proof mode's `PROOF_INVALID` / `PROOF_UNAVAILABLE`, `data.read`, `data.address`, `data.reason`, `data.node`,
 * `data.block`, `data.stateRoot`). 2.0 removed the deprecated top-level aliases that 1.x kept for each of these keys:
 * read them under `data` (docs/guides/upgrade-2.0.md).
 *
 * @experimental (1.4) In the conformance mode (the default since 2.0, or `conform: 'tap10'`) every error also carries
 * `data.status`, the TAP-10 / TAP-11 outcome name ('input-error', 'unsupported' (TapeAPI's own name, not a TAP outcome:
 * input without chain information that needs `allChains`), 'ambiguous' (1.5, with
 * `data.candidates` (each with the identity `warnings` it held back, if any) and `data.chains`), 'wrong-chain', 'stale-block', 'unavailable', 'store-changed', 'no-such-cpu', 'no-such-token',
 * 'not-tapeout', 'not-opened', 'unpaid', 'no-manifest', 'incomplete', 'no-hash', 'manifest-invalid', 'delegation-invalid',
 * and TapeAPI's own 'hub-changed', 'container-mismatch'); `SITE_STATUS` (not-opened, unpaid) is the one code the mode adds.
 * With `conform: false` (or `null`, or `dev: true` without `conform: 'tap10'`: the 1.x resolution) `resolve` and the chain reads fail as in 1.x,
 * without `data.status`; `siteStatus`, the TAP-10 path in any mode, carries it in both. Since 2.0 the default's errors
 * are the conformance mode's, not 1.x's: docs/guides/upgrade-2.0.md lists every code that changed.
 *
 * Status names only grow (TAP-11 §2.3): none is renamed or removed, and a new one appears in a minor release. A
 * tightening of the condition behind an existing name is first an optional profile, and the default changes in 3.0.
 * The tag stays in 2.0 because these names follow TAP texts that are still Drafts: see "How the default follows changes
 * in the official TAPs" in docs/guides/upgrade-2.0.md.
 */
export declare class TapeAPIError extends Error {
  constructor(code: string, message?: string, extra?: TapeAPIErrorExtra)
  name: 'TapeAPIError'
  code: string
  /** Details that depend on the code. */
  data?: Record<string, any>
  /** true when the error came in a signed TAPI-21 envelope (a provider's statement, verified). */
  signed?: boolean
  /** The HTTP status the answer came with, when there was one. */
  httpStatus?: number
  cause?: unknown
  /** Signed provider errors only: the envelope's fields. */
  ts?: number
  block?: unknown
  id?: string
  sig?: string
  error?: { code: string; message?: string; data?: Record<string, unknown> }
}

/** What a thrower may attach: the fixed top-level fields, plus any other key, which is stored in `data`. */
export type TapeAPIErrorExtra = {
  data?: Record<string, unknown>
  signed?: boolean
  httpStatus?: number
  cause?: unknown
  ts?: number
  block?: unknown
  id?: string
  sig?: string
  error?: { code: string; message?: string; data?: Record<string, unknown> }
  [key: string]: unknown
}

// ---- canonical JSON ----
export declare const FORBIDDEN_KEYS: Set<string>
/** The first key that appears twice in one JSON object of `text`, or null. */
export declare function findDuplicateKey(text: string): string | null
/** JSON.parse that refuses duplicate keys and prototype keys; throws TapeAPIError(code). */
export declare function safeParseJSON(text: string, opts?: { code?: string }): any
/** Canonical JSON (sorted keys, no whitespace) as signed in TAPI-21 envelopes. */
export declare function canonicalJSON(value: unknown): string

// ---- hex and ABI (the minimal set a digest needs) ----
export declare function hexToBytes(h: string): Uint8Array
export declare function toHex(bytes: Uint8Array): Hex
export declare function bytesToHex(bytes: Uint8Array): string
export declare function concatBytes(...arrays: Uint8Array[]): Uint8Array
export declare function utf8ToBytes(str: string): Uint8Array
export declare function keccak256(data: Uint8Array | string): Uint8Array
export declare function isAddress(a: unknown): a is Address
export declare function checksumAddress(a: string): Address
export declare function eqAddr(a: unknown, b: unknown): boolean
export declare function encodeParams(types: string[], values: unknown[]): Hex

// ---- signatures: the verification side ----
export declare function personalDigest(digest: Uint8Array | string): Uint8Array
/** `strictV` (@experimental, payment-voucher TAP draft §3.1): refuse v of 0 or 1 instead of reading them as 27 or 28. */
export declare function parseSignature(sig: string | Uint8Array, opts?: { strictV?: boolean }): { r: Uint8Array; s: Uint8Array; v: number }
export declare function recoverAddress(digest: Uint8Array | string, sig: string | Uint8Array, opts?: { strictV?: boolean }): Address
export declare const DELEGATION_TYPE: string
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export declare const VOUCHER_TYPE: string
export declare const DELEGATION_TYPEHASH: Uint8Array
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export declare const VOUCHER_TYPEHASH: Uint8Array
export declare const RESPONSE_DIGEST_PREFIX: string
export interface Delegation { container: Address; signer: Address; expires: BigNumberish }
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export interface Voucher { consumer: Address; provider: Address; cumulative: BigNumberish; expires: BigNumberish }
export interface EIP712Domain { name: string; version: string; chainId: number; verifyingContract: Address }
export declare function domainSeparator(domain: EIP712Domain): Uint8Array
export declare function hashDelegation(d: Delegation): Uint8Array
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export declare function hashVoucher(v: Voucher): Uint8Array
export declare function typedDigest(domain: EIP712Domain, structHash: Uint8Array): Uint8Array
export declare function delegationDomain(chainId: number, hub: Address): EIP712Domain
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export declare function voucherDomain(chainId: number, escrow: Address): EIP712Domain
export declare function delegationDigest(chainId: number, hub: Address, d: Delegation): Uint8Array
/** @experimental Outside the compatibility promise (TAPI-22 payments / ServiceDirectory are not deployed); may change in a minor release. */
export declare function voucherDigest(chainId: number, escrow: Address, v: Voucher): Uint8Array
/** @experimental (payment-voucher TAP draft §3.1) The voucher signer: low s and v of 27 or 28 only. */
export declare function recoverVoucherSigner(chainId: number, escrow: Address, v: Voucher, sig: string | Uint8Array): Address
/** TAPI-21 v2 response digest over { container, id, method, params, ok, body, ts }. */
export declare function responseDigest(env: Record<string, unknown>): Uint8Array
export declare function recoverResponseSigner(env: Record<string, unknown>, sig: string): Address
/** keccak256(canonicalJSON({ method, params })) as 0x hex: the request hash inside the TAPI-21 digest. */
export declare function responseRequestHash(req: { method: string; params?: unknown }): string
/** keccak256(canonicalJSON(body)) as 0x hex: the result (or error) hash inside the TAPI-21 digest. */
export declare function responseBodyHash(body: unknown): string
/** The TAPI-21 digest rebuilt from the two inner hashes (a hash-only receipt); the same 32 bytes as responseDigest. */
export declare function responseDigestFromHashes(env: { container: string; id: string; requestHash: string; ok: boolean; bodyHash: string; ts: number }): Uint8Array
export declare function recoverResponseSignerFromHashes(env: { container: string; id: string; requestHash: string; ok: boolean; bodyHash: string; ts: number }, sig: string): Address
/** @experimental (security 1.1, TAPI-20 §3.10) The OPTIONAL manifest field that carries the holder's content signature. */
export declare const MANIFEST_CONTENT_FIELD: 'contentSig'
/** @experimental (security 1.1) 'ManifestContent(address container,bytes32 contentHash)' */
export declare const MANIFEST_CONTENT_TYPE: string
/** @experimental (security 1.1) */
export declare const MANIFEST_CONTENT_TYPEHASH: Uint8Array
/** @experimental (security 1.1) keccak256(UTF-8(canonicalJSON(manifest without its top-level contentSig))). */
export declare function manifestContentHash(manifest: Record<string, unknown>): Uint8Array
/** @experimental (security 1.1) */
export declare function hashManifestContent(c: { container: Address; contentHash: Uint8Array | string }): Uint8Array
/** @experimental (security 1.1) The digest the holder signs, in the TAPI-20 delegation domain. */
export declare function manifestContentDigest(chainId: number, hub: Address, c: { container: Address; contentHash: Uint8Array | string }): Uint8Array
