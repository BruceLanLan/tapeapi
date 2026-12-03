// The browser example run in Node, on the same code and the same files: the import map is read out of index.html and
// installed as the module resolver (module.registerHooks), so check.mjs, verify/src and @noble load exactly as the page
// loads them, and a bare specifier the map does not list fails here as it would in a browser. Also checks that the map
// lists exactly the closure's bare specifiers (verify/scripts/closure.mjs) and that the vector is still the one in
// spec/vectors. Network-free.
// 在 Node 里运行浏览器示例，代码和文件都相同：从 index.html 读出 import map，装成模块解析器（module.registerHooks），于是 check.mjs、
// verify/src 和 @noble 的加载方式与页面完全一致；表里没有的裸说明符在这里也会失败，和浏览器一样。另外核对这张表恰好列出闭包的裸说明符
// （verify/scripts/closure.mjs），以及向量仍与 spec/vectors 里的相同。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, realpathSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join } from 'node:path'
import * as nodeModule from 'node:module'
import { closure, bareSpecifiers, ENTRY } from '../../verify/scripts/closure.mjs'
import { VECTOR } from './vector.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = join(HERE, '../..')
const HTML = join(HERE, 'index.html')
const html = readFileSync(HTML, 'utf8')
const map = JSON.parse(html.match(/<script type="importmap">([^]*?)<\/script>/)[1])
const files = closure()
const real = (p) => realpathSync(p)

test('the vector is cases[0] of spec/vectors/tapi-20-delegation.json, without the test key', () => {
  const src = JSON.parse(readFileSync(join(ROOT, 'spec/vectors/tapi-20-delegation.json'), 'utf8'))
  const { comment, ...domain } = src.domain
  assert.deepEqual(VECTOR.domain, domain)
  assert.equal(VECTOR.holderAddress, src.holderAddress)
  assert.deepEqual(VECTOR.case, src.cases[0])
  assert.ok(!JSON.stringify(VECTOR).includes(src.holderKey.slice(2)), 'no private key in the example')
})

test('the import map lists exactly @tapeapi/verify and the closure\'s bare specifiers, each at the file a browser loads', () => {
  assert.deepEqual(Object.keys(map), ['imports'], 'no scopes')
  const bare = bareSpecifiers(files)
  assert.deepEqual(Object.keys(map.imports).sort(), ['@tapeapi/verify', ...bare.keys()].sort())
  const at = (target) => fileURLToPath(new URL(target, pathToFileURL(HTML)))
  assert.equal(at(map.imports['@tapeapi/verify']), ENTRY)
  for (const [spec, file] of bare) {
    assert.ok(existsSync(at(map.imports[spec])), `${spec} -> ${map.imports[spec]} exists`)
    assert.equal(real(at(map.imports[spec])), real(file), spec)
    assert.match(map.imports[spec], /^\.\.\/\.\.\//, `${spec}: a relative path, no CDN`)
  }
  // The page's own module script imports only the two local files. / 页面自己的模块脚本只导入两个本地文件。
  const inline = html.match(/<script type="module">([^]*?)<\/script>/)[1]
  assert.deepEqual([...inline.matchAll(/from\s*'([^']+)'/g)].map((m) => m[1]), ['./check.mjs', './vector.mjs'])
})

test('check.mjs, loaded through the page\'s import map, matches the vector', { skip: typeof nodeModule.registerHooks !== 'function' && 'module.registerHooks needs Node 22.15 or later' }, async () => {
  const scope = [HERE, join(ROOT, 'verify/src'), join(ROOT, 'node_modules/@noble')].map((d) => pathToFileURL(real(d)).href + '/')
  const inScope = (url) => !!url && scope.some((s) => url.startsWith(s))
  const loaded = new Set()
  const base = pathToFileURL(HTML)
  nodeModule.registerHooks({
    resolve(spec, context, next) {
      if (!inScope(context.parentURL)) return next(spec, context)
      if (spec.startsWith('node:')) throw new Error(`${context.parentURL} imports ${spec}: a browser has no such module`)
      let r
      if (spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('file:')) r = next(spec, context)
      else if (Object.hasOwn(map.imports, spec)) r = { url: pathToFileURL(real(fileURLToPath(new URL(map.imports[spec], base)))).href, shortCircuit: true }
      else throw new Error(`${spec} (from ${context.parentURL}) is not in the page's import map`)
      loaded.add(r.url)
      return r
    },
  })
  const { checkDelegation } = await import(new URL('./check.mjs', import.meta.url).href)
  const r = checkDelegation()
  assert.equal(r.digest, VECTOR.case.digest)
  assert.equal(r.digestMatchesVector, true)
  assert.equal(r.recovered, VECTOR.case.recoversTo)
  assert.equal(r.signedByHolder, true)
  assert.equal(r.tampered.signedByHolder, false)
  assert.notEqual(r.tampered.digest, VECTOR.case.digest)
  assert.deepEqual(r.cutSignature, { thrown: true, isTapeAPIError: true, code: 'BAD_SIGNATURE' })
  // What was loaded under the map is the closure scripts/closure.mjs reads, plus check.mjs and the vector.
  // 经由这张表加载的正是 scripts/closure.mjs 读出的闭包，再加上 check.mjs 和向量。
  const want = [...files.map((f) => pathToFileURL(real(f.file)).href), ...['check.mjs', 'vector.mjs'].map((f) => pathToFileURL(real(join(HERE, f))).href)].sort()
  assert.deepEqual([...loaded].sort(), want)
})
