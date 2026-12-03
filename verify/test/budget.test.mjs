// Size budget of @tapeapi/verify. The baselines are the 3.2-V figures (plan-4.0/BUILD-3.2-V-report.md §4): unpacked
// 50,668 bytes, closure 211,904 bytes raw and 66,452 gzipped. Each may grow by at most 10%. The unpacked size is the sum
// of the files `npm pack` publishes (package.json plus the `files` entries), read statically, so this stays a fast test;
// the closure is measured by scripts/closure.mjs on the files a browser loads (@noble from node_modules, so with their
// `sourceMappingURL` lines, which the playground's vendor copy, where the 3.2-V figure was taken, drops). Network-free.
// @tapeapi/verify 的体积预算。基线是 3.2-V 报告 §4 的数字：解包 50,668 字节，闭包未压缩 211,904、gzip 66,452。每项最多增长 10%。
// 解包大小是 `npm pack` 发布的文件（package.json 加 `files` 各项）之和，静态读取，所以仍是 fast 档；闭包由 scripts/closure.mjs 按
// 浏览器加载的文件计量（@noble 取自 node_modules，带 `sourceMappingURL` 行；3.2-V 的数字取自 playground 的 vendor 副本，那里去掉了这一行）。
// 不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sizes, packedFiles, BASELINE, BUDGET } from '../scripts/closure.mjs'

const s = sizes()

test('the budget is the 3.2-V baseline plus 10%', () => {
  assert.deepEqual(BASELINE, { unpacked: 50668, closureRaw: 211904, closureGzip: 66452 })
  assert.deepEqual(BUDGET, { unpacked: 55734, closureRaw: 233094, closureGzip: 73097 })
})

test('unpacked: the published files are what the 3.2-V pack listed, and their size is within budget', () => {
  assert.deepEqual(packedFiles(), ['LICENSE', 'README.md', 'package.json', 'src/abi.js', 'src/canon.js', 'src/errors.js', 'src/index.js', 'src/sig.js', 'types/index.d.ts'])
  assert.ok(s.unpacked <= BUDGET.unpacked, `unpacked ${s.unpacked} > ${BUDGET.unpacked} (baseline ${BASELINE.unpacked} + 10%)`)
})

test('closure: raw and gzipped size within budget', () => {
  assert.ok(s.closureRaw <= BUDGET.closureRaw, `closure ${s.closureRaw} > ${BUDGET.closureRaw} (baseline ${BASELINE.closureRaw} + 10%)`)
  assert.ok(s.closureGzip <= BUDGET.closureGzip, `closure gzip ${s.closureGzip} > ${BUDGET.closureGzip} (baseline ${BASELINE.closureGzip} + 10%)`)
})
