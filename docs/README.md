# 文档地图 / Documents

**从这里开始 / Start here:** [`README.md`](../README.md)（中文；[English](../README.en.md)）→ [`docs/guides/`](guides/) → [`DESIGN.md`](../DESIGN.md) → [`spec/TAPI-20.md`](../spec/TAPI-20.md) → [`examples/README.md`](../examples/README.md).

## 指南 / Guides

英文 [`docs/guides/`](guides/)，中文 [`docs/guides/zh-CN/`](guides/zh-CN/)。English and Chinese.

| 指南 / Guide | 是什么 / What |
|---|---|
| [调用服务 / Call a service](guides/consume.md) | 解析、调用、校验、错误码、法定人数；付费是实验性的（托管合约未经审计、未部署）。Resolve, call, verify, errors, quorum; payment is experimental (escrow not audited, not deployed). |
| [运行服务 / Run a service](guides/provide.md) | 本地运行、用手机或服务器上线、续期、运营。Run locally, go live from a phone or a server, renew, operate. |
| [私密通道 / Private channels](guides/channels.md) | 通道密钥、握手、中继与 ChannelBus、读链告警。Keys, handshake, transports, reader warnings. |
| [AI 代理 / AI agents](guides/agents.md) | 用 WebMCP 把服务暴露给浏览器里的代理。WebMCP tools for agents. |
| [常见问题 / FAQ](guides/faq.md) | 常见问题与排错。Questions and troubleshooting. |
| [离线核验 / Offline verification](guides/verify.md) | 只用 `@tapeapi/verify` 核对签名：不联网、不读链，Node 与浏览器都能用（实验性）。Check signatures with no network and no chain read (experimental). |
| [升级到 4.0 / Upgrading to 4.0](guides/upgrade-4.0.md) | 唯一的破坏性修改是 Node.js 24 下限；4.0 不删任何导出。The one breaking change is the Node.js 24 floor; 4.0 removes no export. |

## 规范 / Specifications

双语，英文为准，CC0-1.0。Bilingual, English authoritative, CC0-1.0.

| 文件 | 是什么 / What |
|---|---|
| [`spec/TAPI-1.md`](../spec/TAPI-1.md) | TapeAPI 的文档流程：类型、状态、编号、必需章节。TapeAPI's own document process (TapeOut's is TAP-01). |
| [`spec/TAPI-20.md`](../spec/TAPI-20.md) | **实现者的入口。** 服务身份与清单：服务 = 电路，`.well-known/tapeapi.json`，持有人 EIP-712 委托，解析算法。Service identity and manifest. |
| [`spec/TAPI-21.md`](../spec/TAPI-21.md) | 签名响应信封、规范 JSON、错误码。Signed response envelope, canonical JSON, error codes. |
| [`spec/TAPI-22.md`](../spec/TAPI-22.md) | 计量支付：累计凭证、托管合约；TapeAPI 不收任何贡献或费用（§3.4 的贡献机制在任何部署之前删掉）。Metered payment. |
| [`spec/TAPI-23.md`](../spec/TAPI-23.md) | 块锚定的跨链读取。Attested Read. |
| [`spec/TAPI-24.md`](../spec/TAPI-24.md) | 无桥跨链兑换（已撤回）。Intent RFQ (withdrawn). |
| [`spec/TAPI-25.md`](../spec/TAPI-25.md) | 链上 `eval()` 裁决的方法。Circuit-Verified Methods. |
| [`spec/TAPI-26.md`](../spec/TAPI-26.md) | **Tape Channel：** 两个容器之间的端到端加密通道（持有人授权的通道密钥、收件房间、中继 / ChannelBus / TapeSend）。Private channels between containers. |
| [`spec/TAPI-27.md`](../spec/TAPI-27.md) | **Tape Group：** 至多 32 个容器的加密群聊（实验性的格式 2 最多 128 个；群主管理的纪元、加密名单、发送者签名）。Private groups of up to 32 containers (up to 128 in the experimental format 2). |
| [`spec/TAPI-28.md`](../spec/TAPI-28.md) | **访客授权（实验性，不是 TAP）：** 容器应用之间的访客授权格式，供独立实现被调用方一侧的核验；以 `sdk/src/interop*` 为准。Visitor grants between container apps (experimental, not a TAP). |
| [`spec/vectors/`](../spec/vectors/) | 测试向量与独立的 Python 实现 `verify.py`。Test vectors and an independent Python implementation. |

## 设计与说明 / Design and explainers

| 文件 | 是什么 / What |
|---|---|
| [`DESIGN.md`](../DESIGN.md) | 设计契约：外部合约地址、身份模型、信封、凭证、合约接口。The design contract. |
| [`docs/FEES.md`](FEES.md) | 费用模型：TapeAPI 不收任何贡献或费用；运营方没有费率开关。Fees. |
| [`BUSINESS.md`](../BUSINESS.md) | 收入模型与我们在协议里的位置。How TapeAPI makes money. |
| [`docs/CROSSCHAIN.md`](CROSSCHAIN.md) | 跨链、流动性、可验证计算；TAPI-23/24/25 的动机。Cross-chain rationale. |
| [`docs/CHEAPEST-CIRCUIT.md`](CHEAPEST-CIRCUIT.md) | 最便宜拿到"电路 + 已激活容器"的实测路径。Getting a circuit cheaply. |
| [`docs/ROADMAP.md`](ROADMAP.md) | 路线图：现在、接下来、更远，以及不会做的事。Roadmap: now, next, later, and what we will not do. |
| [`docs/OPERATING.md`](OPERATING.md) | 运营者手册：密钥、监控、计量、RPC、限流、中继容量。Running a service or relay. |
| [`docs/REVIEW-v0.2.md`](REVIEW-v0.2.md) | v0.1 → v0.2 复盘：哪里错了、为什么改。Why the design is what it is. |

## 代码 / Code

| 目录 | 是什么 / What |
|---|---|
| [`sdk/`](../sdk/) | `@tapeapi/sdk`：解析、调用、核验、通道、群聊；付费部分是实验性的。The client SDK. |
| [`verify/`](../verify/) | `@tapeapi/verify` 0.1.0（实验性）：离线核验核心，SDK 依赖并转发它。The offline verification core. |
| [`pay/`](../pay/) | `@tapeapi/pay` 0.1.0（实验性、冻结）：转发 SDK 的付费相关名字，代码仍在 SDK。Re-exports the SDK's payment names. |
| [`passport/`](../passport/)、[`interop/`](../interop/)、[`policy-circuit/`](../policy-circuit/) | 实验性的 0.x 包。Experimental 0.x packages. |
| [`vectors/`](../vectors/) | 测试向量与 `tapeapi-conform-run`：任何语言的实现都能对照自查；不在 Release 里。Test vectors and a checker for any language. |
| [`server/`](../server/) | `@tapeapi/server`：提供者运行时（Node 与 Fetch API）。The provider runtime. |
| [`contracts/`](../contracts/) | Solidity + Foundry：ServiceDirectory、TapeAPIEscrow、ChannelBus。 |
| [`examples/`](../examples/) | 可运行示例，包括中继服务与 Cloudflare Worker。Runnable examples. |
| [`conformance/`](../conformance/) | 黑盒一致性测试，任何实现都能跑。A black-box conformance suite. |

变更记录 / Changelog: [`CHANGELOG.md`](../CHANGELOG.md).
