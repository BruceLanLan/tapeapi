# @tapeapi/verify

**Experimental, version 0.1.0.** `@tapeapi/verify` is the offline verification core of TapeAPI: canonical JSON, the hex
and ABI helpers a digest needs, and the verification side of the TapeAPI signatures (signer recovery, the EIP-191 and
EIP-712 digests of delegations, vouchers, manifest content and response envelopes). Every function works from its
arguments alone: no network request, no chain read, no `node:` module, `Buffer` or `process`, so the same files run in
Node and in a browser. Its only dependencies are `@noble/curves` 1.9.7 and `@noble/hashes` 1.8.0, the exact versions
`@tapeapi/sdk` pins; it does not depend on `@tapeapi/sdk`.

The code was moved out of `@tapeapi/sdk` without change (only import paths); 4.0.0 is its first release. The SDK's `canon`,
`abi` and `sig` entries now re-export these functions, and `TapeAPIError` is one class for both packages, so
`instanceof TapeAPIError` holds whichever package threw. Nothing the SDK exports was renamed or removed.

This package is **outside the compatibility promise**: it may change or go away in any release, and the Stable promise
of `@tapeapi/sdk` and `@tapeapi/server` does not cover it.

`@tapeapi/verify`（实验性，0.1.0）是 TapeAPI 的离线核验核心：规范 JSON、计算摘要所需的十六进制与 ABI 小工具，以及 TapeAPI 签名的核验那一侧
（恢复签名者；委托、凭证、清单内容和响应信封的 EIP-191 / EIP-712 摘要）。每个函数只靠参数：不联网、不读链、不用 `node:` 模块、
`Buffer` 或 `process`，同一份文件在 Node 和浏览器里都能用。依赖只有 `@noble/curves` 1.9.7 和 `@noble/hashes` 1.8.0，与
`@tapeapi/sdk` 钉住的版本完全相同；它不依赖 `@tapeapi/sdk`。代码从 `@tapeapi/sdk` 原样搬来（只改了 import 路径）；4.0.0 是它的第一次发布。SDK 的
`canon`、`abi`、`sig` 入口改为转发这些函数，`TapeAPIError` 在两个包里是同一个类，无论哪个包抛出，`instanceof TapeAPIError` 都成立。SDK
导出的名字没有改名，也没有删除。本包**不受兼容承诺约束**：可能在任何一次发布中改变或撤下，`@tapeapi/sdk` 与 `@tapeapi/server` 的稳定承诺不覆盖它。

Boundaries:

- A recovered address says only who signed. A signed answer or receipt proves only what its signer said, not that it is
  true, and not that the signer was entitled to sign: whether a delegation is current is a chain read, which is
  `@tapeapi/sdk`'s job, not this package's.
- It checks signatures; it does not make them. Signing, the wallet payloads (`*TypedData`), the ABI decoder and the
  TapeOut function table stay in `@tapeapi/sdk`.
- The voucher functions follow the payment-voucher draft (TAPI-22, experimental); the escrow contract is not audited and
  not deployed.

边界：

- 恢复出的地址只说明谁签了名。签名的回答或回执只证明签名者说过什么，不证明内容为真，也不证明签名者有权签名：委托是否仍然有效要读链，
  那是 `@tapeapi/sdk` 的事，不是本包的。
- 它只核验签名，不产生签名。签名、钱包载荷（`*TypedData`）、ABI 解码器和 TapeOut 函数表留在 `@tapeapi/sdk`。
- 凭证相关函数依据付费凭证草稿（TAPI-22，实验性）；托管合约未经审计、未部署。

## Install

Not on npm: install from the GitHub release. It depends on no other `@tapeapi` package, so it installs alone;
`@tapeapi/sdk` depends on it at exactly 0.1.0, so install the two together when you need the SDK too. Experimental and
outside the compatibility promise; 4.0.0 is its first release. In this repository it is a workspace (`npm ci` at the
root links it).

```bash
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz
```

不在 npm 上：从 GitHub Release 安装。它不依赖其他 `@tapeapi` 包，可以单独装；`@tapeapi/sdk` 以精确版本 0.1.0 依赖它，所以要用 SDK 时把两者一起装。
实验性，不在兼容承诺之内；4.0.0 是它的第一次发布。在本仓库里它是一个工作区（在根目录运行 `npm ci` 即可链接）。

ES modules; Node 24+ or a browser. TypeScript declarations are included.

## Use

```js
import { canonicalJSON, delegationDigest, recoverAddress, responseDigest, personalDigest, recoverResponseSigner, TapeAPIError } from '@tapeapi/verify'

// TAPI-20 §3.4: who signed this delegation (the holder's address is read from the chain by the caller)
const signer = recoverAddress(delegationDigest(56, hub, { container, signer: delegate, expires }), sig)

// TAPI-21 §3.2: who signed this answer
const who = recoverResponseSigner({ container, id, method, params, ok: true, body: result, ts }, envelopeSig)
```

## Exports

| Group | Names |
|---|---|
| errors | `TapeAPIError` |
| canonical JSON (TAPI-21 §3.3) | `canonicalJSON`, `safeParseJSON`, `findDuplicateKey`, `FORBIDDEN_KEYS` |
| hex and ABI | `keccak256`, `checksumAddress`, `isAddress`, `eqAddr`, `hexToBytes`, `toHex`, `bytesToHex`, `utf8ToBytes`, `concatBytes`, `encodeParams` |
| signatures | `recoverAddress`, `parseSignature`, `personalDigest`, `domainSeparator`, `typedDigest` |
| delegation (TAPI-20 §3.4) | `delegationDomain`, `hashDelegation`, `delegationDigest`, `DELEGATION_TYPE`, `DELEGATION_TYPEHASH` |
| voucher (TAPI-22 §3.1, experimental) | `voucherDomain`, `hashVoucher`, `voucherDigest`, `recoverVoucherSigner`, `VOUCHER_TYPE`, `VOUCHER_TYPEHASH` |
| manifest content (TAPI-20 §3.10, experimental) | `manifestContentHash`, `hashManifestContent`, `manifestContentDigest`, `MANIFEST_CONTENT_TYPE`, `MANIFEST_CONTENT_TYPEHASH`, `MANIFEST_CONTENT_FIELD` |
| response envelope (TAPI-21 §3.2) | `responseDigest`, `recoverResponseSigner`, `responseRequestHash`, `responseBodyHash`, `responseDigestFromHashes`, `recoverResponseSignerFromHashes`, `RESPONSE_DIGEST_PREFIX` |

## Test vectors

`@tapeapi/vectors` ships `examples/verify-impl.mjs`, a program under test built on this package alone. On the ten
suites it covers (the three canonical-JSON suites, two delegation, two content-signature, two envelope and the voucher
suite) every case is equal:

```bash
cd vectors
node bin/tapeapi-conform-run.js --suite tap11 --suite tap13 --suite tapi20 --suite tapi21 --suite tapi22 -- node examples/verify-impl.mjs
```

`@tapeapi/vectors` 附带 `examples/verify-impl.mjs`，一个只基于本包的被测程序。在本包覆盖的十个套件上（三个规范 JSON 套件、两个委托、两个
内容签名、两个信封和凭证套件），每个用例都一致。

Built from https://github.com/BruceLanLan/tapeapi (folder `verify/`). MIT.
