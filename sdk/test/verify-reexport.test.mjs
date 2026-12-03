// 3.2: the SDK's canon, abi and sig entries re-export @tapeapi/verify. Each name verify exports is the very same value in
// the SDK (===), TapeAPIError is one class (instanceof holds across the two packages), and the SDK takes verify at its
// exact version. What the SDK exports by name is pinned separately (scripts/sdk-surface.test.mjs). Network-free.
// 3.2：SDK 的 canon、abi、sig 入口转发 @tapeapi/verify。verify 导出的每个名字在 SDK 里是同一个值（===），TapeAPIError 是同一个类
// （跨两个包 instanceof 都成立），SDK 按精确版本依赖 verify。SDK 按名字导出什么另由 scripts/sdk-surface.test.mjs 钉住。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as V from '@tapeapi/verify'
import * as root from '@tapeapi/sdk'
import * as canon from '@tapeapi/sdk/canon'
import * as abi from '@tapeapi/sdk/abi'
import * as sig from '@tapeapi/sdk/sig'

const sdkPkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const verifyPkg = JSON.parse(readFileSync(new URL('../../verify/package.json', import.meta.url), 'utf8'))

test('every name of @tapeapi/verify is the same value in the SDK entry that carries it', () => {
  const home = { TapeAPIError: [root] }
  for (const n of Object.keys(canon)) home[n] = [canon]
  for (const n of Object.keys(abi)) (home[n] ??= []).push(abi)
  for (const n of Object.keys(sig)) (home[n] ??= []).push(sig)
  for (const n of Object.keys(V)) {
    assert.ok(home[n]?.length, `${n} is exported by an SDK entry`)
    for (const m of home[n]) assert.equal(m[n], V[n], `${n} is the same value`)
  }
  for (const n of ['canonicalJSON', 'safeParseJSON']) assert.equal(root[n], V[n], `root ${n}`)
  assert.equal(root.abi.keccak256, V.keccak256)
  assert.equal(root.sig.recoverAddress, V.recoverAddress)
})

test('TapeAPIError is one class: an SDK error is a verify TapeAPIError and the other way round', () => {
  assert.equal(root.TapeAPIError, V.TapeAPIError)
  let e1, e2
  try { root.createTapeAPI({ conform: 'x' }) } catch (e) { e1 = e }
  try { V.hexToBytes('0xzz') } catch (e) { e2 = e }
  assert.ok(e1 instanceof V.TapeAPIError)
  assert.ok(e2 instanceof root.TapeAPIError)
  assert.equal(e2.code, 'ABI_INVALID')
})

test('the SDK depends on @tapeapi/verify at its exact version, beside the same @noble pins', () => {
  assert.equal(sdkPkg.dependencies['@tapeapi/verify'], verifyPkg.version)
  for (const n of Object.keys(verifyPkg.dependencies)) assert.equal(verifyPkg.dependencies[n], sdkPkg.dependencies[n], n)
})
