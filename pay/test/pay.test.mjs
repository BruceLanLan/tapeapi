// @tapeapi/pay 0.1.0: the export list (derived from the SDK's ./agent entry, not typed again), every name the very
// object the SDK exports, usdPricing a module namespace, the source only static re-exports from @tapeapi/sdk, and the
// dependencies. Network-free.
// @tapeapi/pay 0.1.0：导出名单（从 SDK 的 ./agent 入口推出，不另抄一份）、每个名字都是 SDK 导出的同一个对象、usdPricing 是模块命名空间、
// 源码只有从 @tapeapi/sdk 的静态 re-export，以及依赖。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as P from '@tapeapi/pay'
import * as A from '@tapeapi/sdk/agent'
import * as S from '@tapeapi/sdk'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(PKG, '..')
const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))

// The names sdk/src/agent-public.js re-exports from each payment file (INVENTORY §7.1: 44 + 13 + 2 + 23).
// sdk/src/agent-public.js 从每个付费文件转发的名字（INVENTORY §7.1：44 + 13 + 2 + 23）。
const PAYMENT_FILES = { 'agent-pay': 44, 'agent-vault': 13, enforcement: 2, 'x402-batch': 23 }
const fromAgentPublic = () => {
  const text = readFileSync(join(ROOT, 'sdk/src/agent-public.js'), 'utf8')
  const by = {}
  for (const m of text.matchAll(/export \{([^}]*)\} from '\.\/([a-z0-9-]+)\.js'/g)) by[m[2]] = m[1].split(',').map((s) => s.trim()).filter(Boolean)
  return by
}

test('pay 0.1.0 exports exactly the payment names of ./agent (82) and usdPricing, and nothing else', () => {
  const by = fromAgentPublic()
  for (const [f, n] of Object.entries(PAYMENT_FILES)) assert.equal(by[f]?.length, n, `${f}: ${n} names in sdk/src/agent-public.js`)
  const want = [...Object.keys(PAYMENT_FILES).flatMap((f) => by[f]), 'usdPricing'].sort()
  assert.equal(want.length, 83)
  assert.deepEqual(Object.keys(P).sort(), want)
  // Not here: the other ./agent names (signing, verifying, manifest, budget), and the internals ./agent does not export.
  // 不在这里：./agent 的其余名字（签名、核验、清单、预算），以及 ./agent 不导出的内部名字。
  for (const f of ['agent-sig', 'agent-verify', 'manifest', 'budget']) for (const n of by[f]) assert.equal(n in P, false, `${f} ${n}`)
  for (const n of ['paymentKitInternals', 'mandateChannelsElsewhere', 'requireHistory', 'createBudget', 'createAgentKit', 'FUNDING_PATHS', 'signMandate']) assert.equal(n in P, false, n)
})

test('every pay export is the SDK\'s own object (===), and the SDK still exports each name where it did', () => {
  for (const n of Object.keys(P)) {
    if (n === 'usdPricing') { assert.equal(P.usdPricing, S.usdPricing); continue }
    assert.ok(n in A, `@tapeapi/sdk/agent still exports ${n}`)
    assert.equal(P[n], A[n], n)
  }
  // Shared objects stay shared: ESCROW_PLAN_PATHS is the SDK's FUNDING_PATHS. / 共享对象仍然共享。
  assert.equal(P.ESCROW_PLAN_PATHS, A.FUNDING_PATHS)
})

test('usdPricing is a module namespace, the same one as the SDK root\'s', () => {
  assert.equal(Object.prototype.toString.call(P.usdPricing), '[object Module]')
  assert.equal(Object.isExtensible(P.usdPricing), false)
  assert.equal(P.usdPricing, S.usdPricing)
  assert.deepEqual(Object.keys(P.usdPricing), Object.keys(S.usdPricing))
  assert.ok(Object.keys(P.usdPricing).length > 0)
})

test('an error thrown through pay is the SDK\'s TapeAPIError (instanceof holds)', () => {
  let err
  try { P.keyVaultParse('not a key vault') } catch (e) { err = e }
  assert.ok(err, 'keyVaultParse throws on garbage')
  assert.ok(err instanceof S.TapeAPIError, `${err?.name}: ${err?.message}`)
})

test('the source is static re-exports from @tapeapi/sdk only: no import, no code, no dynamic import', () => {
  for (const f of ['src/index.js', 'types/index.d.ts']) {
    const text = readFileSync(join(PKG, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const statements = text.split(/(?<=['"])\s*\n/).map((s) => s.trim()).filter(Boolean)
    assert.ok(statements.length >= 5, f)
    for (const s of statements) assert.match(s, /^export \{[^}]*\} from '@tapeapi\/sdk(\/agent)?'$/, `${f}: ${s.slice(0, 80)}`)
  }
})

test('package.json: 0.1.0, depends on @tapeapi/sdk alone, by the same range as the server', () => {
  const server = JSON.parse(readFileSync(join(ROOT, 'server/package.json'), 'utf8'))
  assert.equal(pkg.name, '@tapeapi/pay')
  assert.equal(pkg.version, '0.1.0')
  assert.deepEqual(Object.keys(pkg.dependencies), ['@tapeapi/sdk'])
  assert.equal(pkg.dependencies['@tapeapi/sdk'], server.dependencies['@tapeapi/sdk'])
  assert.equal(pkg.peerDependencies, undefined)
  assert.deepEqual(Object.keys(pkg.exports), ['.', './package.json'])
})
