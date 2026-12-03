// @tapeapi/verify in a browser: the whole import closure, @noble included, read statically by scripts/closure.mjs, has no
// `node:` specifier, no dynamic import( or require(, and no free Buffer or process. The finder itself is checked on
// known inputs, so a pass here is not a finder that sees nothing. Network-free.
// 浏览器里的 @tapeapi/verify：整个导入闭包（含 @noble）由 scripts/closure.mjs 静态读取，没有 `node:` 说明符、没有动态 import( 或
// require(、没有自由的 Buffer 或 process。查找器本身也用已知输入核对过，所以这里全过不等于查找器什么都看不见。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { closure, bareSpecifiers, findNodeOnly, tokenize, resolveBrowser, PKG } from '../scripts/closure.mjs'

const files = closure()

test('the closure is verify/src plus the @noble files they reach, and nothing in it ties it to Node', () => {
  const names = files.map((f) => f.name)
  assert.deepEqual(names.filter((n) => n.startsWith('@tapeapi/')).sort(), ['abi.js', 'canon.js', 'errors.js', 'index.js', 'sig.js'].map((f) => `@tapeapi/verify:src/${f}`))
  for (const n of names) assert.match(n, /^@tapeapi\/verify:src\/|^@noble\/(hashes|curves):esm\//, n)
  assert.equal(new Set(files.map((f) => f.pkg)).size, 3, 'verify, @noble/hashes, @noble/curves')
  for (const f of files) assert.deepEqual(f.findings, [], f.name)
})

test('the bare specifiers resolve to ESM files under the browser conditions; Node\'s own resolution would pick cryptoNode.js', () => {
  const bare = bareSpecifiers(files)
  assert.ok(bare.size >= 3)
  for (const [spec, file] of bare) assert.match(spec, /^@noble\/(hashes|curves)\//, spec)
  const crypto = bare.get('@noble/hashes/crypto')
  assert.ok(crypto, '@noble/hashes/utils reaches @noble/hashes/crypto')
  assert.match(crypto, /esm[\\/]crypto\.js$/)
  // What Node itself loads for the same specifier (the `node` condition) imports node:crypto: the reason the walk does
  // not use Node's resolver. / Node 自己对同一说明符加载的文件导入 node:crypto：这就是遍历不用 Node 解析器的原因。
  const nodeFile = fileURLToPath(import.meta.resolve('@noble/hashes/crypto'))
  assert.match(nodeFile, /cryptoNode\.js$/)
  assert.deepEqual(findNodeOnly(readFileSync(nodeFile, 'utf8')), ["string 'node:crypto'"])
  assert.equal(resolveBrowser('@noble/hashes/crypto', PKG).file, crypto)
})

test('the finder: free Buffer and process (also inside a template\'s ${...}), globalThis.process, node: strings, import( and require( are found; properties, keys, methods, comments, strings, template text and regexes are not', () => {
  const found = {
    "const b = Buffer.from('x')": ['free Buffer'],
    "if (typeof process !== 'undefined') x()": ['free process'],
    'const env = globalThis.process.env': ['globalThis.process'],
    'const B = self.Buffer': ['self.Buffer'],
    "import * as nc from 'node:crypto'": ["string 'node:crypto'"],
    "const m = await import('x')": ['dynamic import('],
    "const fs = require('fs')": ['require('],
    "const k = 'process'": ["string 'process'"],
    'const e = `${process.env.X}`': ['free process'],
    'const n = `a ${`b ${Buffer.from(x)}`} c`': ['free Buffer'],
  }
  for (const [src, want] of Object.entries(found)) assert.deepEqual(findNodeOnly(src), want, src)
  const clean = [
    'class H { process(view, offset) { this.process(view, 0) } }',
    'const o = { process: 1, Buffer: 2 }',
    '// Buffer and process in a comment\n/* process.env */ const x = 1',
    "const s = 'a Buffer is a Uint8Array'",
    'const t = `process ${1} and ${{ a: 1 }.a} Buffer`',
    'const r = /process|Buffer/.test(s)',
    'x.Buffer; y?.process',
  ]
  for (const src of clean) assert.deepEqual(findNodeOnly(src), [], src)
})

test('the tokenizer reads every closure file to its end: each top-level export is seen as a token', () => {
  for (const f of files) {
    const src = f.content.toString('utf8')
    const exports = tokenize(src).filter((t) => t.type === 'ident' && t.value === 'export').length
    assert.equal(exports, (src.match(/^export\b/gm) ?? []).length, f.name)
  }
})
