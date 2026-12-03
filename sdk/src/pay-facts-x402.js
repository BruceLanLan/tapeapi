// 3.3: the x402 batch-settlement facts the SDK core reads (agent-verify.js and the enforcement backends): constants, the
// channel configuration and id, the voucher digest and its signer, a channel's state through an injected reader, and the
// client's rules for a service's terms. They only look at data: nothing here signs, sends or pays. Moved here verbatim from
// x402-batch.js (which imports and re-exports them, the same objects) so that no core module imports x402-batch.js; the
// private helpers they use are copied unchanged, and x402-batch.js keeps its own. Internal, not a package export.
// 3.3：SDK 核心（agent-verify.js 与执行后端）读取的 x402 批量结算事实：常量、通道配置与 id、凭证摘要及其签名人、经注入读取器读的
// 通道状态、客户端对服务条款的规则。只看数据，不签名、不发送、不付款。从 x402-batch.js 原样移来（x402-batch.js 再导入并转发，
// 对象相同），使核心模块不再 import x402-batch.js；它们用到的私有小函数原样复制一份，x402-batch.js 保留自己那份。内部模块，不导出。
import { keccak_256 } from '@noble/hashes/sha3'
import { TapeAPIError } from './errors.js'
import { encodeParams, decodeParams, toHex, utf8ToBytes, isAddress, eqAddr, checksumAddress, ZERO_ADDRESS, selector } from './abi.js'
import { typedDigest, recoverAddress } from './sig.js'

export const ENFORCEMENT_X402_BATCH = 'x402-batch'
// the canonical deployments of the scheme's EVM binding (the same addresses on every chain it lists) / 规范地址
export const X402_SETTLEMENT = '0x4020074e9dF2ce1deE5A9C1b5c3f541D02a10003'
export const X402_MIN_WITHDRAW_DELAY_S = 900          // the contract's MIN_WITHDRAW_DELAY
export const X402_MAX_WITHDRAW_DELAY_S = 30 * 86400   // the contract's MAX_WITHDRAW_DELAY
export const X402_DEFAULT_MAX_WITHDRAW_DELAY_S = 48 * 3600   // the client's cap by default (TAPI-22's cooldown)
export const X402_EOA_ONLY = 'x402-batch takes plain EOA payers only: a TapeOut container answers isValidSignature with 0x00000000 (BSC fork, block 129,111,153), so Permit2 refuses its deposit whatever payerAuthorizer is; an EOA with EIP-7702 code is refused too. Move the funds to a plain EOA first'

// small checks shared below: every amount the contract stores is a uint128, every address must be non-zero
// 下面共用的小检查：合约里的金额都是 uint128，地址不得为零
const ZERO32 = '0x' + '00'.repeat(32)
const HEX32 = /^0x[0-9a-fA-F]{64}$/
const UINT_RE = /^(0|[1-9][0-9]{0,38})$/
const U128 = (1n << 128n) - 1n
const kh = (s) => keccak_256(utf8ToBytes(s))
const bad = (msg, reason) => { throw new TapeAPIError('INVALID_ARGUMENT', msg, reason ? { reason } : undefined) }
const u128 = (v, name) => { const s = typeof v === 'bigint' ? v.toString() : String(v); if (!UINT_RE.test(s) || BigInt(s) > U128) bad(`${name} must be a uint128 (decimal string)`); return BigInt(s) }
const addr = (v, name) => { if (!isAddress(v) || eqAddr(v, ZERO_ADDRESS)) bad(`${name} must be a non-zero address`); return checksumAddress(v) }

// ---- EIP-712, as x402BatchSettlement and Permit2 hash it ----
// The type strings are copied from the contracts (spec commit c2a8924e); the tests pin every digest against `cast`
// and against values read from the deployed contracts. / 类型串照抄合约；测试把每个摘要与 cast 及链上读数逐字节对照
const CHANNEL_CONFIG_TYPEHASH = kh('ChannelConfig(address payer,address payerAuthorizer,address receiver,address receiverAuthorizer,address token,uint40 withdrawDelay,bytes32 salt)')
const VOUCHER_TYPEHASH = kh('Voucher(bytes32 channelId,uint128 maxClaimableAmount)')
const domainOf = (chainId, settlement) => ({ name: 'x402 Batch Settlement', version: '1', chainId, verifyingContract: settlement })
const CFG_TYPES = ['address', 'address', 'address', 'address', 'address', 'uint40', 'bytes32']
const cfgValues = (c) => [c.payer, c.payerAuthorizer, c.receiver, c.receiverAuthorizer, c.token, c.withdrawDelay, c.salt]

// a channel's configuration, checked; payerAuthorizer is always a session key (0 would ask the payer's EIP-1271)
export function x402ChannelConfig(c = {}) {
  const d = c.withdrawDelay
  if (!Number.isSafeInteger(d) || d < X402_MIN_WITHDRAW_DELAY_S || d > X402_MAX_WITHDRAW_DELAY_S) bad(`withdrawDelay must be whole seconds from ${X402_MIN_WITHDRAW_DELAY_S} to ${X402_MAX_WITHDRAW_DELAY_S}`, 'x402-withdraw-delay-out-of-range')
  const salt = c.salt ?? ZERO32
  if (typeof salt !== 'string' || !HEX32.test(salt)) bad('salt must be a bytes32')
  return { payer: addr(c.payer, 'payer'), payerAuthorizer: addr(c.payerAuthorizer, 'payerAuthorizer (the session key)'), receiver: addr(c.receiver, 'receiver'), receiverAuthorizer: addr(c.receiverAuthorizer, 'receiverAuthorizer'), token: addr(c.token, 'token'), withdrawDelay: d, salt: salt.toLowerCase() }
}
// the channel id is the EIP-712 hash of its whole configuration: change any member (even the salt) and it is another
// channel / 通道 id 是整个配置的 EIP-712 哈希：任何一项不同就是另一条通道
export function x402ChannelId(chainId, settlement, config) {
  const c = x402ChannelConfig(config)
  return toHex(typedDigest(domainOf(chainId, settlement), keccak_256(encodeParams(['bytes32', ...CFG_TYPES], [CHANNEL_CONFIG_TYPEHASH, ...cfgValues(c)]))))
}
// what the session key (payerAuthorizer) signs: a cumulative ceiling for one channel, never a per-call amount
// 会话钥匙签的是一条通道的累计上限，不是单次金额
export function x402VoucherDigest(chainId, settlement, channelId, maxClaimableAmount) {
  return typedDigest(domainOf(chainId, settlement), keccak_256(encodeParams(['bytes32', 'bytes32', 'uint128'], [VOUCHER_TYPEHASH, channelId, u128(maxClaimableAmount, 'maxClaimableAmount')])))
}
// `read(to, data)`: an eth_call returning hex. available = balance − totalClaimed − a pending withdrawal (never below 0)
export async function x402ChannelState(read, settlement, channelId) {
  const [c, p] = await Promise.all([read(settlement, selector('channels(bytes32)') + channelId.slice(2)), read(settlement, selector('pendingWithdrawals(bytes32)') + channelId.slice(2))])
  const [balance, totalClaimed] = decodeParams(['uint128', 'uint128'], c)
  const [amount, initiatedAt] = decodeParams(['uint128', 'uint40'], p)
  const unclaimed = balance - totalClaimed
  const pend = initiatedAt !== 0n ? amount : 0n
  return { channelId, balance, totalClaimed, unclaimed, pending: { amount, initiatedAt: Number(initiatedAt) }, available: unclaimed > pend ? unclaimed - pend : 0n }
}
// a service's terms by the CLIENT's rules: its withdrawDelay above maxWithdrawDelayS (default 48 h) is refused
export function x402Terms(t = {}, { container, maxWithdrawDelayS = X402_DEFAULT_MAX_WITHDRAW_DELAY_S } = {}) {
  if (!Number.isSafeInteger(maxWithdrawDelayS) || maxWithdrawDelayS < X402_MIN_WITHDRAW_DELAY_S) bad(`maxWithdrawDelayS must be whole seconds, at least ${X402_MIN_WITHDRAW_DELAY_S}`)
  const out = { settlement: addr(t.settlement ?? X402_SETTLEMENT, 'settlement'), receiver: addr(t.receiver, 'receiver'), receiverAuthorizer: addr(t.receiverAuthorizer, 'receiverAuthorizer'), token: addr(t.token, 'token'), withdrawDelay: t.withdrawDelay, salt: t.salt ?? ZERO32 }
  if (container !== undefined && !eqAddr(out.receiver, container)) bad(`the terms pay ${out.receiver}, not the service's container ${container}`, 'x402-receiver-mismatch')
  if (Number.isSafeInteger(out.withdrawDelay) && out.withdrawDelay > maxWithdrawDelayS) bad(`the service's withdrawDelay ${out.withdrawDelay} s is above this client's cap ${maxWithdrawDelayS} s (a withdrawal could take that long)`, 'x402-withdraw-delay-too-long')
  x402ChannelConfig({ payer: out.receiver, payerAuthorizer: out.receiver, ...out })   // the delay's range and the salt
  return out
}
// the signer of a wire voucher { type: 'voucher', channelConfig, voucher: { channelId, maxClaimableAmount, signature } } if it
// is the config's payerAuthorizer (low s, v 27/28) and the id the config's; else null
export function x402VoucherSigner(chainId, settlement, w) {
  try {
    const cfg = x402ChannelConfig(w.channelConfig)
    const id = x402ChannelId(chainId, settlement, cfg)
    if (typeof w.voucher?.channelId !== 'string' || w.voucher.channelId.toLowerCase() !== id.toLowerCase()) return null
    const who = recoverAddress(x402VoucherDigest(chainId, settlement, id, w.voucher.maxClaimableAmount), w.voucher.signature, { strictV: true })
    return eqAddr(who, cfg.payerAuthorizer) ? who : null
  } catch { return null }
}
