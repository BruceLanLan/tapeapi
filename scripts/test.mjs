#!/usr/bin/env node
// Run every test file with node --test. The files are listed here rather than globbed: some directories are only in the
// internal repository, and the scripts/ tests are not under a test/ folder. `engines` promises Node >= 24 (4.0, decided 2026-11-17; 3.x: 22). Extra
// arguments are passed to node --test.
// 用 node --test 运行全部测试文件。在这里列出文件而不用通配：有些目录只在内部仓库里，scripts/ 的测试也不在 test/ 目录下。
//
// Tiers (3.1). `--tier=full` (the default, what `npm test` runs) is every file below. A file with a line starting
// `// test-tier: integration` (kept at its end, with the reason) is in the integration tier: it starts a local server
// or a child process, opens a socket, or takes more than about ten seconds on its own. Every other file is in the fast
// tier: in-process unit tests only. `--list` prints the chosen files, one per line, and runs nothing. Neither flag is
// passed to node --test, and no test is skipped or filtered by name.
// 分档（3.1）。`--tier=full`（默认，即 `npm test`）是下面的全部文件。文件里有一行以 `// test-tier: integration` 开头（放在文件末尾，
// 写明原因）的属于 integration 档：它起本地服务器或子进程、开套接字，或单独跑要十秒以上。其余文件属于 fast 档：只有进程内的单元测试。
// `--list` 逐行列出选中的文件，不运行。这两个参数都不传给 node --test，也不跳过、不按名字过滤任何测试。
import { readdirSync, statSync, existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..')
const walk = (dir) => readdirSync(dir).flatMap((n) => {
  if (n === 'node_modules' || n.startsWith('.')) return []
  const p = join(dir, n)
  return statSync(p).isDirectory() ? walk(p) : [p]
})
// Some directories are only in the internal repository: they are run when present.
// 有些目录只在内部仓库：存在时才运行。
const files = [
  ...['sdk/test', 'server/test', 'interop/test', 'passport/test', 'policy-circuit/test', 'verify/test', 'pay/test', 'vectors/test', 'examples', 'conformance', 'directory'].filter((d) => existsSync(join(root, d))).flatMap((d) => walk(join(root, d))).filter((p) => p.endsWith('.test.mjs')),
  ...readdirSync(join(root, 'scripts')).filter((n) => n.endsWith('.test.mjs')).map((n) => join(root, 'scripts', n)),
].map((p) => relative(root, p)).sort()

const TIERS = ['fast', 'integration', 'full']
const ownArg = (a) => a === '--list' || a.startsWith('--tier=')
const args = process.argv.slice(2)
const tierArg = args.findLast((a) => a.startsWith('--tier='))
const tier = tierArg ? tierArg.slice('--tier='.length) : 'full'
if (!TIERS.includes(tier)) {
  console.error(`unknown tier ${JSON.stringify(tier)}: use one of ${TIERS.join(', ')} / 未知的档：只能是 ${TIERS.join('、')}`)
  process.exit(2)
}
const INTEGRATION = /^\/\/ test-tier: integration\b/m
const isIntegration = (p) => INTEGRATION.test(readFileSync(join(root, p), 'utf8'))
const chosen = tier === 'full' ? files : files.filter((p) => isIntegration(p) === (tier === 'integration'))
if (args.includes('--list')) {
  process.stdout.write(chosen.map((p) => p + '\n').join(''))
  process.exit(0)
}
const r = spawnSync(process.execPath, ['--test', ...args.filter((a) => !ownArg(a)), ...chosen], { cwd: root, stdio: 'inherit' })
process.exit(r.status ?? 1)
