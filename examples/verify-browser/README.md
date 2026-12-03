# @tapeapi/verify in the browser / 浏览器里的 @tapeapi/verify

One HTML file, no build step: an import map points `@tapeapi/verify` at `verify/src/index.js` and each `@noble/*`
specifier it reaches at the ESM file a browser loads under `node_modules/`. The page checks one ready-made signature
vector offline (`spec/vectors/tapi-20-delegation.json`, `cases[0]`): it recomputes the TAPI-20 delegation digest and
recovers who signed it, then shows that moving the expiry by one second no longer recovers the holder, and that a cut
signature throws `TapeAPIError` with `BAD_SIGNATURE`. It loads only local files, reads no chain and signs nothing.

一个 HTML 文件，不需要构建：import map 把 `@tapeapi/verify` 指向 `verify/src/index.js`，把它用到的每个 `@noble/*` 说明符指向
`node_modules/` 下浏览器加载的 ESM 文件。页面离线核对一条现成的签名向量（`spec/vectors/tapi-20-delegation.json` 的 `cases[0]`）：重算
TAPI-20 委托摘要、恢复签名者；再演示到期时间改动一秒后恢复出的就不是持有人，截短的签名抛出 `TapeAPIError`（`BAD_SIGNATURE`）。
页面只加载本地文件，不读链，也不签名。

## Run / 运行

From the repository root, after `npm ci` (the import map points into `node_modules/`), serve the root over http and
open the page. Module scripts do not load from `file://`.

在仓库根目录先运行 `npm ci`（import map 指向 `node_modules/`），再用 http 托管根目录并打开页面。模块脚本不能从 `file://` 加载。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000/examples/verify-browser/
```

The same check in Node, on the same files: / 在 Node 里对同样的文件做同样的核对：

```sh
node --test examples/verify-browser/verify-browser.test.mjs
```

The test reads the import map out of `index.html` and installs it as Node's module resolver, so `check.mjs`,
`verify/src` and `@noble` load exactly as the page loads them; a specifier the map does not list fails there as it
would in a browser. It also checks that the map lists exactly the bare specifiers of verify's import closure
(`verify/scripts/closure.mjs`) and that `vector.mjs` still equals the source vector. It needs Node 24 or later
(`module.registerHooks`).

测试从 `index.html` 读出 import map，装成 Node 的模块解析器，所以 `check.mjs`、`verify/src` 和 `@noble` 的加载方式与页面完全一致；
表里没有的说明符在那里也会失败，和浏览器一样。它还核对这张表恰好列出 verify 导入闭包的裸说明符（`verify/scripts/closure.mjs`），以及
`vector.mjs` 仍与原向量相同。需要 Node 24 或更高版本（`module.registerHooks`）。

## Files / 文件

| file | what it is |
|---|---|
| `index.html` | the page and its import map / 页面及其 import map |
| `check.mjs` | the check, imported by the page and by the test / 核对代码，页面和测试都导入它 |
| `vector.mjs` | `cases[0]` of `spec/vectors/tapi-20-delegation.json`, without the test key / 该向量的 `cases[0]`，不含测试私钥 |
| `verify-browser.test.mjs` | the Node test / Node 测试 |

## What it proves, and what it does not / 证明什么，不证明什么

A recovered address says only who signed. Whether that address holds the circuit today, and whether the delegation is
still current, are chain reads, which this example does not do: `@tapeapi/sdk`'s `resolve` does them. A signed answer
or receipt proves only what its signer said. `@tapeapi/verify` is experimental (0.1.0) and outside the compatibility
promise.

恢复出的地址只说明谁签了名。这个地址今天是否持有电路、委托是否仍然有效，都要读链，本例不做：那是 `@tapeapi/sdk` 的 `resolve` 做的事。
签名的回答或回执只证明签名者说过什么。`@tapeapi/verify` 是实验性的（0.1.0），不受兼容承诺约束。

Outside this repository, copy the files a browser loads (the import map's targets) next to the page, or point the map
at any host you trust that serves the same bytes; the map is the only thing to change.

在本仓库之外使用时，把浏览器加载的文件（import map 的目标）复制到页面旁边，或者把这张表指向你信任、且提供同样字节的地址；只需要改这张表。
