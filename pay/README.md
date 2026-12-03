# @tapeapi/pay

**Experimental and frozen, version 0.1.0.** The payment code lives in `@tapeapi/sdk`, in 3.x and in 4.0; this package only
re-exports it, so either import gets the very same objects. "Frozen" means no new
payment features come to this package. The escrow contract is not audited and not deployed, so no escrow channel exists
and nothing is charged; a receipt proves only what its signer said.

**实验性、冻结，0.1.0。** 付费相关的代码在 `@tapeapi/sdk` 里，3.x 和 4.0 都是；本包只是转发它，所以从哪个包 import，
拿到的都是完全相同的对象。「冻结」的意思是：本包不再加新的付费功能。托管合约未经审计、未部署，所以不存在任何托管通道，也不收任何费用；
回执只证明签名者说过什么。

What it is:

- Every name is a static re-export (`export { … } from '@tapeapi/sdk/agent'`, and `usdPricing` from the SDK root), so
  `===` holds between the two packages and an error thrown here is the SDK's `TapeAPIError` (`instanceof` holds).
- It depends on `@tapeapi/sdk` alone (the same range as `@tapeapi/server`), and no SDK file imports this package.
- Nothing the SDK exports changed: every name here is still exported by `@tapeapi/sdk/agent` or the SDK root, and
  every current import keeps working through all of 3.x and in 4.0.
- It is **outside the compatibility promise**: it may change or go away in any release, and the Stable promise of
  `@tapeapi/sdk` and `@tapeapi/server` does not cover it.

本包是什么：

- 每个名字都是静态 re-export（`export { … } from '@tapeapi/sdk/agent'`，`usdPricing` 来自 SDK 根），所以两个包之间 `===` 成立，这里抛出的
  错误就是 SDK 的 `TapeAPIError`（`instanceof` 成立）。
- 它只依赖 `@tapeapi/sdk`（范围与 `@tapeapi/server` 相同），SDK 的任何文件都不 import 本包。
- SDK 导出的东西没有变：这里的每个名字仍由 `@tapeapi/sdk/agent` 或 SDK 根导出，现在的每一种 import 在整个 3.x 和 4.0 里都照常可用。
- 本包**不受兼容承诺约束**：可能在任何一次发布中改变或撤下，`@tapeapi/sdk` 与 `@tapeapi/server` 的稳定承诺不覆盖它。

## Install

Not on npm: install from the GitHub release, the SDK (with `@tapeapi/verify`, which it depends on) first and from the
same release. Experimental and outside the compatibility promise; 4.0.0 is its first release. In this repository it is
a workspace (`npm ci` at the root links it).

```bash
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-pay-0.1.0.tgz
```

不在 npm 上：从 GitHub Release 安装，先装同一发布里的 SDK（连同它依赖的 `@tapeapi/verify`）。实验性，不在兼容承诺之内；4.0.0 是它的第一次发布。
在本仓库里它是一个工作区（在根目录运行 `npm ci` 即可链接）。

ES modules; Node 24+, as `@tapeapi/sdk`. TypeScript declarations are included (the SDK's own declarations, re-exported; values only).

## Use

```js
// The same object either way. / 两种写法拿到的是同一个对象。
import { createSpendLimiter, usdPricing } from '@tapeapi/pay'
import { createSpendLimiter as sameLimiter } from '@tapeapi/sdk/agent'
```

## Exports

| From | Names |
|---|---|
| payment kit, escrow plan and close-out, spend limiter (44) | `createPaymentKit`, `paymentOrder`, `encodeContent`, `decodeContent`, `checkAssetAttachment`, `describeTx`, `SENT_TOPIC`, `TRANSFER_TOPIC`, `ATTACHMENT_STALE_S`, `ATTACHMENT_CROWDED`, `MAX_ATTACHMENTS`, `INBOX_PAGE_MAX`, `PENDING_WINDOW_BLOCKS`, `ATTACHMENT_RESULTS`, `TRANSFER_SELECTOR`, `EXECUTE_SELECTOR`, `escrowPlan`, `ESCROW_PLAN_PATHS`, `MAX_SESSION_S`, `closeOutPlan`, `planApplied`, `sessionHistory`, `sessionEntry`, `EXECUTE_FEE_SELECTOR`, `closeOutNext`, `closeOutSent`, `CLOSE_OUT_STATE_VERSION`, `CLOSE_OUT_RESEND_S`, `CLOSE_OUT_STAGES`, `createSpendLimiter`, `spendDecision`, `spendRecheck`, `spendPin`, `spendRecord`, `SPEND_REFUSALS`, `SPEND_STOPS`, `SPEND_RECORD_VERSION`, `SPEND_DEFAULT_CALL_PRICE_PERCENT`, `spendResume`, `SPEND_RESUME_REFUSALS`, `spendStatement`, `spendEvidence`, `SPEND_EVIDENCE_PROBLEMS`, `SPEND_EVIDENCE_WARNINGS` |
| key vault (13) | `passphraseKeyVault`, `keyVaultKey`, `keyVaultSeal`, `keyVaultOpen`, `keyVaultParse`, `keyVaultAad`, `spendKeyContext`, `KEY_VAULT_VERSION`, `KEY_VAULT_SCRYPT`, `KEY_VAULT_SALT_BYTES`, `KEY_VAULT_NONCE_BYTES`, `KEY_VAULT_MIN_PASSPHRASE`, `KEY_VAULT_PREFIX` |
| enforcement backends (2) | `ENFORCEMENTS`, `enforcementBackend` |
| x402 batch settlement, a prototype on contracts we did not write (23) | `ENFORCEMENT_X402_BATCH`, `X402_SETTLEMENT`, `X402_PERMIT2_COLLECTOR`, `PERMIT2`, `X402_SPEC_COMMIT`, `X402_MIN_WITHDRAW_DELAY_S`, `X402_MAX_WITHDRAW_DELAY_S`, `X402_DEFAULT_MAX_WITHDRAW_DELAY_S`, `X402_DEFAULT_SESSION_S`, `X402_EOA_ONLY`, `x402ChannelConfig`, `x402ChannelId`, `x402VoucherDigest`, `x402ClaimBatchDigest`, `permit2DomainSeparator`, `x402DepositDigest`, `x402Tx`, `x402ChannelState`, `x402CheckPayer`, `x402Terms`, `x402VoucherSigner`, `x402Payer`, `x402Acceptance` |
| USD pricing (the payment-voucher TAP draft, experimental) | `usdPricing`, the SDK root's module namespace |

Not here: signing and verifying mandates, offers and verdicts, `createAgentKit`, the manifest checks and the budget;
they stay in `@tapeapi/sdk/agent` only. The client's `payer()` and the escrow members of `tx` belong to a
`createTapeAPI()` instance and cannot be re-exported.

不在本包里：授权书、任务报价和裁决的签名与核验，`createAgentKit`，清单检查和预算；它们只在 `@tapeapi/sdk/agent` 里。客户端的 `payer()` 和
`tx` 里的托管成员属于 `createTapeAPI()` 的实例，无法转发。

Built from https://github.com/BruceLanLan/tapeapi (folder `pay/`). MIT.
