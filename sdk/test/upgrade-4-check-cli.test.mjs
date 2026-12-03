// 3.3: `tapeapi-doctor --upgrade-4.0 [dir]` (and `tapeapi doctor --upgrade-4.0`) on a project in a temporary directory:
// it reads files only (run with fetch and sockets that throw), changes none (every file byte for byte and its mtime the
// same), skips node_modules and symbolic links, names the guide section of each finding, and exits 1 on findings, 0
// without, 2 on a usage mistake. The pure scan is in upgrade-4-check.test.mjs.
// 3.3：在临时目录的项目上运行 `tapeapi-doctor --upgrade-4.0`：只读文件（fetch 与套接字一用就抛错），不改任何文件，跳过 node_modules
// 与符号链接，每条发现指向指南小节；有发现退出 1，没有退出 0，用法错误退出 2。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, symlinkSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { NODE_FLOOR_3, NODE_FLOOR_4 } from '../src/upgrade-4-check.js'

const DOCTOR = fileURLToPath(new URL('../bin/tapeapi-doctor.js', import.meta.url))
const TAPEAPI = fileURLToPath(new URL('../bin/tapeapi.js', import.meta.url))
// fetch and every socket throw: the check must not need them / fetch 与套接字一用就抛错
const NO_NET = 'data:text/javascript,' + encodeURIComponent("import net from 'node:net'; globalThis.fetch = () => { throw new Error('network used') }; net.Socket.prototype.connect = function () { throw new Error('network used') }")
const run = (bin, args, cwd) => spawnSync(process.execPath, ['--import', NO_NET, bin, ...args], { cwd, encoding: 'utf8', timeout: 60_000, env: { ...process.env, TAPEAPI_NO_DEPRECATION: '' } })

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'upgrade4-'))
  mkdirSync(join(dir, 'src')); mkdirSync(join(dir, 'node_modules/x'), { recursive: true }); mkdirSync(join(dir, '.github/workflows'), { recursive: true }); mkdirSync(join(dir, '.cache'))
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'p', engines: { node: '>=22' }, scripts: { verify: 'tapeapi-verify --port 8787' } }, null, 2))
  writeFileSync(join(dir, 'src/app.mjs'), "import { createTapeAPI, usdPricing } from '@tapeapi/sdk'\nexport const api = createTapeAPI({ conform: false })\nexport const o = { labels: 'v1' }\n")
  writeFileSync(join(dir, '.github/workflows/ci.yml'), 'jobs:\n  a:\n    steps:\n      - run: npx tapeapi-doctor 42.1013.tape\n')
  writeFileSync(join(dir, 'node_modules/x/index.js'), 'createTapeAPI({ conform: false })\n')
  writeFileSync(join(dir, '.cache/y.js'), 'createTapeAPI({ conform: false })\n')
  const outside = mkdtempSync(join(tmpdir(), 'upgrade4-out-'))
  writeFileSync(join(outside, 'z.js'), "x({ labels: 'v1' })\n")
  symlinkSync(outside, join(dir, 'linked'))
  return { dir, outside }
}
function snapshot(dir) {
  const out = {}
  const walk = (d) => { for (const n of readdirSync(d, { withFileTypes: true })) { const p = join(d, n.name); if (n.isSymbolicLink()) out[p] = 'link'; else if (n.isDirectory()) walk(p); else out[p] = [readFileSync(p, 'base64'), statSync(p).mtimeMs] } }
  walk(dir)
  return out
}

test('3.3 tapeapi-doctor --upgrade-4.0: finds each kind of 4.0 change in the project (not the payment import or the commands: 4.0 candidate, fused), skips node_modules, dot-directories and links, changes nothing, uses no network', () => {
  const { dir, outside } = project()
  try {
    const before = snapshot(dir)
    const r = run(DOCTOR, ['--upgrade-4.0', '--json'], dir)
    // 4.0 candidate (fused): the payment import, the commands, conform: false and labels: 'v1' are not findings (the last
    // two: kept, decided 2026-11-17); engines only if the floor is raised. node_modules, .cache and the link would add
    // findings of their own if they were read.
    // 4.0 候选（融合）：付款导入、命令、conform: false、labels: 'v1' 都不算发现（后两项：保留，2026-11-17 已定）；engines 只在升下限时才算
    const raised = NODE_FLOOR_4 > NODE_FLOOR_3
    assert.equal(r.status, raised ? 1 : 0, r.stderr)
    assert.equal(r.stderr, '')
    const j = JSON.parse(r.stdout)
    assert.equal(j.check, 'upgrade-4.0')
    assert.deepEqual(j.findings.map((f) => [f.rule, f.path, f.line]), raised ? [['node-engines', 'package.json', 4]] : [])
    for (const f of j.findings) assert.match(f.url, /^https:\/\/tapeapi\.fun\/docs\/en\/upgrade-4\.0#[a-z0-9-]+$/)
    assert.equal(j.files, 3)
    assert.deepEqual(snapshot(dir), before, 'no file changed')
    // the text report, through `tapeapi doctor` too, with the same exit status / 文本报告，也经 `tapeapi doctor`
    const t = run(TAPEAPI, ['doctor', '--upgrade-4.0', dir, '--lang', 'en'], tmpdir())
    assert.equal(t.status, r.status, t.stderr)
    if (raised) assert.match(t.stdout, /package\.json:4 .*\n.*\n {2}https:\/\/tapeapi\.fun\/docs\/en\/upgrade-4\.0#node-24/)
    else assert.match(t.stdout, /nothing found/)
    assert.deepEqual(snapshot(dir), before, 'no file changed')
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }) }
})

test('3.3 tapeapi-doctor --upgrade-4.0: a clean project exits 0; a missing directory and the network options are usage mistakes (exit 2)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'upgrade4-clean-'))
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'c', engines: { node: '>=24' } }))
    writeFileSync(join(dir, 'a.mjs'), "import { createTapeAPI } from '@tapeapi/sdk'\nimport { createPaymentKit } from '@tapeapi/pay'\ncreateTapeAPI()\n")
    const r = run(DOCTOR, ['--upgrade-4.0', dir], tmpdir())
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /nothing found/)
    assert.equal(run(DOCTOR, ['--upgrade-4.0', join(dir, 'nope')], tmpdir()).status, 2)
    for (const extra of [['--rpc', 'http://a,http://b'], ['--key-env', 'K'], ['--offline'], ['--no-conform'], ['--passport']]) {
      const u = run(DOCTOR, ['--upgrade-4.0', dir, ...extra], tmpdir())
      assert.equal(u.status, 2, extra.join(' '))
      assert.match(u.stderr, /--upgrade-4\.0 reads files only/)
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
// test-tier: integration (child process)
