#!/usr/bin/env node
// The import closure of @tapeapi/verify as a browser loads it, read statically (nothing is imported or run):
//   - start at src/index.js and follow every static `import ... from` / `export ... from` / bare `import '...'`;
//   - resolve a bare specifier the way a browser build does: the package's `exports` with the conditions
//     browser > import > default, never `node` or `require` (Node's own resolver would pick @noble/hashes'
//     cryptoNode.js, which imports node:crypto and which a browser never loads), looking for node_modules upward from
//     the importing file, as Node does;
//   - in every file of the closure, find what would tie it to Node: a `node:` specifier, a dynamic `import(` or a
//     `require(`, or a free `Buffer` or `process`.
// "Free" is read on tokens, with comments, the insides of strings and regular expressions, and the text of templates
// left out (a template's ${...} parts are read as code): an identifier that is not a property (`x.process`), not an
// object key (`process:`) and not a method definition
// (`process(view, offset) {`, which @noble/hashes' SHA-2 classes have). `globalThis.process`, `self.Buffer` and the like
// count, and so does a string literal 'process', 'Buffer' or 'node:...'. The sizes are what the budget test locks:
// the unpacked size of the package (the files `npm pack` publishes: package.json plus the `files` entries) and the
// closure's bytes, raw and gzipped (the files concatenated in the order of their package-relative names, zlib's default
// level). `node verify/scripts/closure.mjs` prints the files, the findings and the sizes; exit code 1 when anything was
// found. Network-free. This folder is not in the package's `files`, so it is not published.
// 浏览器加载 @tapeapi/verify 时的导入闭包，静态读取（不导入、不运行任何文件）：从 src/index.js 出发，跟随每个静态 import/export from
// 和裸 import；裸说明符按浏览器构建的方式解析：包的 exports，条件顺序 browser > import > default，绝不用 node 或 require（Node 自己的
// 解析器会选中 @noble/hashes 的 cryptoNode.js，它导入 node:crypto，浏览器永远不加载它），node_modules 从导入方所在目录逐级向上找。
// 在闭包的每个文件里找把它绑到 Node 上的东西：`node:` 说明符、动态 `import(` 或 `require(`、自由的 `Buffer` 或 `process`。
// 「自由」按词法单元判断，注释、字符串和正则字面量的内部、模板的文字部分都不算（模板里的 ${...} 按代码读）：不是属性（`x.process`）、不是对象键（`process:`）、不是方法定义
// （`process(view, offset) {`，@noble/hashes 的 SHA-2 类里有）。`globalThis.process`、`self.Buffer` 之类算，字符串字面量
// 'process'、'Buffer'、'node:...' 也算。体积是预算测试锁定的数：包的解包大小（`npm pack` 发布的文件：package.json 加 `files` 各项），
// 以及闭包的字节数，未压缩和 gzip 后（各文件按包内相对名排序后拼接，zlib 默认级别）。`node verify/scripts/closure.mjs` 打印文件、发现
// 和体积；有发现时退出码为 1。不联网。本目录不在包的 `files` 里，不发布。
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

export const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
export const ENTRY = join(PKG, 'src', 'index.js')

// The 3.2-V figures (plan-4.0/BUILD-3.2-V-report.md §4) and the budget: each at most its baseline plus 10%.
// 3.2-V 报告 §4 的数字与预算：每项不超过基线加 10%。
export const BASELINE = { unpacked: 50668, closureRaw: 211904, closureGzip: 66452 }
export const BUDGET = Object.fromEntries(Object.entries(BASELINE).map(([k, v]) => [k, Math.floor(v * 1.1)]))

const pick = (t) => {
  if (typeof t === 'string') return t
  if (t && typeof t === 'object') for (const c of ['browser', 'import', 'default']) if (c in t) { const r = pick(t[c]); if (r) return r }
  return null
}
/** The package directory of `name`, looked for upward from `fromDir`. / 从 fromDir 逐级向上找包目录。 */
const findPackage = (name, fromDir) => {
  for (let d = fromDir; ; d = dirname(d)) {
    const p = join(d, 'node_modules', name)
    if (existsSync(join(p, 'package.json'))) return p
    if (dirname(d) === d) throw new Error(`cannot find ${name} from ${fromDir}`)
  }
}
/** A bare specifier to { pkg, dir, file } with browser conditions. / 按浏览器条件解析裸说明符。 */
export const resolveBrowser = (spec, fromDir) => {
  const parts = spec.split('/')
  const pkg = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
  const sub = '.' + spec.slice(pkg.length)
  const dir = findPackage(pkg, fromDir)
  const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const target = pj.exports ? pick(pj.exports[sub] ?? pj.exports[sub + '.js']) : (sub === '.' ? (pj.module || pj.main) : sub)
  if (!target) throw new Error(`${spec}: no browser target in ${pkg}'s exports`)
  return { pkg, dir, file: join(dir, target) }
}

// ── a small JavaScript tokenizer: enough to tell code from comments, strings, templates and regular expressions ──
// ── 小型 JavaScript 词法器：足以区分代码与注释、字符串、模板、正则字面量 ──
const PUNCT_BEFORE_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^', '=>', '&&', '||', '??', '==', '===', '!=', '!==', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<=', '>=', '...'])
const KEYWORD_BEFORE_REGEX = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'])
export const tokenize = (src) => {
  const out = []
  let i = 0
  const prev = () => out[out.length - 1]
  const regexAllowed = () => {
    const p = prev()
    if (!p) return true
    if (p.type === 'punct') return PUNCT_BEFORE_REGEX.has(p.value)
    if (p.type === 'ident') return KEYWORD_BEFORE_REGEX.has(p.value)
    return false
  }
  const readString = (q) => {
    let j = i + 1, s = ''
    while (j < src.length && src[j] !== q) { if (src[j] === '\\') { s += src[j + 1]; j += 2 } else s += src[j++] }
    i = j + 1
    return s
  }
  // A template's text is skipped; each ${...} in it is read as code, so `${process.env.X}` is seen.
  // 模板的文字部分跳过；其中每个 ${...} 按代码读取，所以 `${process.env.X}` 也看得见。
  const readTemplate = () => {
    out.push({ type: 'template' })
    let j = i + 1
    while (j < src.length && src[j] !== '`') {
      if (src[j] === '\\') { j += 2; continue }
      if (src[j] === '$' && src[j + 1] === '{') { i = j + 2; run(true); j = i; continue }
      j++
    }
    i = j + 1
  }
  const run = (inExpr) => {
    let depth = 0
    while (i < src.length) {
      const c = src[i]
      if (/\s/.test(c)) { i++; continue }
      if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue }
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue }
      if (c === '"' || c === "'") { out.push({ type: 'string', value: readString(c) }); continue }
      if (c === '`') { readTemplate(); continue }
      if (c === '/' && regexAllowed()) {
        let j = i + 1, cls = false
        while (j < src.length && (cls || src[j] !== '/')) { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++ }
        j++
        while (/[a-z]/i.test(src[j] ?? '')) j++
        i = j
        out.push({ type: 'regex' })
        continue
      }
      const id = /^[A-Za-z_$\u0080-\uffff][\w$\u0080-\uffff]*/.exec(src.slice(i, i + 200))
      if (id) { out.push({ type: 'ident', value: id[0] }); i += id[0].length; continue }
      const num = /^(?:0[xXbBoO][\da-fA-F_]+n?|\d[\d_]*(?:\.\d*)?(?:[eE][+-]?\d+)?n?|\.\d+)/.exec(src.slice(i, i + 100))
      if (num) { out.push({ type: 'number' }); i += num[0].length; continue }
      const p = /^(?:===|!==|\.\.\.|\*\*=|<<=|>>=|>>>|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\*\*|<<|>>|[{}()[\];,.<>+\-*/%&|^!~?:=@#])/.exec(src.slice(i, i + 4))
      if (!p) throw new Error(`cannot read the character ${JSON.stringify(c)} at ${i}`)
      i += p[0].length
      if (p[0] === '{') depth++
      if (p[0] === '}' && depth-- === 0 && inExpr) return   // the end of a template's ${...} / 模板 ${...} 的结束
      out.push({ type: 'punct', value: p[0] })
    }
  }
  run(false)
  return out
}

const NODE_ONLY = new Set(['Buffer', 'process'])
const GLOBAL_OBJECTS = new Set(['globalThis', 'global', 'self', 'window'])
/** What would tie one file to Node. / 一个文件里把它绑到 Node 上的东西。 */
export const findNodeOnly = (src) => {
  const t = tokenize(src)
  const found = []
  const closeParen = (k) => { let d = 0; for (let j = k; j < t.length; j++) { if (t[j].value === '(') d++; else if (t[j].value === ')' && --d === 0) return j } return -1 }
  for (let k = 0; k < t.length; k++) {
    const { type, value } = t[k]
    const before = t[k - 1], after = t[k + 1]
    if (type === 'string' && (NODE_ONLY.has(value) || value.startsWith('node:'))) found.push(`string '${value}'`)
    if (type !== 'ident') continue
    const isProperty = before?.type === 'punct' && (before.value === '.' || before.value === '?.')
    if (value === 'import' && after?.value === '(') found.push('dynamic import(')
    if (value === 'require' && !isProperty && after?.value === '(') found.push('require(')
    if (!NODE_ONLY.has(value)) continue
    if (isProperty) {
      if (t[k - 2]?.type === 'ident' && GLOBAL_OBJECTS.has(t[k - 2].value)) found.push(`${t[k - 2].value}.${value}`)
      continue
    }
    if (after?.value === ':' && (before?.value === '{' || before?.value === ',')) continue   // an object key / 对象键
    if (after?.value === '(' && t[closeParen(k + 1) + 1]?.value === '{' && (!before || ['{', '}', ';'].includes(before.value))) continue   // a method definition / 方法定义
    found.push(`free ${value}`)
  }
  return found
}

// Static import specifiers: `import ... from '...'`, `export ... from '...'`, `import '...'`. A dynamic import( is a
// finding of its own, above. / 静态导入说明符；动态 import( 由上面单独报告。
const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g
const stripComments = (s) => s.replace(/\/\*[^]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\])\/\/[^\n]*/g, '$1')

/**
 * The closure from `entry`: [{ file, name, pkg, bytes, specifiers: [{ spec, file }], findings }], in walk order.
 * `name` is the package and the path in it (`@noble/hashes:esm/sha3.js`, `@tapeapi/verify:src/index.js`).
 * 从 entry 出发的闭包，按遍历顺序；name 是包名加包内路径。
 */
export const closure = (entry = ENTRY) => {
  const seen = new Map()
  const queue = [{ file: entry, pkg: '@tapeapi/verify', dir: PKG }]
  while (queue.length) {
    const { file, pkg, dir } = queue.shift()
    if (seen.has(file)) continue
    const bytes = readFileSync(file)
    const src = bytes.toString('utf8')
    const specifiers = []
    for (const m of stripComments(src).matchAll(IMPORT_RE)) {
      const spec = m[1] || m[2]
      if (spec.startsWith('node:')) { specifiers.push({ spec, file: null }); continue }
      const next = spec.startsWith('.') ? { file: join(dirname(file), spec), pkg, dir } : resolveBrowser(spec, dirname(file))
      specifiers.push({ spec, file: next.file })
      queue.push(next)
    }
    const findings = findNodeOnly(src)
    for (const s of specifiers) if (s.spec.startsWith('node:')) findings.push(`imports ${s.spec}`)
    seen.set(file, { file, name: `${pkg}:${relative(dir, file).split(sep).join('/')}`, pkg, bytes: bytes.length, specifiers, findings, content: bytes })
  }
  return [...seen.values()]
}

/** Every bare specifier the closure uses, with the file a browser loads for it. / 闭包用到的每个裸说明符及浏览器加载的文件。 */
export const bareSpecifiers = (files = closure()) => {
  const out = new Map()
  for (const f of files) for (const s of f.specifiers) if (!s.spec.startsWith('.') && !s.spec.startsWith('node:')) out.set(s.spec, s.file)
  return out
}

const walk = (p) => statSync(p).isDirectory() ? readdirSync(p).flatMap((n) => walk(join(p, n))) : [p]
/** What `npm pack` publishes: package.json plus every file under the `files` entries. / npm pack 发布的文件。 */
export const packedFiles = () => {
  const pj = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))
  return ['package.json', ...pj.files.flatMap((f) => walk(join(PKG, f)).map((p) => relative(PKG, p).split(sep).join('/')))].sort()
}

export const sizes = (files = closure()) => {
  const ordered = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  return {
    unpacked: packedFiles().reduce((n, f) => n + statSync(join(PKG, f)).size, 0),
    closureFiles: files.length,
    closureRaw: files.reduce((n, f) => n + f.bytes, 0),
    closureGzip: gzipSync(Buffer.concat(ordered.map((f) => f.content))).length,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = closure()
  let bad = 0
  for (const f of files) {
    console.log(`${String(f.bytes).padStart(7)}  ${f.name}${f.findings.length ? '  FOUND: ' + f.findings.join(', ') : ''}`)
    bad += f.findings.length
  }
  const s = sizes(files)
  console.log(`\n${s.closureFiles} files; findings: ${bad}`)
  for (const k of ['unpacked', 'closureRaw', 'closureGzip']) console.log(`${k.padEnd(12)} ${String(s[k]).padStart(7)}  baseline ${BASELINE[k]}  budget ${BUDGET[k]}  ${s[k] <= BUDGET[k] ? 'ok' : 'OVER'}`)
  process.exit(bad || Object.keys(BUDGET).some((k) => s[k] > BUDGET[k]) ? 1 : 0)
}
