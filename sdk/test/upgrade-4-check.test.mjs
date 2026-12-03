// 3.3: the 4.0 check of `tapeapi-doctor --upgrade-4.0` (sdk/src/upgrade-4-check.js), the pure scan: what it finds, what
// it does not, and that its name list is the one `./agent` forwards and @tapeapi/pay has. 4.0 candidate (fused): payment
// imports and the commands are not findings any more, and engines.node is checked only when NODE_FLOOR_4 is raised. The command itself (reading
// files, no network, no file changed) is in upgrade-4-check-cli.test.mjs.
// 3.3：`tapeapi-doctor --upgrade-4.0` 的 4.0 体检，纯扫描部分：能找出什么、不会误报什么，以及名单与 `./agent` 转发的、@tapeapi/pay 提供的一致。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scanUpgrade4, formatUpgrade4, admitsBelow, PAYMENT_NAMES_4, ROOT_PAYMENT_NAMES_4, SDK_BINS, UPGRADE_4_RULES, NODE_FLOOR_3, NODE_FLOOR_4 } from '../src/upgrade-4-check.js'
import { UPGRADE_4_GUIDE } from '../src/deprecation.js'

const rules = (files) => scanUpgrade4(files).map((f) => [f.rule, f.path, f.line, ...(f.names ? [f.names] : [])])

test('3.3 upgrade-4.0: the name list is the 82 names ./agent forwards from the payment files, plus the root usdPricing, and @tapeapi/pay has each one', async () => {
  const src = readFileSync(new URL('../src/agent-public.js', import.meta.url), 'utf8')
  const forwarded = {}
  for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+)\.js'/g)) {
    if (m[2] in PAYMENT_NAMES_4) forwarded[m[2]] = m[1].split(',').map((s) => s.trim()).filter(Boolean)
  }
  assert.deepEqual(forwarded, Object.fromEntries(Object.entries(PAYMENT_NAMES_4).map(([k, v]) => [k, [...v]])))
  assert.deepEqual(Object.fromEntries(Object.entries(PAYMENT_NAMES_4).map(([k, v]) => [k, v.length])), { 'agent-pay': 44, 'agent-vault': 13, enforcement: 2, 'x402-batch': 23 })
  const pay = await import('../../pay/src/index.js')
  const agent = await import('@tapeapi/sdk/agent'), root = await import('@tapeapi/sdk')
  for (const n of Object.values(PAYMENT_NAMES_4).flat()) assert.equal(pay[n], agent[n], n)
  assert.deepEqual(ROOT_PAYMENT_NAMES_4, ['usdPricing'])
  assert.equal(pay.usdPricing, root.usdPricing)
  assert.deepEqual(SDK_BINS, Object.keys(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).bin).sort())
})

test("4.0 candidate (fused; decided 2026-11-17): conform: false / null, --no-conform and labels: 'v1' stay in 4.0, so they are not findings", () => {
  const text = [
    "createTapeAPI({ conform: false })", "createTapeAPI({conform:null})", "createTapeAPI({ conform: 'tap10' })",
    "openChannel({ labels: 'v1' })", 'x({ labels: "v1" })', "x({ labels: 'v2' })",
  ].join('\n')
  assert.deepEqual(rules([{ path: 'src/a.ts', text }]), [])
  assert.deepEqual(rules([{ path: 'run.sh', text: 'tapeapi-doctor --no-conform x\n' }]), [])
  assert.deepEqual(Object.keys(UPGRADE_4_RULES), ['node-engines'])
})

test('4.0 candidate (fused): payment names imported from @tapeapi/sdk or @tapeapi/sdk/agent, in any form, are not findings: they stay in the SDK', () => {
  const text = [
    "import { createAgentKit, createPaymentKit as cpk, type x402Terms } from '@tapeapi/sdk/agent'",
    "import { createTapeAPI, usdPricing } from '@tapeapi/sdk'",
    "import * as A from '@tapeapi/sdk/agent'",
    'A.createAgentKit(); A.escrowPlan(); A.escrowPlan()',
    "const { passphraseKeyVault } = require('@tapeapi/sdk/agent')",
    "const S = await import('@tapeapi/sdk')",
    'S.usdPricing.convertUsd()',
    "export { spendDecision } from '@tapeapi/sdk/agent'",
  ].join('\n')
  assert.deepEqual(rules([{ path: 'a.mjs', text }]), [])
})

test('4.0 candidate (fused): the tapeapi commands are not findings (they stay in @tapeapi/sdk); engines.node is checked only when the 4.0 Node floor is raised', () => {
  const pkg = (o) => [{ path: 'package.json', text: JSON.stringify(o, null, 2) }]
  assert.deepEqual(rules(pkg({ scripts: { a: 'tapeapi-verify --port 8787', b: 'npx -y tapeapi doctor x' } })), [])
  assert.deepEqual(rules([{ path: '.github/workflows/ci.yml', text: '- run: npx tapeapi-doctor x\n' }]), [])
  assert.equal(NODE_FLOOR_3, 22)
  if (NODE_FLOOR_4 > NODE_FLOOR_3) {
    assert.deepEqual(rules(pkg({ engines: { node: '>=22' } })).map((r) => r[0]), ['node-engines'])
    assert.deepEqual(rules(pkg({ engines: { node: `>=${NODE_FLOOR_4}` } })), [])
  } else {
    // only if the floor were set back to 22: engines is not read / 只在下限设回 22 时：不读 engines
    assert.deepEqual(rules(pkg({ engines: { node: '>=22' } })), [])
    assert.deepEqual(rules(pkg({ engines: { node: '>=16' } })), [])
  }
  assert.deepEqual(rules(pkg({ name: 'x' })), [], 'no engines field: nothing to say')
  for (const [r, below] of [['>=22', true], ['^20 || ^22', true], ['22.x', true], ['*', true], ['>=16 <25', true], ['22 - 26', true], ['>=24', false], ['^24.1.0', false], ['24.x', false], ['>23', false], ['>=24 <27', false], ['24 - 26', false]]) assert.equal(admitsBelow(r, 24), below, r)
})

test('3.3 upgrade-4.0: every finding names its section of the 4.0 upgrade guide; the text report is in both languages and says nothing was changed', () => {
  assert.deepEqual(Object.values(UPGRADE_4_RULES).map((r) => r.anchor), ['node-24'])
  // a finding as scanUpgrade4 makes it (the one kind left only fires when the Node floor is raised) / 按 scanUpgrade4 的形状
  const r = UPGRADE_4_RULES['node-engines']
  const found = NODE_FLOOR_4 > NODE_FLOOR_3
    ? scanUpgrade4([{ path: 'package.json', text: '{\n  "engines": { "node": ">=22" }\n}\n' }])
    : [{ rule: 'node-engines', path: 'package.json', line: 2, text: '"engines": { "node": ">=22" }', engines: '>=22', anchor: r.anchor, url: `${UPGRADE_4_GUIDE}#${r.anchor}`, en: r.en, zh: r.zh }]
  assert.equal(found[0].url, `${UPGRADE_4_GUIDE}#node-24`)
  const t = formatUpgrade4(found)
  assert.match(t, /package\.json:2 {2}"engines": \{ "node": ">=22" \}/)
  assert.match(t, /1 finding; nothing was changed/)
  assert.match(t, /共 1 条发现；没有改动任何文件/)
  assert.match(formatUpgrade4([], { lang: 'en' }), /nothing found/)
  assert.doesNotMatch(formatUpgrade4(found, { lang: 'en' }), /[一-鿿]/)
})
