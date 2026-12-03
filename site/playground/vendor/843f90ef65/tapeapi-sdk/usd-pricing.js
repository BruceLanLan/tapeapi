// @experimental Prices in US dollars, paid in BEM: the TAP draft "Payment Vouchers for Container Services"
// (TapeOutProtocol/TAPs#52, discussion #38). Experimental since 2.0: every name here may change with the TAP.
// A manifest without the top-level member `usdPricing` never reaches this module, so 1.8.1 behaviour is unchanged
// (server/test/payment-golden.test.mjs).
// @experimental 美元报价、BEM 结算：TAP 草稿 "Payment Vouchers for Container Services"（TAPs#52，讨论 #38）。2.0 起为实验性，
// 名字都可能随 TAP 改变。不带顶层成员 `usdPricing` 的清单不会走到这里，1.8.1 的行为不变。
//
//   §4.1 validateUsdPricing        manifest member `usdPricing`
//   §4.3 convertUsd                charge = min(ceil(U·10^18 / R), P), capped = converted > P, exact integers only
//   §4.4 validateQuote             { rate, asOf, validUntil }
//   §4.5 readReferenceRates        `observe([window, 0])` on the pools the manifest names, at one pinned block
//   §6   BAD_VOUCHER_REASONS       the nine values of error.data.reason
//   §7   chargeRecord / checkChargeRecord
import { TapeAPIError } from './errors.js'
import { isAddress, checksumAddress } from './abi.js'
// 3.3: the US dollar quote checks call() uses live in usd-quote.js (moved there verbatim); imported and
// re-exported here, the same objects / call() 用的美元报价核验在 usd-quote.js（原样移去）；这里导入并转发，对象相同
import { BEM_ADDRESS, DEFAULT_USD_TOKENS, BAD_VOUCHER_REASONS, USD_PRICE_RE, RATE_RE, BASE_UNIT_RE, AMOUNT_RE, TOLERANCE_BPS, MAX_QUOTE_S, TWAP_WINDOW_S, parseUsdPrice, parseRate, formatAmount8, amountValue, convertUsd, validateUsdPricing, usdPricingOf, validateQuote, encodeObserve, decodeObserve, meanTick, rateFromTick, median, quotePasses, readReferenceRates, checkChargeRecord, normaliseV } from './usd-quote.js'
export { BEM_ADDRESS, DEFAULT_USD_TOKENS, BAD_VOUCHER_REASONS, USD_PRICE_RE, RATE_RE, BASE_UNIT_RE, AMOUNT_RE, TOLERANCE_BPS, MAX_QUOTE_S, TWAP_WINDOW_S, parseUsdPrice, parseRate, formatAmount8, amountValue, convertUsd, validateUsdPricing, usdPricingOf, validateQuote, encodeObserve, decodeObserve, meanTick, rateFromTick, median, quotePasses, readReferenceRates, checkChargeRecord, normaliseV }

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** @experimental The settlement chain (draft §2.1): BEM exists only on BNB Smart Chain. */
export const SETTLEMENT_CHAIN_ID = 56
export const MAX_UINT256 = (1n << 256n) - 1n

// A decimal string of the draft's forms to an integer number of 10^-d units, or null. / 十进制字符串 → 10^-d 单位的整数。
function units(s, re, d) {
  if (typeof s !== 'string' || !re.test(s)) return null
  const [i, f = ''] = s.split('.')
  return BigInt(i) * 10n ** BigInt(d) + BigInt((f + '0'.repeat(d)).slice(0, d) || '0')
}
/** @experimental { currency, amount } with exactly these two members in this order (§1). */
export function amountObject(n, currency = 'BEM') { return { currency, amount: formatAmount8(n) } }

/** @experimental A float rate written as a rate string of §4.4: the shortest decimal that reads back as the same number,
 *  cut (not rounded) to 18 fraction digits; never zero. / 浮点汇率写成 §4.4 的字符串：最短往返十进制，截到 18 位小数，不为零。 */
export function formatRate(x) {
  if (!(Number.isFinite(x) && x > 0) || x >= 1e21) throw new TapeAPIError('INVALID_ARGUMENT', 'a rate is a positive finite number')
  let s = String(x)
  if (/e/i.test(s)) s = x.toFixed(20)
  const [i, f = ''] = s.split('.')
  s = (f ? `${i}.${f.slice(0, 18)}` : i).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  if (units(s, RATE_RE, 18) === 0n) throw new TapeAPIError('INVALID_ARGUMENT', 'the rate rounds to zero at 18 fraction digits')
  return s
}

// ---------- §7 charge record ----------
/** @experimental §7. The member `charge` of a priced result. `quote` and `usd` only for a USD-priced method:
 *  usd = { priceUSD, rate, rateAsOf, capped }. */
export function chargeRecord({ consumer, cumulative, amount, usd, quote }) {
  const rec = { consumer: checksumAddress(consumer), cumulative: BigInt(cumulative).toString(), amount: amountObject(amount, 'BEM') }
  if (usd) {
    rec.price = amountObject(parseUsdPrice(usd.priceUSD), 'USD')
    rec.rate = usd.rate
    rec.rateAsOf = usd.rateAsOf
    if (usd.capped) rec.capped = true
    rec.quote = quote
  }
  return rec
}

/** @experimental The wire form of §3.2 as a provider checks it (item 1, `malformed`); rate is checked separately. */
export function voucherWireProblem(v) {
  if (!isPlain(v)) return 'voucher is not an object'
  if (!isAddress(v.consumer) || !isAddress(v.provider)) return 'consumer and provider must be 0x and 40 hex digits'
  if (typeof v.cumulative !== 'string' || !BASE_UNIT_RE.test(v.cumulative) || BigInt(v.cumulative) > MAX_UINT256) return 'cumulative must be a base-unit string (no sign, fraction or leading zeros) of at most 2^256 − 1'
  if (!Number.isSafeInteger(v.expires) || v.expires < 0) return 'expires must be an integer from 0 to 2^53 − 1'
  if (typeof v.sig !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(v.sig)) return 'sig must be 0x and 130 hex digits'
  if (v.signer !== undefined && !isAddress(v.signer)) return 'signer, when present, must be 0x and 40 hex digits'
  if (v.rate !== undefined && typeof v.rate !== 'string') return 'rate, when present, must be a string'
  return null
}
