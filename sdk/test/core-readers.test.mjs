// 3.3: the TapeSend inbox reader and the US dollar quote checks were moved verbatim out of the payment files
// into the core modules inbox-reader.js and usd-quote.js, and the payment files re-export them. Every moved name keeps its
// object (agent-pay.js, `./agent`, usd-pricing.js, the root's `usdPricing` and @tapeapi/pay's `usdPricing` hold the very
// same function or constant), the `usdPricing` namespace keeps its names, and the core modules that use them read them
// from the core, not from a payment file. Network-free.
// 收件箱读取器与美元报价核验从付款文件原样移进核心模块 inbox-reader.js、usd-quote.js，付款文件再转发：每个名字对象不变，
// `usdPricing` 命名空间的名字不变，用到它们的核心模块从核心读取，不经付款文件。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as AGENT from '@tapeapi/sdk/agent'
import { usdPricing as ROOT_USD } from '@tapeapi/sdk'
import { usdPricing as PAY_USD } from '@tapeapi/pay'
import * as PAY from '../src/agent-pay.js'
import * as UP from '../src/usd-pricing.js'
import * as IR from '../src/inbox-reader.js'
import * as UQ from '../src/usd-quote.js'
import { paymentKitInternals } from '../src/pay-facts-agent.js'
import { standardWorld } from './helpers/agent-chain.mjs'

// the usdPricing namespace before and after the move (30f5357c) / 移动前后的 usdPricing 命名空间
const USD_PRICING_NAMES = ['AMOUNT_RE', 'BAD_VOUCHER_REASONS', 'BASE_UNIT_RE', 'BEM_ADDRESS', 'DEFAULT_USD_TOKENS', 'MAX_QUOTE_S', 'MAX_UINT256', 'RATE_RE', 'SETTLEMENT_CHAIN_ID', 'TOLERANCE_BPS', 'TWAP_WINDOW_S', 'USD_PRICE_RE', 'amountObject', 'amountValue', 'chargeRecord', 'checkChargeRecord', 'convertUsd', 'decodeObserve', 'encodeObserve', 'formatAmount8', 'formatRate', 'meanTick', 'median', 'normaliseV', 'parseRate', 'parseUsdPrice', 'quotePasses', 'rateFromTick', 'readReferenceRates', 'usdPricingOf', 'validateQuote', 'validateUsdPricing', 'voucherWireProblem']
// what call() reads (index.js USD_PRICING_USED) / call() 读取的名字
const CALL_USES = ['BAD_VOUCHER_REASONS', 'DEFAULT_USD_TOKENS', 'amountValue', 'checkChargeRecord', 'convertUsd', 'formatAmount8', 'normaliseV', 'parseUsdPrice', 'quotePasses', 'readReferenceRates', 'usdPricingOf', 'validateQuote']

test('3.3 usd-quote: the usdPricing namespace keeps its 33 names; the 27 moved are the same objects in usd-quote.js, usd-pricing.js, the root and @tapeapi/pay', () => {
  assert.deepEqual(Object.keys(UP).sort(), USD_PRICING_NAMES)
  assert.equal(ROOT_USD, PAY_USD)
  assert.deepEqual(Object.keys(ROOT_USD).sort(), USD_PRICING_NAMES)
  assert.equal(Object.keys(UQ).length, 27)
  for (const k of Object.keys(UQ)) {
    assert.ok(USD_PRICING_NAMES.includes(k), k)
    assert.equal(UP[k], UQ[k], `usd-pricing.js ${k}`)
    assert.equal(ROOT_USD[k], UQ[k], `root usdPricing ${k}`)
  }
  for (const k of CALL_USES) assert.ok(k in UQ, `call() reads ${k} from the core`)
  for (const k of USD_PRICING_NAMES) if (!(k in UQ)) assert.equal(ROOT_USD[k], UP[k], k)
})

test('3.3 inbox-reader: SENT_TOPIC, TRANSFER_TOPIC and PENDING_WINDOW_BLOCKS keep their values in agent-pay.js and ./agent; a payment kit registers the reader it uses', () => {
  assert.deepEqual(Object.keys(IR).sort(), ['PENDING_WINDOW_BLOCKS', 'SENT_TOPIC', 'TRANSFER_TOPIC', 'createInboxReader'])
  for (const k of ['SENT_TOPIC', 'TRANSFER_TOPIC', 'PENDING_WINDOW_BLOCKS']) { assert.equal(PAY[k], IR[k], k); assert.equal(AGENT[k], IR[k], k) }
  assert.equal('createInboxReader' in AGENT, false, 'the reader is not exported')
  assert.equal('createInboxReader' in PAY, false)
  const api = standardWorld().api()
  const P = paymentKitInternals(PAY.createPaymentKit(api))
  const R = IR.createInboxReader(api)
  assert.deepEqual(Object.keys(P).sort(), ['chainId', 'hub', 'inboxCount', 'inboxPage', 'isPending', 'sendingWallet', 'sentOf'])
  for (const k of Object.keys(P)) assert.equal(typeof R[k], typeof P[k], k)
  assert.equal(R.hub, P.hub); assert.equal(R.chainId, P.chainId)
})

test('3.3: createReviewKit and call() read the inbox reader and the quote checks from the core, and no core module imports either through a payment file', () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
  assert.match(src('review-verify.js'), /^import \{ createInboxReader \} from '\.\/inbox-reader\.js'$/m)
  assert.match(src('index.js'), /^import \* as CORE_USD_QUOTE from '\.\/usd-quote\.js'$/m)
  for (const f of ['inbox-reader.js', 'usd-quote.js']) assert.doesNotMatch(src(f), /from '\.\/(agent-pay|agent-vault|x402-batch|usd-pricing|enforcement|pay-compat)\.js'/, f)
})

test('inbox-reader: a client without rpcUrls, or with one operator, is refused in words that name no payment code, through the reader, the review kit and a payment kit', async () => {
  const { createTapeAPI } = await import('@tapeapi/sdk')
  const { createReviewKit } = await import('@tapeapi/sdk/review')
  const C = '0x' + '11'.repeat(20), E = '0x' + '00'.repeat(32)
  const NO_RPC = 'strict reads need the chain: create the client with rpcUrls'
  const ONE_OP = 'strict reads need nodes of at least two operators (strict agreement); a single-node client cannot make them'
  for (const [opts, message] of [[{}, NO_RPC], [{ rpcUrls: ['https://one.invalid'], allowSingleNode: true }, ONE_OP]]) {
    const api = createTapeAPI(opts)
    const refused = (e) => { assert.equal(e.code, 'INVALID_ARGUMENT'); assert.equal(e.message, message); assert.doesNotMatch(e.message, /payment/); return true }
    await assert.rejects(IR.createInboxReader(api).inboxCount(E), refused)
    await assert.rejects(createReviewKit(api, { clock: () => 1 }).readReviewMessages(C), refused)
    await assert.rejects(paymentKitInternals(PAY.createPaymentKit(api)).inboxCount(E), refused)
  }
})
