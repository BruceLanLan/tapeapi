import { secp256k1 } from '@noble/curves/secp256k1'
import { keccak_256 } from '@noble/hashes/sha3'
import { utf8ToBytes } from '@noble/hashes/utils'
import { TapeAPIError } from './errors.js'
import { canonicalJSON } from './canon.js'
import { hexToBytes, toHex, checksumAddress, encodeParams } from './abi.js'
// 3.2: the verification side (recovery, the EIP-191 / EIP-712 digests, the manifest-content and response digests) lives in
// @tapeapi/verify and is re-exported here unchanged (the same functions); signing and the wallet payloads stay here.
// 3.2：核验那一侧（恢复签名、EIP-191 / EIP-712 摘要、清单内容与响应摘要）搬进了 @tapeapi/verify，这里原样转发（同一批函数）；签名和钱包用的载荷留在这里。
import { personalDigest, typedDigest, delegationDomain, voucherDomain, manifestContentHash, responseDigest } from '@tapeapi/verify'
export {
  personalDigest, parseSignature, recoverAddress, DELEGATION_TYPE, VOUCHER_TYPE, DELEGATION_TYPEHASH, VOUCHER_TYPEHASH, domainSeparator,
  hashDelegation, hashVoucher, typedDigest, delegationDomain, voucherDomain, delegationDigest, voucherDigest, recoverVoucherSigner,
  MANIFEST_CONTENT_FIELD, MANIFEST_CONTENT_TYPE, MANIFEST_CONTENT_TYPEHASH, manifestContentHash, hashManifestContent, manifestContentDigest,
  RESPONSE_DIGEST_PREFIX, responseDigest, recoverResponseSigner, responseRequestHash, responseBodyHash, responseDigestFromHashes,
  recoverResponseSignerFromHashes,
} from '@tapeapi/verify'


// ---------- 私钥 / keys ----------
function normPriv(pk) {
  const b = typeof pk === 'string' ? hexToBytes(pk) : pk
  if (b.length !== 32) throw new TapeAPIError('BAD_KEY', 'private key must be 32 bytes')
  return b
}
export function privateKeyToAddress(pk) {
  const pub = secp256k1.getPublicKey(normPriv(pk), false)
  return checksumAddress(toHex(keccak_256(pub.subarray(1)).subarray(12)))
}
export function randomPrivateKey() { return toHex(secp256k1.utils.randomPrivateKey()) }

// ---------- 签名 / 恢复 sign / recover ----------
export function signDigest(digest, pk) {
  const d = typeof digest === 'string' ? hexToBytes(digest) : digest
  if (d.length !== 32) throw new TapeAPIError('BAD_SIGNATURE', 'digest must be 32 bytes')
  const s = secp256k1.sign(d, normPriv(pk), { lowS: true })
  const out = new Uint8Array(65); out.set(s.toCompactRawBytes()); out[64] = 27 + s.recovery
  return toHex(out)
}

// TAPI-26 §3.1: the holder authorises a container's channel identity (an X25519 key for handshakes, an Ed25519 key for
// group messages). A distinct type name, so a TAPI-20 Delegation can never be replayed as a channel authorisation.
// 持有人授权容器的通道身份（握手用 X25519、群消息用 Ed25519）。类型名不同，TAPI-20 委托绝不能被当作通道授权重放。
// `issued` orders records: a client refuses one older than a record it has already seen for that container, so whoever
// can write the site cannot bring back a record the holder replaced (arch B4).
// `issued` 给记录定序：客户端拒绝比已见过的更旧的记录，能写站点的人因此无法恢复持有人已替换的记录。
export const CHANNEL_KEYS_TYPE = 'ChannelKeys(address container,bytes32 x25519,bytes32 ed25519,bytes32 inbox,uint64 issued,uint64 expires)'
// The inbox (where invites to this container go) is signed too: otherwise anyone able to write the site could send
// the container's invites to their own relay. inbox = keccak256(utf8(canonicalJSON({ relays, bus? }))).
// 收件地址（邀请发往何处）也在签名范围内，否则任何能写站点的人都能把邀请引到自己的中继。
export function channelInboxHash(inbox = {}) {
  const norm = { relays: (inbox.relays ?? []).map((r) => ({ url: r.url, container: r.container })), ...(inbox.bus ? { bus: inbox.bus } : {}) }
  return keccak_256(utf8ToBytes(canonicalJSON(norm)))
}
export const CHANNEL_KEYS_TYPEHASH = keccak_256(utf8ToBytes(CHANNEL_KEYS_TYPE))

export function hashChannelKeys({ container, x25519, ed25519, inbox, issued, expires }) {
  const ih = inbox instanceof Uint8Array ? inbox : channelInboxHash(inbox)
  return keccak_256(encodeParams(['bytes32', 'address', 'bytes32', 'bytes32', 'bytes32', 'uint64', 'uint64'], [CHANNEL_KEYS_TYPEHASH, container, x25519, ed25519, ih, BigInt(issued), BigInt(expires)]))
}
// Same domain as the TAPI-20 delegation (anchored on the hub), different struct / 与 TAPI-20 委托同域、不同结构
export function channelKeysDigest(chainId, hub, k) { return typedDigest(delegationDomain(chainId, hub), hashChannelKeys(k)) }
export function channelKeysTypedData(chainId, hub, k) {
  return {
    domain: delegationDomain(chainId, hub),
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      ChannelKeys: [
        { name: 'container', type: 'address' }, { name: 'x25519', type: 'bytes32' },
        { name: 'ed25519', type: 'bytes32' }, { name: 'inbox', type: 'bytes32' }, { name: 'issued', type: 'uint64' },
        { name: 'expires', type: 'uint64' },
      ],
    },
    primaryType: 'ChannelKeys',
    message: { container: k.container, x25519: k.x25519, ed25519: k.ed25519, inbox: toHex(channelInboxHash(k.inbox)), issued: Number(k.issued), expires: Number(k.expires) },
  }
}

// 钱包 signTypedData 用的完整 payload / Full typed-data payload for wallet signTypedData_v4.
// The holder signs the delegation with the wallet that holds the circuit; no private key ever leaves it.
// 持有人用持有电路的那个钱包签署委托，私钥不必离开钱包。
export function delegationTypedData(chainId, hub, d) {
  return {
    domain: delegationDomain(chainId, hub),
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      Delegation: [
        { name: 'container', type: 'address' }, { name: 'signer', type: 'address' }, { name: 'expires', type: 'uint64' },
      ],
    },
    primaryType: 'Delegation',
    message: { container: d.container, signer: d.signer, expires: Number(d.expires) },
  }
}
export function voucherTypedData(chainId, escrow, v) {
  return {
    domain: voucherDomain(chainId, escrow),
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      Voucher: [
        { name: 'consumer', type: 'address' }, { name: 'provider', type: 'address' },
        { name: 'cumulative', type: 'uint256' }, { name: 'expires', type: 'uint64' },
      ],
    },
    primaryType: 'Voucher',
    message: { consumer: v.consumer, provider: v.provider, cumulative: BigInt(v.cumulative).toString(), expires: Number(v.expires) },
  }
}

/** @experimental security 1.1: the eth_signTypedData_v4 payload; `manifest` is the object to publish (without contentSig). */
export function manifestContentTypedData(chainId, hub, { container, manifest }) {
  return {
    domain: delegationDomain(chainId, hub),
    types: {
      EIP712Domain: [
        { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
        { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
      ],
      ManifestContent: [{ name: 'container', type: 'address' }, { name: 'contentHash', type: 'bytes32' }],
    },
    primaryType: 'ManifestContent',
    message: { container, contentHash: toHex(manifestContentHash(manifest)) },
  }
}

// 信封签名 = EIP-191(digest) / Envelope signature is personal_sign over the digest.
export function signResponse(env, pk) { return signDigest(personalDigest(responseDigest(env)), pk) }
