// Passport lookup (tapeapi.fun/passport/): enter a TapeOut name, and the page resolves its Agent Passport in your browser
// with @tapeapi/passport (the playground's vendored copy, byte for byte the package's source): every read at one pinned
// block, accepted only when the public BSC nodes of distinct operators agree. Read-only: no wallet, no key, no signature,
// no transaction; the page asks the public nodes directly and no TapeAPI server reads anything for it.
// Hand-written. The pure part is lib.js (tested offline). Everything read from the chain reaches the page through
// textContent only, never as HTML.
// 护照查询页：输入 TapeOut 名字，页面在你的浏览器里用 @tapeapi/passport（调试台 vendor 里的副本，与包源码逐字节相同）解析它的
// Agent Passport：全部读取钉在一个块上，不同运营方的公共 BSC 节点一致才采信。只读：不连钱包、不要密钥、不签名、不发交易；
// 页面直接问公共节点，没有任何 TapeAPI 服务器替它读取。手写；纯逻辑在 lib.js（离线测试）。链上读到的一切只经 textContent 进入页面。
import { createTapeAPI, rpcUrlsFor } from '../playground/vendor/843f90ef65/tapeapi-sdk/index.js'
import { resolvePassport } from '../playground/vendor/843f90ef65/tapeapi-passport/passport-live.js'
import { nameFromFragment, fragmentOf, checkName, NameError, NAME_ERRORS, viewOf, FACT_LABELS, EXPERIMENTAL, hostsOf } from './lib.js?v=7454a35700'

// The SDK's default nodes for BNB Smart Chain: three distinct operators. Strict agreement (TAP-10 §5.2) needs every node
// to agree, from max(2, min(3, operators)) operators: with these three, all three.
// SDK 的 BNB 链默认节点：三家不同运营方。严格共识要所有节点一致、来自 max(2, min(3, 运营方数)) 家：这里就是三家全部。
const RPC_URLS = rpcUrlsFor(56)

// ── language and theme / 语言与主题 ─────────────────────────────────────────────────────────────────────────────
const root = document.documentElement
const lang = () => (root.getAttribute('data-lang') === 'en' ? 'en' : 'zh')
const store = (k, v) => { try { localStorage.setItem(k, v) } catch { /* private window / 隐私窗口 */ } }
function labels() {
  $('lang-btn').textContent = lang() === 'zh' ? 'English' : '中文'
  const th = root.getAttribute('data-theme')
  $('theme-btn').textContent = lang() === 'zh' ? (th === 'dark' ? '浅色' : th === 'light' ? '深色' : '主题') : (th === 'dark' ? 'Light' : th === 'light' ? 'Dark' : 'Theme')
}

// ── DOM helpers: text only / 只用文本 ──────────────────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id)
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null) continue; if (k === 'class') e.className = v; else e.setAttribute(k, v) }
  for (const c of kids.flat()) if (c != null) e.append(c instanceof Node ? c : String(c))
  return e
}
const both = (o) => [el('span', { class: 't', lang: 'zh' }, o.zh), el('span', { class: 't', lang: 'en' }, o.en)]

// ── the lookup / 查询 ─────────────────────────────────────────────────────────────────────────────────────────
let state = null   // { error } | { name, res: null | result, ms }
let seq = 0

async function run(text) {
  const mine = ++seq
  let name
  try { name = checkName(text) } catch (e) { state = { error: e }; render(); return }
  $('name-input').value = name
  state = { name, res: null, ms: 0 }
  render()
  $('check-btn').disabled = true; $('retry-btn').disabled = true
  const t0 = performance.now()
  let res
  try {
    // A fresh client per lookup: nothing cached from an earlier name. 4 s per node, as on the receipt checker.
    // 每次查询新建客户端，不沿用上一个名字的缓存。每个节点 4 秒，与回执核验页相同。
    const api = createTapeAPI({ rpcUrls: RPC_URLS, quorum: 2, rpcTimeoutMs: 4000, quiet: true })
    res = await resolvePassport({ name }, { api })
  } catch (e) {
    res = { error: e }
  } finally {
    if (mine === seq) { $('check-btn').disabled = false; $('retry-btn').disabled = false }
  }
  if (mine !== seq) return   // a newer name was asked meanwhile / 期间换了名字
  state.res = res
  state.ms = Math.round(performance.now() - t0)
  render()
}

function fromFragment() {
  const n = nameFromFragment(location.hash)
  if (n) run(n)
}

// ── rendering / 渲染 ───────────────────────────────────────────────────────────────────────────────────────────
function render() {
  const err = $('input-error')
  err.replaceChildren(); err.hidden = true
  $('status').replaceChildren()
  if (!state) { $('s-result').hidden = true; return }
  if (state.error) {
    const e = state.error
    const msg = e instanceof NameError ? NAME_ERRORS[e.code] : { zh: String(e?.message || e), en: String(e?.message || e) }
    err.append(...both(msg))
    if (e instanceof NameError && e.detail) err.append(el('br'), el('code', null, e.detail))
    err.hidden = false
    $('s-result').hidden = true
    return
  }
  const { name, res } = state
  $('status').append(...both(res ? { zh: `用时 ${state.ms} 毫秒。`, en: `Took ${state.ms} ms.` } : { zh: `正在读取 ${name} …`, en: `Reading ${name} …` }))
  $('s-result').hidden = !res
  if (!res) return
  const box = $('verdict')
  box.replaceChildren()
  $('facts').replaceChildren(); $('warnings').replaceChildren()
  if (res.error) {
    // Only an argument error can throw (resolvePassport turns every node failure into UNAVAILABLE).
    // 只有参数错误会抛出（节点的一切失败都是 UNAVAILABLE）。
    box.className = 'vd unavailable'
    box.append(el('p', { class: 'vd-title' }, ...both({ zh: '没能查询', en: 'Could not look it up' })), el('p', { class: 'vd-text' }, String(res.error?.message || res.error)))
    return
  }
  const v = viewOf(res)
  box.className = `vd ${v.tone}`
  box.append(
    el('p', { class: 'vd-title' }, el('span', { class: 'vd-word' }, v.state)),
    el('p', { class: 'vd-text' }, ...both(v.sentence)),
  )
  // The reason by its draft name; in Chinese with our sentence (reasonZh already ends with the name). / 原因按草案名字；中文附我们的句子。
  if (v.reason) box.append(el('p', { class: 'vd-text' }, el('span', { class: 't', lang: 'zh' }, `原因：${v.reason.zh}`), el('span', { class: 't', lang: 'en' }, 'Reason: ', el('code', null, v.reason.code))))
  if (v.state === 'UNAVAILABLE') box.append(el('p', { class: 'vd-text' }, ...both({ zh: '这不是结论：节点没有给出足够的一致回答，什么都没有核对。可以稍后重新读取。', en: 'This is no verdict: the nodes did not give enough agreeing answers, and nothing was checked. You can read again later.' })))
  const dl = $('facts')
  for (const [k, val] of v.facts) dl.append(el('dt', null, ...both(FACT_LABELS[k] ?? { zh: k, en: k })), el('dd', null, el('code', null, val)))
  $('warnings-wrap').hidden = !v.warnings.length
  for (const w of v.warnings) $('warnings').append(el('li', null, el('code', null, w)))
  $('nodes').replaceChildren(...hostsOf(RPC_URLS).map((h, i) => [i ? ', ' : '', el('code', null, h)]).flat())
  $('share').textContent = `${location.origin}${location.pathname}${fragmentOf(name)}`
  $('draft').replaceChildren(...both(EXPERIMENTAL))
}

// ── events / 事件 ───────────────────────────────────────────────────────────────────────────────────────────────
$('input-form').addEventListener('submit', (e) => {
  e.preventDefault()
  const text = $('name-input').value
  let name
  try { name = checkName(text) } catch (err) { state = { error: err }; render(); return }
  // The fragment is the share link; setting it runs the lookup through hashchange (the same name again: run it here).
  // 片段就是分享链接；改片段会经 hashchange 触发查询（名字没变时在这里直接查）。
  if (nameFromFragment(location.hash) === name) run(name)
  else location.hash = fragmentOf(name)
})
$('retry-btn').addEventListener('click', () => { if (state?.name) run(state.name) })
window.addEventListener('hashchange', fromFragment)
document.addEventListener('click', (e) => {
  const b = e.target.closest ? e.target.closest('button') : null
  if (!b) return
  if (b.id === 'lang-btn') {
    const next = lang() === 'zh' ? 'en' : 'zh'
    root.setAttribute('data-lang', next); root.setAttribute('lang', next === 'zh' ? 'zh-CN' : 'en'); store('tapeapi.lang', next); labels()
  }
  if (b.id === 'theme-btn') {
    const cur = root.getAttribute('data-theme')
    const dark = cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    const nt = dark ? 'light' : 'dark'
    root.setAttribute('data-theme', nt); store('tapeapi.theme', nt); labels()
  }
})
labels()
fromFragment()
