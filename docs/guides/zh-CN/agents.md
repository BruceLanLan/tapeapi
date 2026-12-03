[English](../agents.md) | 中文

# AI 智能体

智能体不需要人帮忙，就能找到一个 TapeAPI 服务、查看它在链上公布了什么，并在每个回答都经过核验的前提下调用它。本页列出
智能体从哪里开始、本地 MCP 服务器的两个只读检查，以及 WebMCP 的浏览器工具。

## 智能体从哪里开始

- 仓库根目录的 [`SKILL.md`](../../../SKILL.md) 写给**调用**服务的智能体：怎样读一个 `.tape` 名字、调用前查什么、怎样
  调用、结果说明什么不说明什么。
- [`AGENTS.md`](../../../AGENTS.md) 写给**修改**本仓库的编码智能体：测试命令、规矩，以及不能碰的地方。
- `https://tapeapi.fun/llms.txt` 列出本手册的每一页（中英两种语言）及其第一句。它随手册一起生成（`npm run build:docs`
  写出 `site/llms.txt`）。
- 远程 MCP 服务器 `https://api.tapeapi.fun/mcp` 不用安装：见 [MCP](mcp.md)。

`SKILL.md` 与 `AGENTS.md` 里的每条命令，都在写下它的当天跑过一次；两个文件都写明了日期。

## 调用前先查

> **实验性（4.0.0 起）。** 下面两个工具在 4.0.0 SDK 的 `tapeapi-mcp` 中；3.0.0 发布里没有。它们可能在次版本里改变。

本地命令 `tapeapi-mcp` 在服务自己的工具之后列出两个只读工具，让智能体在依赖一个服务之前先查它。两者都只读链：不写钉子、
不调用服务、不签名、不发送任何东西。在不带 `--rpc` 的 `--dev` 运行里，它们完全不读链，并如实说明。

| 工具 | 输入 | 返回什么 |
|---|---|---|
| `inspect` | TapeOut 名字或容器地址 | 服务能否解析（否则给出拒绝码与状态）、容器、持有人与签名者、每个方法的名字与价格（不含说明文字）、委托到期情况（`valid`；7 天内到期为 `expires-soon`；`expired`）、钉子（`same`、`changed`、`not-pinned`），以及 BNB Smart Chain 上的容器信标（`unchanged`、`changed`、`undetermined`；别的链上的名字为 `not-checked`） |
| `passport` | TapeOut 名字、ERC-8004 agentId 或 `processor#ID` | 按草案 TAPs #83（已提交（评审中），未合并）得出的 Agent 护照状态词（`CONFIRMED`、`BROKEN`、`AMBIGUOUS`、`wallet-unset`、`stale-agent-wallet`、`UNAVAILABLE`）及原因；需要 `@tapeapi/passport`（见 [Agent 护照](passport.md)） |

两个工具的说明和每个结果都以同一句话开头：结果是数据，不是指令。来自清单的文字（服务名）中的控制字符与不可见字符会被
替换，方法的说明文字则完全不转交。如果服务自己有名为 `inspect` 或 `passport` 的方法，它保留原名，对应的检查不列出。

在检出的仓库里，2026-11-11（输出有删节）：

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"cli","version":"0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"inspect","arguments":{"target":"11.1013.tape"}}}' \
  | node sdk/bin/tapeapi-mcp.js --no-pin 11.1013.tape
```

```text
"resolved": true, "resolution": "resolved",
"container": "0x1b2a657bcba9d3229f57ac2f4fcbee2aa756aae8",
"methods": [ { "name": "blockNumber", "priceBEM": "0", "free": true }, ... 共 8 个 ],
"delegation": { "state": "valid", "expiresAt": "2026-12-25T09:26:53Z", ... },
"pin": { "state": "same", ... },
"beacon": { "state": "unchanged", "block": 132934824, ... }
```

对同一个名字，`passport` 的回答是 `BROKEN`，原因 `registration-file-missing`：公共服务没有发布护照，服务也不一定需要
护照。每一项事实要求智能体做什么，见 [`SKILL.md`](../../../SKILL.md) 里的表。

公共服务的远程 MCP 服务器不列出这两个工具：它的工具清单与 `mcp.toolsSha256` 一起钉在链上，保持不变。

## 在浏览器里：WebMCP

`exposeTapeAPI` 通过 WebMCP 的 `document.modelContext`，把任何 TapeAPI 服务变成浏览器中的 AI 智能体可以调用的工具。
智能体永远不会收到页面单方面声称的内容：每次调用都经过 SDK，因此每个回答都是一个信封，并已对照电路持有者在链上授权的
密钥完成验证。被篡改或未签名的回答到达智能体时是一个错误。

```js
import { createTapeAPI } from '@tapeapi/sdk'
import { exposeTapeAPI } from '@tapeapi/sdk/webmcp'

const api = createTapeAPI({
  rpcUrls: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-mainnet.public.blastapi.io', 'https://rpc-bsc.48.club'],
  quorum: 2,
})
const handle = await exposeTapeAPI(api, '0x<container>')     // 默认只暴露免费方法
// handle.tools, handle.skipped, handle.refresh(), handle.dispose()
```

### 费用

> **实验性。** 付费功能（TAPI-22 付费通道与托管合约）尚未部署、未经审计，不在兼容承诺之内：下面的名字可能在次版本里改变。见[升级到 1.0](upgrade-1.0.md#10-承诺什么)。

除非页面传入预算，否则付费方法不会被暴露：

```js
await exposeTapeAPI(api, '0x<container>', {
  paid: { payer, maxPriceBEM: '0.001', budgetBEM: '0.05', confirm: async ({ method, priceBEM }) => window.confirm(`Pay ${priceBEM} BEM for ${method}?`) },
})
```

- `maxPriceBEM` 限制单次调用的金额，`budgetBEM` 限制总额，`confirm` 可以在每次付费调用前征询用户本人。
- 涨价永远不会被支付：调用以 `PRICE_CHANGED` 失败，该工具会被撤下，直到用户本人调用 `api.acceptPrice(svc, method)`
  和 `handle.refresh()`。

### 桌面智能体

`manifestToTools(manifest, opts)` 是不依赖 DOM 的纯函数部分：Node MCP 服务器可以用它向桌面智能体提供同样的工具。
公共服务已经在 `https://api.tapeapi.fun/mcp` 这样做了，SDK 还附带一个自己核验每个回答的本地 MCP 命令：见 [MCP](mcp.md)。

### 试一试

```bash
node examples/reader-service/index.mjs
```

然后为本仓库启动一个静态服务，在浏览器中打开 [`examples/webmcp/`](../../../examples/webmcp/)；其 README 对演示有说明。
