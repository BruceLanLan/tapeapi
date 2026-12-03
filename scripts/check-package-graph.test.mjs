// scripts/check-package-graph.mjs: this checkout's @tapeapi graph has no cycle, @tapeapi/pay depends on @tapeapi/sdk
// alone, and no SDK file imports @tapeapi/pay; the checks catch a cycle, an undeclared import and an SDK file that
// imports pay, on fake checkouts. No network.
// check-package-graph.mjs：本检出的 @tapeapi 依赖图没有环，@tapeapi/pay 只依赖 @tapeapi/sdk，SDK 的任何文件都不 import @tapeapi/pay；
// 在假检出上，环、未声明的 import、SDK import pay 都能被查出。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { checkGraph, findCycle, sourceImports, packagesOf, ROOT } from './check-package-graph.mjs'

test('this checkout: no cycle, every @tapeapi import declared, pay -> sdk only, no SDK file imports pay', () => {
  const { graph, cycle, problems } = checkGraph(ROOT)
  assert.deepEqual(problems, [])
  assert.equal(cycle, null)
  assert.deepEqual(graph['@tapeapi/pay'], ['@tapeapi/sdk'])
  assert.deepEqual(graph['@tapeapi/sdk'], ['@tapeapi/verify'])
  assert.deepEqual(graph['@tapeapi/verify'], [])
  for (const [n, deps] of Object.entries(graph)) assert.ok(!deps.includes('@tapeapi/pay'), `${n} depends on pay`)
  // The source scan sees real imports (so an empty scan cannot pass for a clean one). / 源码扫描确实读到了 import。
  const sdk = sourceImports(ROOT, 'sdk')
  assert.ok(sdk.some((i) => i.pkg === '@tapeapi/verify' && i.file.startsWith('sdk/src/')), 'the SDK imports @tapeapi/verify')
  assert.ok(sdk.some((i) => i.pkg === '@tapeapi/passport' && i.file === 'sdk/bin/tapeapi-doctor.js'), 'the optional passport import is seen')
  assert.deepEqual(sdk.filter((i) => i.pkg === '@tapeapi/pay'), [])
  assert.deepEqual([...new Set(sourceImports(ROOT, 'pay').map((i) => i.pkg))], ['@tapeapi/sdk'])
  assert.ok(Object.keys(packagesOf(ROOT)).length >= 7)
})

test('findCycle: finds a cycle and returns null on a DAG', () => {
  assert.equal(findCycle({ a: ['b'], b: ['c'], c: [] }), null)
  assert.deepEqual(findCycle({ a: ['b'], b: ['c'], c: ['a'] }), ['a', 'b', 'c', 'a'])
  assert.deepEqual(findCycle({ x: [], s: ['p'], p: ['s'] }), ['p', 's', 'p'])
  assert.deepEqual(findCycle({ a: ['a'] }), ['a', 'a'])
})

// A fake checkout: sdk -> verify, pay -> sdk, with sources. / 假检出：sdk -> verify，pay -> sdk，带源码。
function fake({ sdkDeps = { '@tapeapi/verify': '0.1.0' }, payDeps = { '@tapeapi/sdk': '^3.0.1' }, sdkSrc = "export { a } from '@tapeapi/verify'\n", paySrc = "export { b } from '@tapeapi/sdk/agent'\n" } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tapeapi-graph-'))
  const pkg = (dir, deps, src) => {
    mkdirSync(join(root, dir, 'src'), { recursive: true })
    writeFileSync(join(root, dir, 'package.json'), JSON.stringify({ name: `@tapeapi/${dir}`, dependencies: deps }))
    writeFileSync(join(root, dir, 'src', 'index.js'), src)
  }
  pkg('verify', {}, 'export const a = 1\n')
  pkg('sdk', sdkDeps, sdkSrc)
  pkg('pay', payDeps, paySrc)
  return root
}

test('checkGraph on fake checkouts: clean; a package.json cycle; an SDK file importing pay; pay with another dependency; an undeclared import', () => {
  const cases = [
    [{}, []],
    [{ sdkDeps: { '@tapeapi/verify': '0.1.0', '@tapeapi/pay': '0.1.0' } }, [/cycle: @tapeapi\/pay -> @tapeapi\/sdk -> @tapeapi\/pay/, /@tapeapi\/sdk depends on @tapeapi\/pay/]],
    [{ sdkSrc: "export { a } from '@tapeapi/verify'\n// import x from '@tapeapi/pay' (a comment does not count)\nconst m = await import('@tapeapi/pay')\n" }, [/sdk\/src\/index\.js imports @tapeapi\/pay, which @tapeapi\/sdk does not declare/, /sdk\/src\/index\.js imports @tapeapi\/pay \(the SDK must not\)/]],
    [{ payDeps: { '@tapeapi/sdk': '^3.0.1', '@tapeapi/verify': '0.1.0' } }, [/@tapeapi\/pay must depend on @tapeapi\/sdk only/, /no dependency but @tapeapi\/sdk/]],
    [{ paySrc: "export { b } from '@tapeapi/sdk/agent'\nexport { c } from '@tapeapi/verify'\n" }, [/pay\/src\/index\.js imports @tapeapi\/verify, which @tapeapi\/pay does not declare/]],
  ]
  for (const [opts, want] of cases) {
    const root = fake(opts)
    try {
      const { problems } = checkGraph(root)
      assert.equal(problems.length, want.length, `${JSON.stringify(opts)}: ${JSON.stringify(problems)}`)
      for (const re of want) assert.ok(problems.some((p) => re.test(p)), `${re} in ${JSON.stringify(problems)}`)
    } finally { rmSync(root, { recursive: true, force: true }) }
  }
})
