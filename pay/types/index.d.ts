// Declarations of @tapeapi/pay 0.1.0 (experimental, frozen): the same names, re-exported from the @tapeapi/sdk
// declarations, as src/index.js re-exports the values. / @tapeapi/pay 0.1.0 的声明：与 src/index.js 一样，从 @tapeapi/sdk 的声明转发同样的名字。

// From sdk/src/agent-pay.js (44 names). / 来自 sdk/src/agent-pay.js（44 个名字）。
export {
  createPaymentKit, paymentOrder, encodeContent, decodeContent, checkAssetAttachment, describeTx,
  SENT_TOPIC, TRANSFER_TOPIC, ATTACHMENT_STALE_S, ATTACHMENT_CROWDED, MAX_ATTACHMENTS, INBOX_PAGE_MAX, PENDING_WINDOW_BLOCKS,
  ATTACHMENT_RESULTS, TRANSFER_SELECTOR, EXECUTE_SELECTOR,
  escrowPlan, ESCROW_PLAN_PATHS, MAX_SESSION_S, closeOutPlan, planApplied, sessionHistory, sessionEntry, EXECUTE_FEE_SELECTOR,
  closeOutNext, closeOutSent, CLOSE_OUT_STATE_VERSION, CLOSE_OUT_RESEND_S, CLOSE_OUT_STAGES,
  createSpendLimiter, spendDecision, spendRecheck, spendPin, spendRecord, SPEND_REFUSALS, SPEND_STOPS, SPEND_RECORD_VERSION, SPEND_DEFAULT_CALL_PRICE_PERCENT,
  spendResume, SPEND_RESUME_REFUSALS,
  spendStatement, spendEvidence, SPEND_EVIDENCE_PROBLEMS, SPEND_EVIDENCE_WARNINGS,
} from '@tapeapi/sdk/agent'
// From sdk/src/agent-vault.js (13 names). / 来自 sdk/src/agent-vault.js（13 个名字）。
export {
  passphraseKeyVault, keyVaultKey, keyVaultSeal, keyVaultOpen, keyVaultParse, keyVaultAad, spendKeyContext,
  KEY_VAULT_VERSION, KEY_VAULT_SCRYPT, KEY_VAULT_SALT_BYTES, KEY_VAULT_NONCE_BYTES, KEY_VAULT_MIN_PASSPHRASE, KEY_VAULT_PREFIX,
} from '@tapeapi/sdk/agent'
// From sdk/src/enforcement.js (2 names). / 来自 sdk/src/enforcement.js（2 个名字）。
export { ENFORCEMENTS, enforcementBackend } from '@tapeapi/sdk/agent'
// From sdk/src/x402-batch.js (23 names; a prototype on contracts we did not write). / 来自 sdk/src/x402-batch.js（23 个名字；基于非我们编写的合约的原型）。
export {
  ENFORCEMENT_X402_BATCH, X402_SETTLEMENT, X402_PERMIT2_COLLECTOR, PERMIT2, X402_SPEC_COMMIT, X402_MIN_WITHDRAW_DELAY_S, X402_MAX_WITHDRAW_DELAY_S,
  X402_DEFAULT_MAX_WITHDRAW_DELAY_S, X402_DEFAULT_SESSION_S, X402_EOA_ONLY, x402ChannelConfig, x402ChannelId, x402VoucherDigest,
  x402ClaimBatchDigest, permit2DomainSeparator, x402DepositDigest, x402Tx, x402ChannelState, x402CheckPayer, x402Terms, x402VoucherSigner,
  x402Payer, x402Acceptance,
} from '@tapeapi/sdk/agent'
// The SDK root's usdPricing namespace (sdk/src/usd-pricing.js), the same module namespace object: the SDK has no
// usd-pricing subpath, so `export * as` would need one (an SDK change). / SDK 根上的 usdPricing 命名空间，是同一个模块命名空间对象：
// SDK 没有 usd-pricing 子路径，`export * as` 就得先加一个（那会改 SDK）。
export { usdPricing } from '@tapeapi/sdk'
