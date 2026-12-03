// 3.3: the check names the SDK core reads were moved verbatim out of the payment files into pay-facts-*.js, and the
// payment files re-export them: every name keeps its object (so `./agent`, the payment files and the core hold the very
// same function or constant), the payment files keep their export lists, and the core reads the moved names from
// pay-facts only. Network-free.
// 3.3：核心读取的检查类名字从付款文件原样移进 pay-facts-*.js，付款文件再转发：每个名字对象不变（`./agent`、付款文件与核心
// 拿到的是同一个函数或常量），付款文件的导出列表不变，核心只从 pay-facts 读这些名字。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as AGENT from '@tapeapi/sdk/agent'
import * as X402 from '../src/x402-batch.js'
import * as ENF from '../src/enforcement.js'
import * as PAY from '../src/agent-pay.js'
import * as FX from '../src/pay-facts-x402.js'
import * as FE from '../src/pay-facts-enforcement.js'
import * as FA from '../src/pay-facts-agent.js'
import { standardWorld } from './helpers/agent-chain.mjs'

const SINKS = [[FX, X402, 'x402-batch.js'], [FE, ENF, 'enforcement.js'], [FA, PAY, 'agent-pay.js']]

test('3.3 pay-facts: each moved name is the same object in its payment file, and in ./agent when ./agent has it', () => {
  let n = 0, pub = 0
  for (const [facts, pay, file] of SINKS) {
    for (const k of Object.keys(facts)) {
      if (k === 'PAY_INTERNALS') { assert.equal(k in pay, false, 'PAY_INTERNALS stays internal'); continue }
      assert.ok(k in pay, `${file} still exports ${k}`)
      assert.equal(pay[k], facts[k], `${file} ${k}`)
      n++
      if (k in AGENT) { assert.equal(AGENT[k], facts[k], `./agent ${k}`); pub++ }
    }
  }
  assert.equal(n, 12 + 2 + 13)
  assert.equal(pub, 12 + 2 + 10)
})

test('3.3 pay-facts: the moved names keep working through ./agent (enforcement backends, the payment kit WeakMap)', () => {
  assert.ok(AGENT.ENFORCEMENTS.includes(AGENT.ENFORCEMENT_X402_BATCH))
  for (const name of AGENT.ENFORCEMENTS) assert.equal(AGENT.enforcementBackend(name), FE.enforcementBackend(name), name)
  assert.ok(AGENT.enforcementBackend(AGENT.ENFORCEMENT_X402_BATCH))
  assert.equal(AGENT.enforcementBackend('no-such-backend'), null)
  // a payment kit made by ./agent is known to the WeakMap the core reads from pay-facts / ./agent 造的付款工具在核心读取的 WeakMap 里
  const kit = AGENT.createPaymentKit(standardWorld().api())
  assert.ok(FA.paymentKitInternals(kit))
  assert.equal(FA.paymentKitInternals({}), null)
})

test('3.3 pay-facts: the three core modules read the moved names from pay-facts, not from a payment file', () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
  for (const f of ['agent-verify.js', 'review-verify.js', 'index.js']) {
    assert.doesNotMatch(src(f), /^import[^\n]*from '\.\/(agent-pay|agent-vault|x402-batch|usd-pricing|enforcement)\.js'/m, f)
  }
  assert.match(src('agent-verify.js'), /from '\.\/pay-facts-x402\.js'/)
  assert.match(src('agent-verify.js'), /from '\.\/pay-facts-enforcement\.js'/)
  assert.match(src('agent-verify.js'), /from '\.\/pay-facts-agent\.js'/)
  assert.match(src('review-verify.js'), /from '\.\/pay-facts-agent\.js'/)
})
