# Browser smoke test / 浏览器冒烟测试

Loads the **unbundled** SDK source into a real browser and runs the TAPI-21 canonical-JSON and envelope vectors,
the TAPI-26 channel vectors, and a live TAPI-26 handshake keyed from the browser's own CSPRNG. Then it loads the site's
pages that run scripts ("My services", the playground, the receipt checker, the passport lookup, the holder console, the status page) in
iframes and fails if one throws while loading: `probe.mjs` re-imports a page's module script inside the page, which
rejects with the page's own error.
在真实浏览器里加载**未打包**的 SDK 源码，运行 TAPI-21 规范 JSON 与信封向量、TAPI-26 通道向量，以及一次用浏览器
自身安全随机数完成的真实 TAPI-26 握手。随后在 iframe 里加载站点上运行脚本的页面（我的服务、调试台、回执核验页、持有人
操作台、状态页、护照查询页），任何一个在加载时抛错就失败：`probe.mjs` 在页面内重新导入它的模块脚本，以页面自己的错误拒绝。

```
node scripts/browser-smoke/make-importmap.mjs      # regenerate importmap.json (and then index.html) after dependency changes
python3 -m http.server 8799 --directory .           # from the repo root
open http://localhost:8799/scripts/browser-smoke/  # the tab title reads PASS <n> or FAIL <k>/<n>; window.__smoke holds details
```

`make-importmap.mjs` resolves bare specifiers with browser export conditions (browser > import > default), never
Node's, and fails if any module on the path imports a `node:` builtin. Last run (2026-11-11, Chromium): 53 checks
pass, including the six pages (2026-09-29: 52 with five); with `timeoutMs` put back into "My services" (the RC-1 bug) it reads FAIL 1/52. After
editing a page, reload with the browser cache bypassed: the pages' `?v=` stamps change only with `npm run build:assets`.
`make-importmap.mjs` 按浏览器的导出条件解析裸说明符，从不使用 Node 的条件；路径上任何模块导入 `node:` 内建模块都会失败。

## The holder console's passport listing / 操作台的护照 listing

The console's pages cannot be framed (`frame-ancestors 'none'`), so the listing is tested on its own page, under its
real CSP, with a fake wallet. `serve-console.mjs` gives `/site/console/*` the `/console/*` policy of `site/_headers` and,
with `?smoke=<mode>`, injects `fake-wallet.mjs` before the page's script. The wallet answers from the draft's
`confirmed-by-agent` snapshot and signs with the draft's published test keys (`constants.testKeys` in
`passport/test/fixtures/vectors.json`, for tests only); it refuses `eth_sendTransaction`.
操作台不能被嵌入框架，所以 listing 在它自己的页面、真实 CSP 下用假钱包测试。假钱包按草案快照回答，用草案公开的测试密钥签名，拒绝发交易。

```
node scripts/browser-smoke/serve-console.mjs 8798
open 'http://127.0.0.1:8798/site/console/?smoke=eoa&auto=1'   # also contract, eip7702, wrong-key, tamper, not-holder, older-block, stale-node
```

The tab title reads `PASS <n> <mode>` or `FAIL <k>/<n> <mode>`; `window.__listingSmoke` holds the checks, every wallet
request and the typed data the wallet received. The fake node's block is "now" by the computer's clock (an hour old in
stale-node; 5000 blocks behind after signing in older-block). The server answers only the Host `127.0.0.1:<port>` or
`localhost:<port>` (403 otherwise, against DNS rebinding). Last run (2026-11-11, the desktop app's browser pane, after
the REVIEW-console-listing fixes): eoa PASS 17, contract PASS 17, eip7702 PASS 18, wrong-key PASS 14, tamper PASS 14,
not-holder PASS 6, older-block PASS 15, stale-node PASS 7; with `?chain=8453` the section is off.
服务器只回答 Host 为 127.0.0.1:<端口> 或 localhost:<端口> 的请求（防 DNS 重绑定）。
