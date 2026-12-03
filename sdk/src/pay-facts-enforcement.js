// 3.3: the enforcement backends (phase 1): which signer a voucher names on its pinned channel, the payer, payee and
// cumulative it states, and whether it is on the pinned channel. They only look at data and recover signatures: nothing
// here signs, sends or pays. Moved here verbatim from enforcement.js (which re-exports ENFORCEMENTS and
// enforcementBackend, the same objects) so that no core module imports enforcement.js; only the x402 import now names
// pay-facts-x402.js. Internal, not a package export.
// 3.3：执行后端（阶段 1）：凭证在钉住的通道上由谁签名、写明的付款方/收款方/累计额、是否在钉住的通道上。只看数据、恢复签名，不签名、
// 不发送、不付款。从 enforcement.js 原样移来（enforcement.js 转发 ENFORCEMENTS 与 enforcementBackend，对象相同），使核心模块不再
// import enforcement.js；只有 x402 的 import 改指 pay-facts-x402.js。内部模块，不导出。
import { ENFORCEMENT_ESCROW_CHANNEL } from './agent-sig.js'
import { voucherDigest, recoverAddress } from './sig.js'
import { ENFORCEMENT_X402_BATCH, x402VoucherSigner } from './pay-facts-x402.js'

// TAPI-22 escrow channels: the voucher is signed against the pinned escrow (its EIP-712 domain), which binds the channel
const escrowChannel = Object.freeze({
  name: ENFORCEMENT_ESCROW_CHANNEL,
  // who signed `voucher` on the pinned channel, or null
  voucherSigner({ chainId, pin, voucher: v }) {
    try { return recoverAddress(voucherDigest(chainId, pin.escrow, { consumer: v.consumer, provider: v.provider, cumulative: BigInt(v.cumulative), expires: v.expires }), v.sig) } catch { return null }
  },
  // the payer, payee and cumulative it names
  voucherTerms(v) { return { consumer: v.consumer, provider: v.provider, cumulative: v.cumulative } },
  onPinnedChannel() { return true },
})

// @experimental prototype: x402 batch-settlement channels (x402-batch.js); the pin names the settlement and channel id
const x402Batch = Object.freeze({
  name: ENFORCEMENT_X402_BATCH,
  voucherSigner({ chainId, pin, voucher }) { return x402VoucherSigner(chainId, pin.escrow, voucher) },
  voucherTerms(v) { return { consumer: v?.channelConfig?.payer, provider: v?.channelConfig?.receiver, cumulative: v?.voucher?.maxClaimableAmount } },
  onPinnedChannel({ pin, voucher }) { return typeof voucher?.voucher?.channelId === 'string' && voucher.voucher.channelId.toLowerCase() === pin.channelId },
})

const BACKENDS = new Map([[escrowChannel.name, escrowChannel], [x402Batch.name, x402Batch]])
export const ENFORCEMENTS = Object.freeze([...BACKENDS.keys()])
export function enforcementBackend(name) { return (typeof name === 'string' && BACKENDS.get(name)) || null }
