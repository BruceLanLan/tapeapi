#!/usr/bin/env node
// The dependency graph of the @tapeapi packages (3.2), read two ways, with no network and no install:
//   - from each package.json (dependencies, peerDependencies, optionalDependencies): the graph must have no cycle;
//   - from the sources each package publishes (src/, bin/, types/): every @tapeapi/<pkg> import specifier, static or
//     dynamic, must be a declared dependency, except the entries in OPTIONAL below (each with its reason).
// Then the two 3.2 rules for @tapeapi/pay: it depends on @tapeapi/sdk and on nothing else, and no SDK file imports
// @tapeapi/pay (so the SDK cannot come to depend on it by a side door). Prints the graph; exit 1 on any problem.
// @tapeapi 各包的依赖图（3.2），从两处读，不联网、不安装：各 package.json 的 dependencies、peerDependencies、optionalDependencies 构成的图
// 不能有环；各包发布的源码（src/、bin/、types/）里每个 @tapeapi/<包> 的 import（静态或动态）都必须是已声明的依赖，OPTIONAL 列出的例外
// 除外（各写明原因）。再查 @tapeapi/pay 的两条 3.2 规则：它只依赖 @tapeapi/sdk；SDK 的任何文件都不 import @tapeapi/pay。打印依赖图；
// 有问题时退出码为 1。
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const DEP_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies']
const SOURCE_DIRS = ['src', 'bin', 'types']
// Undeclared imports that are allowed, file by file. / 允许的未声明 import，逐个文件列出。
// sdk/bin/tapeapi-doctor.js loads @tapeapi/passport only when a passport is asked for, by a dynamic import in a
// try/catch, with a checkout fallback (3.0): the bin layer only, never src/; the SDK does not depend on it.
// sdk/bin/tapeapi-doctor.js 只在需要护照时，用 try/catch 里的动态 import 加载 @tapeapi/passport（3.0），找不到再看检出目录：只在 bin 层，
// src/ 从不 import 它；SDK 不依赖它。
export const OPTIONAL = [{ file: 'sdk/bin/tapeapi-doctor.js', pkg: '@tapeapi/passport' }]

/** The @tapeapi packages of a checkout: every top-level folder whose package.json names @tapeapi/<folder>. */
export function packagesOf(root = ROOT) {
  const out = {}
  for (const d of readdirSync(root).sort()) {
    const p = join(root, d, 'package.json')
    if (d === 'node_modules' || d.startsWith('.') || !existsSync(p)) continue
    let pkg
    try { pkg = JSON.parse(readFileSync(p, 'utf8')) } catch { continue }
    if (pkg.name === `@tapeapi/${d}`) out[pkg.name] = { dir: d, pkg }
  }
  return out
}

/** name -> sorted @tapeapi dependencies declared in package.json. */
export function declaredGraph(pkgs) {
  const g = {}
  for (const [name, { pkg }] of Object.entries(pkgs)) {
    g[name] = [...new Set(DEP_FIELDS.flatMap((f) => Object.keys(pkg[f] || {})).filter((n) => n.startsWith('@tapeapi/')))].sort()
  }
  return g
}

/** A cycle in graph { node: [node] } as a list of nodes (first repeated at the end), or null. Edges to nodes outside
 *  the graph are followed as leaves. / 图中的一个环（首节点在末尾重复），没有则为 null。 */
export function findCycle(graph) {
  const state = new Map()   // 1 on the stack, 2 done
  const stack = []
  const visit = (n) => {
    state.set(n, 1); stack.push(n)
    for (const m of graph[n] || []) {
      if (state.get(m) === 1) return [...stack.slice(stack.indexOf(m)), m]
      if (!state.has(m)) { const c = visit(m); if (c) return c }
    }
    stack.pop(); state.set(n, 2)
    return null
  }
  for (const n of Object.keys(graph).sort()) if (!state.has(n)) { const c = visit(n); if (c) return c }
  return null
}

// `from '@tapeapi/x...'`, `import '@tapeapi/x'`, `import('@tapeapi/x')`, `require('@tapeapi/x')`; comments are removed first.
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"`])(@tapeapi\/[a-z0-9-]+)(?:\/[^'"`]*)?\1/g
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')

/** Every @tapeapi package a package's published sources import: [{ file, pkg }]. */
export function sourceImports(root, dir) {
  const found = []
  const walk = (p) => {
    for (const n of readdirSync(p)) {
      if (n === 'node_modules' || n.startsWith('.')) continue
      const q = join(p, n)
      if (statSync(q).isDirectory()) walk(q)
      else if (/\.(m?js|d\.ts)$/.test(n)) {
        for (const m of stripComments(readFileSync(q, 'utf8')).matchAll(SPEC)) found.push({ file: relative(root, q), pkg: m[2] })
      }
    }
  }
  for (const s of SOURCE_DIRS) if (existsSync(join(root, dir, s))) walk(join(root, dir, s))
  return found
}

export function checkGraph(root = ROOT) {
  const problems = []
  const pkgs = packagesOf(root)
  const graph = declaredGraph(pkgs)
  const cycle = findCycle(graph)
  if (cycle) problems.push(`package.json dependency cycle: ${cycle.join(' -> ')}`)
  const ok = (file, pkg) => OPTIONAL.some((o) => o.file === file && o.pkg === pkg)
  for (const [name, { dir }] of Object.entries(pkgs)) {
    for (const { file, pkg } of sourceImports(root, dir)) {
      if (pkg === name) continue
      if (!graph[name].includes(pkg) && !ok(file, pkg)) problems.push(`${file} imports ${pkg}, which ${name} does not declare`)
    }
  }
  if (pkgs['@tapeapi/pay']) {
    if (JSON.stringify(graph['@tapeapi/pay']) !== JSON.stringify(['@tapeapi/sdk'])) problems.push(`@tapeapi/pay must depend on @tapeapi/sdk only, has ${JSON.stringify(graph['@tapeapi/pay'])}`)
    const extern = Object.keys(pkgs['@tapeapi/pay'].pkg.dependencies || {}).filter((n) => n !== '@tapeapi/sdk')
    if (extern.length) problems.push(`@tapeapi/pay must have no dependency but @tapeapi/sdk, has ${extern.join(', ')}`)
    for (const [name, deps] of Object.entries(graph)) if (deps.includes('@tapeapi/pay')) problems.push(`${name} depends on @tapeapi/pay (3.2: nothing does)`)
  }
  if (pkgs['@tapeapi/sdk']) {
    for (const { file, pkg } of sourceImports(root, pkgs['@tapeapi/sdk'].dir)) if (pkg === '@tapeapi/pay') problems.push(`${file} imports @tapeapi/pay (the SDK must not)`)
  }
  return { graph, cycle, problems }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { graph, problems } = checkGraph()
  for (const [n, deps] of Object.entries(graph)) console.log(`${n} -> ${deps.length ? deps.join(', ') : '(none)'}`)
  for (const p of problems) console.log(`FAIL ${p}`)
  console.log(problems.length ? `${problems.length} problem(s)` : 'OK   no cycle; every @tapeapi import is declared; @tapeapi/pay -> @tapeapi/sdk only; no SDK file imports @tapeapi/pay')
  process.exit(problems.length ? 1 : 0)
}
