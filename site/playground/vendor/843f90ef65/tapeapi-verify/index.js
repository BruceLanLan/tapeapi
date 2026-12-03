// @tapeapi/verify 0.1.0 (experimental): offline verification only. Every function here works from its arguments alone:
// no network, no chain read, no `node:` module, `Buffer` or `process`, so it runs unchanged in a browser. The code was
// moved from @tapeapi/sdk in 3.2 without change (only import paths); the SDK's canon, abi and sig entries re-export it,
// and TapeAPIError is one class for both packages. Signing, the wallet payloads, the ABI decoder and the function table
// stay in the SDK. A recovered address says only who signed: a receipt proves only what its signer said.
// @tapeapi/verify 0.1.0（实验性）：只做离线核验。这里每个函数只靠参数：不联网、不读链、不用 `node:` 模块、`Buffer` 或 `process`，
// 浏览器里原样可用。代码在 3.2 从 @tapeapi/sdk 原样搬来（只改了 import 路径）；SDK 的 canon、abi、sig 入口转发它，TapeAPIError
// 在两个包里是同一个类。签名、钱包载荷、ABI 解码器和函数表留在 SDK。恢复出的地址只说明谁签了名：回执只证明签名者说过什么。
export { TapeAPIError } from './errors.js'
export { FORBIDDEN_KEYS, findDuplicateKey, safeParseJSON, canonicalJSON } from './canon.js'
export { keccak256, checksumAddress, isAddress, eqAddr, hexToBytes, toHex, bytesToHex, utf8ToBytes, concatBytes, encodeParams } from './abi.js'
export {
  recoverAddress, parseSignature, personalDigest, domainSeparator, typedDigest,
  delegationDomain, hashDelegation, delegationDigest, DELEGATION_TYPE, DELEGATION_TYPEHASH,
  voucherDomain, hashVoucher, voucherDigest, recoverVoucherSigner, VOUCHER_TYPE, VOUCHER_TYPEHASH,
  manifestContentHash, hashManifestContent, manifestContentDigest, MANIFEST_CONTENT_TYPE, MANIFEST_CONTENT_TYPEHASH, MANIFEST_CONTENT_FIELD,
  responseDigest, recoverResponseSigner, responseRequestHash, responseBodyHash, responseDigestFromHashes, recoverResponseSignerFromHashes,
  RESPONSE_DIGEST_PREFIX,
} from './sig.js'
