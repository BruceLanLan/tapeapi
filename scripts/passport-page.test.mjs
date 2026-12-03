// The passport lookup page (site/passport/), offline. Its pure part (lib.js) against the draft's 97 resolution vectors:
// every state word, first reason and sentence is the package's own, and no state is drawn as a seal. The page's call path
// with every node unreachable gives UNAVAILABLE, never "not a passport", and asks only the SDK's default public nodes (no
// TapeAPI server). The page itself: read-only (no wallet, no signing, no transaction), text only, Chinese first, one
// policy that allows the import map by its hash, listed in the sitemap and in _headers. No network.
// 护照查询页的离线测试：纯函数部分对草案 97 个解析向量逐个核对（状态词、第一个原因、句子都是包自己的，任何状态都不画成印章）；
// 页面的调用路径在节点全部不可达时得到 UNAVAILABLE，绝不是"不是护照"，且只问 SDK 默认的公共节点（不经 TapeAPI 服务器）；
// 页面本身只读、只用文本、中文优先、一条按哈希放行 import map 的策略，并列在 sitemap 与 _headers 里。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveFromSnapshot, resolvePassport, DISPLAY_FORBIDDEN } from '@tapeapi/passport'
import { createTapeAPI, rpcUrlsFor } from '@tapeapi/sdk'
import { nameFromFragment, fragmentOf, checkName, NameError, NAME_ERRORS, viewOf, TONES, FACT_LABELS, EXPERIMENTAL, hostsOf } from '../site/passport/lib.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(ROOT, p), 'utf8')
const V = JSON.parse(read('passport/test/fixtures/vectors.json'))
const PAGE_FILES = readdirSync(join(ROOT, 'site/passport')).sort()

test('passport page: the 97 resolution vectors through viewOf keep the state word, the first reason and the package sentence', async () => {
  assert.equal(V.resolution.length, 97)
  const tones = new Set()
  for (const c of V.resolution) {
    const res = await resolveFromSnapshot(c.snapshot)
    const v = viewOf(res)
    assert.equal(v.state, c.expected.state, c.id)
    assert.equal(v.reason?.code ?? null, c.expected.reasons[0] ?? null, c.id)
    assert.deepEqual(v.sentence, { zh: res.display.zh, en: res.display.en }, c.id)
    if (typeof c.expected.display === 'string') assert.equal(v.sentence.en, c.expected.display, `${c.id}: the draft's sentence`)
    assert.equal(v.tone, TONES[c.expected.state], c.id)
    tones.add(v.tone)
    // UNAVAILABLE is "could not verify", never "not a passport". / UNAVAILABLE 是"无法核对"，绝不是"不是护照"。
    if (v.state === 'UNAVAILABLE') {
      assert.match(v.sentence.en, /^could not verify: /, c.id); assert.match(v.sentence.zh, /^无法核对：/, c.id)
    }
    if (v.state === 'BROKEN') { assert.match(v.sentence.en, /^not a passport: /, c.id); assert.match(v.sentence.zh, /^不是护照：/, c.id) }
    const shown = [v.sentence.en, v.sentence.zh, v.reason?.zh ?? '', ...v.facts.map(([, x]) => x)].join('\n').toLowerCase()
    for (const w of DISPLAY_FORBIDDEN) assert.ok(!shown.includes(w.toLowerCase()), `${c.id}: shows ${w}`)
    for (const [k, x] of v.facts) { assert.ok(Object.hasOwn(FACT_LABELS, k), `${c.id}: label for ${k}`); assert.equal(typeof x, 'string') }
  }
  assert.deepEqual([...tones].sort(), ['broken', 'confirmed', 'pending', 'unavailable'], 'the vectors reach every tone')
})

test('passport page: names from the fragment and the input box', () => {
  assert.equal(nameFromFragment('#4246.0.tape'), '4246.0.tape')
  assert.equal(nameFromFragment('#name=4246.0.tape'), '4246.0.tape')
  assert.equal(nameFromFragment('#%34246.0.tape'), '4246.0.tape')
  assert.equal(nameFromFragment('#%E0%A4%A'), '', 'a bad escape is no name')
  assert.equal(nameFromFragment(''), '')
  assert.equal(fragmentOf('4246.0.tape'), '#4246.0.tape')
  assert.equal(checkName(' 4246.0.tape '), '4246.0.tape')
  const code = (s) => { try { checkName(s); return null } catch (e) { assert.ok(e instanceof NameError); return e.code } }
  assert.equal(code(''), 'empty')
  assert.equal(code('x'.repeat(121)), 'too-long')
  assert.equal(code('hello'), 'not-a-name')
  assert.equal(code('04246.0.tape'), 'not-canonical')
  assert.equal(code('0.0.tape'), 'not-canonical')
  assert.equal(code('1.2.3.tape'), 'not-bsc', 'an area code is another chain: the draft reads chain 56 only')
  for (const [k, m] of Object.entries(NAME_ERRORS)) assert.ok(m.zh && m.en, k)
  assert.deepEqual(hostsOf(['https://a.example/x', 'https://a.example/y', 'https://b.example']), ['a.example', 'b.example'])
})

test('passport page: the page call path with every node unreachable is UNAVAILABLE, and asks only the default public nodes', async () => {
  const asked = []
  const fetch = async (url) => { asked.push(new URL(url).host); throw new TypeError('Failed to fetch') }
  // The page's own call: createTapeAPI on rpcUrlsFor(56), quorum 2, then resolvePassport({ name }, { api }).
  // 页面自己的调用方式。
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), quorum: 2, rpcTimeoutMs: 4000, quiet: true, fetch, rpcRetries: 0 })
  const res = await resolvePassport({ name: '4246.0.tape' }, { api })
  const v = viewOf(res)
  assert.equal(v.state, 'UNAVAILABLE'); assert.equal(v.tone, 'unavailable')
  assert.match(v.sentence.zh, /^无法核对：/)
  assert.ok(asked.length > 0)
  const allowed = new Set(hostsOf(rpcUrlsFor(56)))
  for (const h of asked) assert.ok(allowed.has(h), `asked ${h}, not a default public node`)
  assert.ok(!asked.some((h) => /tapeapi\.fun$/.test(h)), 'no TapeAPI server reads for the page')
  assert.ok(allowed.size >= 2, 'strict agreement needs two operators at least')
})

test('passport page: read-only, text only, no seal, no TapeAPI server, no forbidden words', () => {
  assert.deepEqual(PAGE_FILES, ['boot.js', 'index.html', 'lib.js', 'passport.css', 'passport.js'])
  const forbidden = ['通过', '采用', '成为标准', '认证', '合作伙伴', '已审计', '主网可用', '批准', 'approved', 'adopted', 'certified', 'partner', 'audited', 'mainnet-ready', 'became the standard', ...DISPLAY_FORBIDDEN]
  for (const f of PAGE_FILES) {
    const text = read(`site/passport/${f}`)
    const low = text.toLowerCase()
    for (const w of forbidden) assert.ok(!low.includes(w.toLowerCase()), `site/passport/${f} contains ${w}`)
    for (const s of ['window.ethereum', 'eth_sign', 'eth_sendTransaction', 'personal_sign', 'eth_requestAccounts', 'api.tapeapi.fun', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', '<img', '<canvas']) {
      assert.ok(!text.includes(s), `site/passport/${f} contains ${s}`)
    }
  }
  assert.match(EXPERIMENTAL.zh, /未合并/)
})

test('passport page: Chinese first, one policy allowing the import map by its hash, the passport resolver from the vendored tree', () => {
  const html = read('site/passport/index.html')
  assert.match(html, /^<!doctype html>\n<html lang="zh-CN" data-lang="zh" data-default-lang="zh">/)
  assert.match(read('site/passport/boot.js'), /data-default-lang/)
  const csp = [...html.matchAll(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g)]
  assert.equal(csp.length, 1)
  const map = /<script type="importmap">([^]*?)<\/script>/.exec(html)
  assert.ok(map)
  const hash = createHash('sha256').update(map[1]).digest('base64')
  assert.ok(csp[0][1].includes(`'sha256-${hash}'`), 'the policy allows exactly this import map')
  assert.match(csp[0][1], /script-src 'self' 'sha256-[^']+';/)
  assert.match(csp[0][1], /form-action 'none'/)
  assert.equal([...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="importmap")[^>]*>/g)].length, 0, 'no inline script but the map')
  assert.ok(!/ style="/.test(html), 'no inline style')
  const imports = JSON.parse(map[1]).imports
  for (const k of ['@tapeapi/sdk', '@tapeapi/sdk/rpc', '@tapeapi/sdk/abi', '@tapeapi/sdk/chains', '@tapeapi/sdk/sig', '@noble/hashes/sha2', '@noble/hashes/sha3']) assert.ok(imports[k], `import map has ${k}`)
  const js = read('site/passport/passport.js')
  assert.match(js, /from '\.\.\/playground\/vendor\/[0-9a-f]{10}\/tapeapi-passport\/passport-live\.js'/)
  assert.match(js, /rpcUrlsFor\(56\)/)
  assert.match(read('site/sitemap.xml'), /<loc>https:\/\/tapeapi\.fun\/passport\/<\/loc>/)
  assert.match(read('site/_headers'), /\n\/passport\/\*\n {2}Content-Security-Policy: frame-ancestors 'none'\n/)
})

// Reachable: every page header links the lookup page in both languages, the home page links it beside the passport guide,
// and the generated docs list it with the other site pages. / 能找到：每个页头都链接本页（中英），首页在护照手册旁链接它，手册也列出它。
test('passport page: linked from every page header (zh and en), from the home page and from the docs site links', () => {
  const pages = ['index.html', ...readdirSync(join(ROOT, 'site'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `${e.name}/index.html`)]
  let headers = 0
  for (const p of pages) {
    let html; try { html = read(`site/${p}`) } catch { continue }
    const nav = /<nav class="hd-nav"[^>]*>([^]*?)<\/nav>/.exec(html)
    if (!nav || p.startsWith('docs/')) continue
    headers++
    const href = p === 'index.html' ? 'passport/' : p === 'passport/index.html' ? './' : '../passport/'
    assert.ok(nav[1].includes(`<a href="${href}"${p === 'passport/index.html' ? ' aria-current="page"' : ''}><span lang="zh">查护照</span><span lang="en">Passport</span></a>`), `site/${p}: header links the passport page`)
  }
  assert.ok(headers >= 9, `${headers} page headers checked`)
  assert.match(read('site/404.html'), /<a href="\/passport\/">Passport<span lang="zh-CN">查护照<\/span><\/a>/)
  const home = read('site/index.html')
  assert.match(home, /<a class="go" href="passport\/" lang="zh">[^<]+<\/a><a class="go" href="passport\/" lang="en">[^<]+<\/a>/)
  assert.match(home, /<p class="sitelinks">[^\n]*<a href="passport\/"><span lang="zh">查护照<\/span><span lang="en">Passport lookup<\/span><\/a>/)
  for (const [lang, t] of [['en', 'Passport'], ['zh', '查护照']]) {
    const doc = read(`site/docs/${lang}/index.html`)
    assert.match(/<nav class="hd-nav"[^>]*>[^]*?<\/nav>/.exec(doc)[0], new RegExp(`<a href="[^"]*/passport/">${t}</a>`), `docs ${lang} header`)
  }
})
