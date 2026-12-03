#!/usr/bin/env node
// A local static server for the holder console's passport listing smoke test: serves the repository on 127.0.0.1 and
// gives /site/console/* the Content-Security-Policy that site/_headers gives /console/* on the live site, so the page runs
// under its real policy. With ?smoke=<mode>, /site/console/ gets fake-wallet.mjs (a same-origin module, which that
// policy allows) injected before the page's own script. Test only: it binds to loopback, serves files under the
// repository and nothing else, and never proxies anything.
//   node scripts/browser-smoke/serve-console.mjs [port]     then open
//   http://127.0.0.1:8798/site/console/?smoke=eoa&auto=1    the tab title reads PASS <n> <mode> or FAIL <k>/<n> <mode>
// 持有人操作台护照 listing 冒烟测试的本地静态服务器：在 127.0.0.1 上提供仓库文件，并给 /site/console/* 加上 site/_headers 在线上给
// /console/* 的同一条 CSP，让页面在真实策略下运行。带 ?smoke=<模式> 时，在页面自己的脚本之前注入 fake-wallet.mjs（同源模块，策略允许）。
// 只用于测试：只绑定回环地址，只提供仓库里的文件，从不代理任何东西。
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, normalize, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const PORT = Number(process.argv[2] ?? 8798)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }

// The /console/* policy, read from site/_headers (the file the live site uses), never written here.
// /console/* 的策略，从线上用的 site/_headers 读出，这里不另写。
function consolePolicy() {
  const lines = readFileSync(join(ROOT, 'site/_headers'), 'utf8').split('\n')
  const at = lines.findIndex((l) => l.trim() === '/console/*')
  const m = at >= 0 && /^\s+Content-Security-Policy:\s*(.+)$/.exec(lines[at + 1] ?? '')
  if (!m) throw new Error('site/_headers has no Content-Security-Policy for /console/*')
  return m[1].trim()
}
const CSP = consolePolicy()
const MODES = new Set(['eoa', 'wrong-key', 'contract', 'tamper', 'not-holder', 'eip7702', 'older-block', 'stale-node'])
// Only this server's own loopback names (REVIEW-console-listing N7): a web page that rebinds its name to 127.0.0.1 (DNS
// rebinding) sends its own Host and gets 403, so it cannot read the repository through this server.
// 只认本服务器自己的回环名字：把域名重绑定到 127.0.0.1 的网页带的是它自己的 Host，得到 403，读不到仓库文件。
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`])

createServer((req, res) => {
  if (!HOSTS.has(String(req.headers.host ?? '').toLowerCase())) { res.writeHead(403).end('forbidden host'); return }
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  let rel = decodeURIComponent(url.pathname)
  if (rel.endsWith('/')) rel += 'index.html'
  const file = normalize(join(ROOT, rel))
  if (!file.startsWith(ROOT) || file.split(sep).includes('.git') || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('not found'); return }
  const headers = { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' }
  if (rel.startsWith('/site/console/')) headers['content-security-policy'] = CSP
  let body = readFileSync(file)
  const mode = url.searchParams.get('smoke')
  if (rel === '/site/console/index.html' && mode !== null) {
    if (!MODES.has(mode)) { res.writeHead(400).end('unknown smoke mode'); return }
    const html = body.toString('utf8')
    const tag = '<script type="module" src="./console.js'
    if (!html.includes(tag)) { res.writeHead(500).end('console.js tag not found'); return }
    body = Buffer.from(html.replace(tag, '<script type="module" src="/scripts/browser-smoke/fake-wallet.mjs"></script>\n' + tag), 'utf8')
  }
  res.writeHead(200, headers).end(body)
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} on http://127.0.0.1:${PORT}/ (console CSP: ${CSP})`))
