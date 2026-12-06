# Roadmap / 路线图

> English is authoritative. 中文见下半部分，章节编号一一对应。

This page says what exists today, what we are working on next, and what comes later. It has no dates: we give a date
only when we can stand behind it. Order within a section is not a promise either, and no item under Next or Later is
promised: it may not be done. For what has actually shipped, see
the [changelog](../CHANGELOG.md).

## 1. Now (live)

The current release is **4.0.0** (2026-12-03): one theme, verify first, then pay, and one breaking change, the Node.js 24 floor (see the upgrade guide to 4.0 and "What 4.0 is" below). Before it, 3.0.0 (2026-11-06): five breaking changes (see the upgrade guide to 3.0) and three new experimental packages at 0.1.0 (`@tapeapi/interop`, `@tapeapi/passport`, `@tapeapi/policy-circuit`); 2.5.0 (2026-11-06), the last 2.x release, adds, all experimental, helpers for an operator's billing layer (`ai.amountOf` and `ai.pricesOf` public again, `ai.maxAmountOf`, `ai.maxPricesOf`, `ai.completionLimitOf`, and two sidecar variables), request facts, mandate caps and local limits in `tapeapi reconcile` (with `--fail-on`, and `tapeapi-verify --save-requests`), and MCP revision 2026-07-28 on every MCP entry point, `api.tapeapi.fun/mcp` included (clients of earlier revisions are answered as by 2.4.0); 2.4.0 (2026-10-21) added, in the public Worker's code, experimental MCP tool methods and a `/mcp/pinned` endpoint (`api.tapeapi.fun` runs that code but serves them only once `MCP_TOOLS_SHA256` is set on it by hand, and `11.1013.tape` declares them only once its holder publishes a new manifest); 2.3.0 (2026-10-19) added the experimental `tapeapi init` and `tapeapi prices`, `tapeapi connect` for MCP tool services and a bounded retry of chain reads, 2.2.0 (2026-10-19) the experimental `tapeapi receipts` and `tapeapi reconcile`, 2.1.0 (2026-10-17) the experimental `tapeapi connect`, and 2.0.0 (2026-10-12) made standards the default. What each release added is in the
[changelog](../CHANGELOG.md); in short:

- **Verify first, then pay** (4.0, experimental packages). A signature can be checked offline with `@tapeapi/verify`
  alone, in Node or in a browser with no build step: no network, no chain read. It says only who signed; whether a
  delegation is still current is a chain read, which the SDK makes. An implementation in any language can check itself
  against the test vectors with `tapeapi-conform-run` (in `vectors/`, run from a checkout; not in the Release), and an
  independent Python implementation, `spec/vectors/verify.py`, agreed on all 2,019 checks before 4.0.0 was released.
  The payment side stays experimental: the escrow contract is not audited and not deployed, nothing is charged, and
  TapeAPI takes no contribution or fee. See [Offline verification](guides/verify.md).
- **`@tapeapi/verify`, a 0.x package, released in 4.0.0.** The offline verification core (canonical JSON, the hex and ABI helpers a
  digest needs, signer recovery and the EIP-191 / EIP-712 digests) moves out of the SDK into `@tapeapi/verify` 0.1.0,
  experimental, unchanged; the SDK re-exports it, so nothing the SDK exports changes. It is outside the compatibility promise.
- **`@tapeapi/pay`, a 0.x package, released in 4.0.0.** The payment names of `@tapeapi/sdk/agent` and the root's `usdPricing`
  namespace, under a package of their own, `@tapeapi/pay` 0.1.0, experimental and frozen (no new payment features). In
  3.x and 4.0 the code still lives in the SDK and this package re-exports it, so every name is the SDK's own object and nothing
  the SDK exports changes. It is outside the compatibility promise.
- **Standards by default** (2.0). With no options, `createTapeAPI()` resolves a service the way TapeOut's official TAPs
  say (TAP-10 v1.1 §3 to §7 and TAP-11 §2): one pinned block per resolution, strict agreement of the nodes on the chain
  and the owner, and a status from the TAPs (`e.data.status`; names only grow; experimental in 2.0) for a name that was
  never opened (`not-opened`), is not activated or paid up (`unpaid`), or whose site store or payment contract changed
  (`store-changed`). `conform: false` keeps the 1.x resolution (deprecated, kept through all of 3.x and in 4.0); `tapeapi-verify`,
  `tapeapi-mcp` and `tapeapi-doctor` take `--no-conform`. TAP-10 and TAP-11 are Drafts, so the default follows their
  text by one rule: a loosening or a new status name in a 2.x minor release, a tightening first as an optional profile
  and the default in 3.0. One known exception: without `allChains`, a processor contract#ID such as `0x…#4246` is
  refused (`data.status: 'unsupported'`, a name of TapeAPI's own), where TAP-11 §2.1 says a client must accept it; pass
  `allChains: true` to resolve it on every chain as TAP-10 §4.1 says (this also queries the nodes of Base and X Layer). Private channels and groups use version 2 of their specs by default (`tape-channel/` and `tape-group/`
  labels; `labels: 'v1'` for a 1.x peer). See [Upgrading to 2.0](guides/upgrade-2.0.md).
- **Bounded agents** (2.0, experimental, **not usable on mainnet**). An agent may spend for a container, and the most it
  can lose is fixed by escrow channels and checkable on chain: the phase-1 checks
  (`{ enforcement: 'escrow-channel' }`), the holder's plan and close-out, the agent's spend limiter, and orders that
  resume after a restart with the keys and order records sealed. The escrow contract is not audited and not deployed,
  so this is checked on local chains and in tests only.
- **Prices in US dollars, paid in BEM, and reviews between containers** (2.0, experimental): the reference
  implementations of the TAP drafts #52 (TAPI-22 §3.6) and #54 (`@tapeapi/sdk/review`). No escrow is deployed, so
  nothing is charged.
- **Container agents, phase 0** (1.7 to 1.8, experimental): `@tapeapi/sdk/agent` (mandates, task threads, a read-only
  payment check, `forWallet`), `tapeapi-verify task` and [`examples/agent-service/`](../examples/agent-service/). See
  the [container agents guide](guides/container-agents.md).
- **Streamed usage you can check** (1.6, opt-in `requestUsage`) and **streamed AI receipts that fail when a stream is cut
  short or has content added** (1.5); see the [AI providers guide](guides/ai-providers.md#the-usage-of-a-streamed-chat-answer-three-ways).

- **Public service** at `https://api.tapeapi.fun`, TapeOut name `11.1013.tape`: eight free, signed
  methods, pinned to a block except `blockNumber` (block number, balances, token and NFT reads, pair price, BNB/USD, name lookup). See the
  [Public API guide](guides/public-api.md).
- **MCP server** at `https://api.tapeapi.fun/mcp`: the same eight methods as MCP tools for Claude, Cursor and any MCP
  client, added by URL with nothing to install. Every result is signed and carries a receipt anyone can verify against
  the chain. See the [MCP guide](guides/mcp.md).
- **Tape out your MCP server** (available, not a hosted service): a signing proxy you run in front of your own MCP
  server, with Node or as a Cloudflare Worker ([`examples/mcp-proxy/`](../examples/mcp-proxy/)), and holder console
  support for publishing its manifest. No third-party MCP server has been taped out yet. See
  [Tape out your own MCP server](guides/mcp.md#tape-out-your-own-mcp-server).
- **Public relay** at relay.tapeapi.fun (`12.1013.tape`) for end-to-end encrypted channels between containers (TAPI-26).
- **ChannelBus** on BNB Chain at `0x486110c35d9b90a9d6D85c8063A065f9e7b6b707`: a stateless, ownerless event bus that
  carries channel frames on-chain when no relay is wanted.
- **Playground** at [tapeapi.fun/playground](https://tapeapi.fun/playground/): resolve any service by name, see every
  check the SDK makes, call it, copy the code.
- **Status page** at [tapeapi.fun/status](https://tapeapi.fun/status/), with a monitor that is scheduled every 30 minutes but
  in practice runs about every 3 to 7 hours (GitHub delays scheduled runs on this repository) and opens a GitHub issue when a service is down or a delegation has fewer than 14 days left.
- **Docs** at [tapeapi.fun/docs](https://tapeapi.fun/docs/), in English and Chinese, generated from
  [`docs/guides/`](guides/).
- **Holder console** at [tapeapi.fun/console](https://tapeapi.fun/console/): take a service live, publish its manifest
  and sign its delegation from a phone wallet.
- **Specifications** TAPI-20 to TAPI-27 (TapeAPI's own specs; not TAPs). TAPI-20, TAPI-21 and TAPI-23 are Stable (v1);
  TAPI-26 v2 and TAPI-27 v2 are Stable (v2) and the SDK's default since 2.0, and their version 1 stays Stable (v1)
  (`labels: 'v1'`); TAPI-20 §3.5 (the service directory), TAPI-22 and TAPI-25 are Experimental. TAPI-20 to TAPI-27
  remain the basis of the compatibility promise.

### What 4.0 is

**4.0 has one theme: verify first, then pay.** Verification and payment stay in the same `@tapeapi/sdk`, and
nothing is removed. The verification side works with no payment code: the offline verification package
`@tapeapi/verify`, the review kit and `call()`. When you pay, the payment side is in the same package. The order is how
the pieces are meant to be used, not a check the SDK enforces. Paid calls (TAPI-22) stay experimental: the escrow
contract is **not audited and not deployed**.

**Correction, 2026-11-17:** 4.0 removes nothing and keeps everything in. The payment code, the payment names,
`./agent`, the root's `usdPricing` and the command-line tools stay in `@tapeapi/sdk`; there is no `@tapeapi/cli`.
`@tapeapi/verify` stays as a separate offline verification package that the SDK re-exports, and `@tapeapi/pay` stays
as another entry for the payment names that only re-exports them. The minimum Node version becomes 24 (decided
2026-11-17). `conform: false` and `labels: 'v1'` stay, deprecated (decided 2026-11-17). See
the [4.0 upgrade guide](guides/upgrade-4.0.md). The earlier plan is kept below, struck through:

~~4.0 has no date, and it comes no earlier than 2027-05-07. When it comes, it holds only removals and splits:~~

- ~~`conform: false` and `labels: 'v1'` are removed.~~
- ~~The payment code moves out of the SDK.~~
- ~~The command-line tools move to a separate package, `@tapeapi/cli`.~~
- ~~The minimum Node version becomes 24.~~

~~4.0 has no date, and it comes no earlier than 2027-05-07.~~ 4.0.0 was released on 2026-12-03 (decided 2026-12-03: release when ready, ahead of the date written before). It holds:

- Seven packages are released, on GitHub only (not npm), and the 0.x packages other than `@tapeapi/verify` depend on `@tapeapi/sdk ^4.0.0` (the SDK depends on `@tapeapi/verify` 0.1.0 exactly): `@tapeapi/verify`, `@tapeapi/sdk`, `@tapeapi/server`, `@tapeapi/interop`, `@tapeapi/passport`, `@tapeapi/policy-circuit` and `@tapeapi/pay` (`@tapeapi/verify` and `@tapeapi/pay` for the first time).
- The minimum Node version is 24; it is the one change that breaks compatibility. Every import, option and command of 3.0.0 keeps working, with the same results.
- Fees: TapeAPI takes no contribution or fee of any kind (docs only). Paid calls (TAPI-22) stay experimental; the escrow contract is not audited and not deployed.

A 0.x package becomes 1.0 only when all three of these hold: someone other than the owner has used it on mainnet, the head of the draft it follows has not changed for 60 days, and it has independent test vectors. No 0.x package became 1.0 in 4.0.0. In 4.0.0 the payment names get their own frozen package, `@tapeapi/pay` 0.1.0 (a re-export; the code stays in the SDK); nothing is deleted and every current import keeps working through all of 3.x and in 4.0. ~~4.0 is where the payment names leave `@tapeapi/sdk`.~~ (Withdrawn 2026-11-17: the payment names stay in `@tapeapi/sdk` in 4.0.) ~~4.0 is not released before 2027-05-07, and there is no earlier date.~~ (Changed 2026-12-03: 4.0.0 was released on 2026-12-03.)

Before 4.0, new capabilities were to ship as 0.x packages inside 3.x; none was released separately, and all of it is in 4.0.0. ~~After the 4.0 release the 3.x line gets security fixes for 3 months only.~~ 4.0.0 was released on 2026-12-03, earlier than the "no earlier than 2027-05-07" written before (decided 2026-12-03: release when ready). "3 months after 4.0" would then end 3.x on 2027-03-03, before 1.x and 2.x, so 3.x keeps the date the earlier promise gave at the least: security fixes until 2027-08-07 (3 months after 2027-05-07). See [SECURITY.md](../SECURITY.md#6-supported-versions); 2.x keeps its promise until 2027-05-06 and 1.x until 2027-04-12.

Two checkpoints decide how much more is done at all. On 2027-01-31: if at least 3 people are publicly running or implementing TapeAPI, and at least 1 CONFIRMED passport belongs to someone other than the owner, work goes on; otherwise the project goes into maintenance mode. On 2027-07-31 there is an archive checkpoint.

## 2. Next

- **The official TAP review.** We submitted fourteen TAP drafts for parts of TapeAPI's specs to TapeOut's TAP process
  ([TapeOutProtocol/TAPs](https://github.com/TapeOutProtocol/TAPs), TAP-01), all written against TAP-10: eight on
  2026-09-30 and 2026-10-01, two on the container-agent formats on 2026-10-04 and 2026-10-05, two on 2026-10-08, and two
  on 2026-10-13.
  Nine are merged as Drafts (merging is not adoption): the service identity and manifest as [TAP-11](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-11.md) ([#8](https://github.com/TapeOutProtocol/TAPs/pull/8), 2026-10-01),
  signed responses as [TAP-13](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-13.md) ([#10](https://github.com/TapeOutProtocol/TAPs/pull/10), 2026-10-04), and, on 2026-11-03, private channels as [TAP-14](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-14.md) ([#12](https://github.com/TapeOutProtocol/TAPs/pull/12)),
  MCP tools as service methods as [TAP-15](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-15.md) ([#16](https://github.com/TapeOutProtocol/TAPs/pull/16)), attested reads as [TAP-16](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-16.md) ([#18](https://github.com/TapeOutProtocol/TAPs/pull/18)), AI usage receipts as
  [TAP-17](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-17.md) ([#26](https://github.com/TapeOutProtocol/TAPs/pull/26)) and container agent mandates and task messages, phase 0, as [TAP-18](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-18.md) ([#47](https://github.com/TapeOutProtocol/TAPs/pull/47)), and, on 2026-11-10,
  private groups as [TAP-19](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-19.md) ([#20](https://github.com/TapeOutProtocol/TAPs/pull/20)) and proof-verified reads as [TAP-21](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-21.md) ([#28](https://github.com/TapeOutProtocol/TAPs/pull/28)).
  Of the other five, one is submitted (in review): payment vouchers (prices in US dollars, settled in BEM) [#52](https://github.com/TapeOutProtocol/TAPs/pull/52).
  Three are submitted, now draft PRs: evidence-backed reviews between containers [#54](https://github.com/TapeOutProtocol/TAPs/pull/54), escrow channels for paying container services (Standards) [#59](https://github.com/TapeOutProtocol/TAPs/pull/59) and container agent mandates
  enforced by escrow channels, phase 1, [#60](https://github.com/TapeOutProtocol/TAPs/pull/60). One, the agent member of the service manifest [#49](https://github.com/TapeOutProtocol/TAPs/pull/49), is closed. One more draft, an Information draft on a
  privacy map for container sites, messages and services, [#61](https://github.com/TapeOutProtocol/TAPs/pull/61), is closed. Follow-up edits to the
  merged drafts: [#51](https://github.com/TapeOutProtocol/TAPs/pull/51), [#53](https://github.com/TapeOutProtocol/TAPs/pull/53) and [#55](https://github.com/TapeOutProtocol/TAPs/pull/55) (to TAP-11) and [#56](https://github.com/TapeOutProtocol/TAPs/pull/56) (to TAP-13) were merged on 2026-11-03; thirteen
  more small edits, [#89](https://github.com/TapeOutProtocol/TAPs/pull/89) to [#101](https://github.com/TapeOutProtocol/TAPs/pull/101), are submitted, now draft PRs.
  The nine drafts that got numbers are named by number in our documents, with the pull request next to it; the others
  keep their pull request number until the editors number them.
- **Stable status names, after the review.** Once TAP-11 is in Review and its review period ends with no unresolved
  objection, we will consider raising `data.status`, `SiteStatus` and `svc.conform` to Stable. This is a
  consideration, not a promise, and it has no date.
- **A Standards TAP for the escrow interface, and the bounded-agents draft.** Both are submitted: the escrow interface
  as a Standards draft, [#59](https://github.com/TapeOutProtocol/TAPs/pull/59), and the draft for bounded agents (phase 1), [#60](https://github.com/TapeOutProtocol/TAPs/pull/60); both submitted, now draft PRs.
- **Escrow: audit, then deployment.** The audit candidate (v3) is in the repository; the first instance is planned to
  hold BEM (TAPI-22 §3.5). It stays undeployed until an independent audit is done, so no channel exists, no call is
  charged, and bounded agents run on local chains and in tests only.
- **Developer dashboard, full version.** A read-only *My services* page is live at https://tapeapi.fun/dashboard/ (add
  service names; see health, delegation expiry, links to try or renew). Next: list the circuits you hold automatically
  (needs an index), and renew and manage them from the same page.
- **npm packages** `@tapeapi/sdk` and `@tapeapi/server`. Today both install from each GitHub release (the SDK together with
  `@tapeapi/verify`, then the server), or are used from a clone of this repository.

## 3. Later

- **Bounded agents and paid calls on mainnet.** Both rely on the escrow (TAPI-22, `contracts/src/TapeAPIEscrow.sol`),
  which is written and tested but **not deployed**. It is not deployed without an independent third-party audit,
  and paid calls and bounded agents on mainnet cannot start before that. Until then every live method is free. TapeAPI takes no
  contribution or fee; the escrow contract in `contracts/src` (not audited, not deployed) still contains a contribution mechanism (`DEFAULT_CONTRIBUTION_BPS = 100`, `setContribution`, `treasuryAccrued`); it must be removed from the contract before any deployment. As written, it holds BEM first, with the USDT peg (Binance-Peg) and WBNB on demand. See [SECURITY.md](../SECURITY.md).
- **Container agents, phase 2: a spending vault.** An agent calling whitelisted contracts within per-call and total
  caps, with immediate revocation. It needs a new contract and an audit first.
- **Service directory.** A place to find services by what they do. It is for discovery only: resolution always goes
  to the chain, and a listing never changes what a client trusts.

## 4. What we will not do

- Take a contribution or fee of any kind, or give the operator a fee switch or a pause in the escrow
  ([FEES.md](FEES.md)).
- Make a client depend on an endpoint we run in order to resolve or verify a service. Resolution and verification stay
  free and on-chain.
- Let a directory or a listing override what the chain says.
- Fall back silently. A configuration the default resolution cannot follow (your own addresses, a local chain) is an
  error that names `conform: false`, never a quiet switch to another rule.
- Make input that resolves fail within 2.x just to keep up with a Draft. A tightening in the TAP texts is offered first
  as an optional profile, and becomes the default only in 3.0.

## 5. Having a say

Open an [issue](https://github.com/BruceLanLan/tapeapi/issues) for a feature or a service you need. A change to a
specification starts as a *spec proposal (TAPI)* issue; see [CONTRIBUTING.md](../CONTRIBUTING.md).

---

本页没有日期；章节里的顺序不是承诺，「接下来」与「更远」里的每一项也都不是承诺，可能不做。

## 1. 现在（已上线）

当前版本是 **4.0.0**（2026-12-03）：一个主题，先核验，再付钱；一项破坏性修改，Node.js 24 下限（见升级到 4.0 的指南与下面的「4.0 是什么」）。在它之前，3.0.0（2026-11-06）：五项破坏性修改（见升级到 3.0 的指南），以及三个实验性的新包（都是 0.1.0）：`@tapeapi/interop`、`@tapeapi/passport`、`@tapeapi/policy-circuit`；2.5.0（2026-11-06，2.x 的最后一版）新增（均为实验性）给运营方计费层的辅助函数（`ai.amountOf` 与 `ai.pricesOf` 重新公开，`ai.maxAmountOf`、`ai.maxPricesOf`、`ai.completionLimitOf`，以及旁路的两个变量）、`tapeapi reconcile` 的请求事实、授权书上限与本地限额（含 `--fail-on`，以及 `tapeapi-verify --save-requests`），以及所有 MCP 入口（含 `api.tapeapi.fun/mcp`）对 MCP 2026-07-28 的支持（更早版本的客户端得到与 2.4.0 相同的回答）；2.4.0（2026-10-21）在公共 Worker 的代码里新增实验性的 MCP 工具方法与 `/mcp/pinned` 端点（`api.tapeapi.fun` 运行这份代码，但要等有人手动设置 `MCP_TOOLS_SHA256` 才提供它们；持有人发布新清单之后，`11.1013.tape` 才声明它们）；2.3.0（2026-10-19）新增实验性的 `tapeapi init` 与 `tapeapi prices`、`tapeapi connect` 对 MCP 工具服务的支持，以及有上限的链上读取重试，2.2.0（2026-10-19）新增实验性的 `tapeapi receipts` 与 `tapeapi reconcile`，2.1.0（2026-10-17）新增实验性的 `tapeapi connect`，2.0.0（2026-10-12）起标准即默认。每一版加了什么见[更新日志](../CHANGELOG.md)；简要如下：

- **先核验，再付钱**（4.0，实验性的包）。签名可以只用 `@tapeapi/verify` 离线核对，在 Node 里或在浏览器里直接用、不需要构建：
  不联网、不读链。它只说明谁签的名；委托是否仍然有效要读链，由 SDK 来做。任何语言的实现都能用 `tapeapi-conform-run`
  （在 `vectors/` 里，在仓库检出里运行；不在 Release 里）对照测试向量自查；另有一份独立的 Python 实现 `spec/vectors/verify.py`，
  4.0.0 发布前 2,019 项检查全部一致。付款那一侧仍是实验性的：托管合约未经审计、未部署，不收任何费用，TapeAPI 也不收任何贡献或费用。
  见[离线核验](guides/zh-CN/verify.md)。
- **`@tapeapi/verify`：0.x 包，随 4.0.0 发布。** 离线核验核心（规范 JSON、计算摘要所需的十六进制与 ABI 小工具、签名恢复、EIP-191 / EIP-712 摘要）
  原样从 SDK 搬进 `@tapeapi/verify` 0.1.0（实验性）；SDK 转发它，SDK 导出的东西不变。它不在兼容承诺之内。
- **`@tapeapi/pay`：0.x 包，随 4.0.0 发布。** `@tapeapi/sdk/agent` 里付费相关的名字和根上的 `usdPricing` 命名空间，放进单独的包 `@tapeapi/pay` 0.1.0
  （实验性、冻结，不再加新的付费功能）。3.x 和 4.0 里代码仍在 SDK，本包转发它，所以每个名字都是 SDK 里的同一个对象，SDK 导出的东西不变。它不在兼容承诺之内。
- **标准即默认**（2.0）。不传任何选项，`createTapeAPI()` 就按 TapeOut 官方 TAP（TAP-10 v1.1 §3 至 §7 与 TAP-11 §2）解析服务：
  每次解析钉一个区块，链 ID 与持有人要所有节点一致；名字从未开通（`not-opened`）、未激活或付费到期（`unpaid`）、站点存储或付费
  合约换了实现（`store-changed`），都给出 TAP 里的状态（`e.data.status`；状态名只增不改；2.0 里仍是实验性的）。`conform: false`
  保留 1.x 的解析方式（已弃用，整个 3.x 与 4.0 保留）；`tapeapi-verify`、`tapeapi-mcp`、`tapeapi-doctor` 都接受 `--no-conform`。
  TAP-10 与 TAP-11 还是 Draft，默认按一条规则跟随它们的文本：放宽与新增状态名在 2.x 次版本里生效，收紧先作为可选 profile、
  默认到 3.0 才切。一个已知例外：不开 `allChains` 时，形如 `0x…#4246` 的"处理器合约#ID"会被拒绝（`data.status: 'unsupported'`，
  这是 TapeAPI 自己的名字），而 TAP-11 §2.1 要求接受它；传 `allChains: true` 即按 TAP-10 §4.1 读遍所有链解析（会同时访问
  Base 与 X Layer 的节点）。私密通道与群聊默认使用规范第 2 版
  （`tape-channel/`、`tape-group/` 标签；与 1.x 对端通信用 `labels: 'v1'`）。见[升级到 2.0](guides/zh-CN/upgrade-2.0.md)。
- **有界代理**（2.0，实验性，**主网不可用**）。代理可以替容器花钱，最多会亏多少由托管通道定死、可在链上核对：阶段 1 的核验
  （`{ enforcement: 'escrow-channel' }`）、持有人的计划与收尾、代理的累计限额器，以及重启后接着处理订单（钥匙与订单记录加密
  保存）。托管合约未经审计、未部署，所以只在本地链与测试中验证。
- **美元报价、BEM 结算，以及容器之间的评价**（2.0，实验性）：TAP 草稿 #52（TAPI-22 §3.6）与 #54（`@tapeapi/sdk/review`）的
  参考实现。托管合约没有部署，所以不收任何费用。
- **容器代理，阶段 0**（1.7 至 1.8，实验性）：`@tapeapi/sdk/agent`（授权书、任务线程、只读的付款核验、`forWallet`）、
  `tapeapi-verify task` 与 [`examples/agent-service/`](../examples/agent-service/)。见[容器代理指南](guides/zh-CN/container-agents.md)。
- **流式用量可核验**（1.6，可选的 `requestUsage`）与**被截断或被追加内容的流不再核验通过**（1.5）；见
  [AI 服务方指南](guides/zh-CN/ai-providers.md#流式-chat-的用量三条路)。

- **公共服务** `https://api.tapeapi.fun`，TapeOut 名称 `11.1013.tape`：八个免费、签名的方法（除 `blockNumber` 外都锚定区块）
  （区块号、余额、代币与 NFT 读取、交易对价格、BNB/USD、名称查询）。见[公共 API 指南](guides/zh-CN/public-api.md)。
- **MCP 服务器** `https://api.tapeapi.fun/mcp`：同样的八个方法作为 Claude、Cursor 和任何 MCP 客户端的工具，按网址添加，
  无需安装。每个结果都有签名，并附带任何人都能对照链上核验的回执。见 [MCP 指南](guides/zh-CN/mcp.md)。
- **Tape out 你的 MCP 服务器**（可以使用，不是托管服务）：你自己运行、放在自己 MCP 服务器前面的签名代理，可用 Node
  运行或部署成 Cloudflare Worker（[`examples/mcp-proxy/`](../examples/mcp-proxy/)），持有人控制台支持发布它的清单。目前还没有
  任何第三方 MCP 服务器被 tape out。见 [Tape out 你自己的 MCP 服务器](guides/zh-CN/mcp.md#tape-out-你自己的-mcp-服务器)。
- **公共中继** relay.tapeapi.fun（`12.1013.tape`），用于容器之间的端到端加密通道（TAPI-26）。
- **ChannelBus** 已部署在 BNB Chain，地址 `0x486110c35d9b90a9d6D85c8063A065f9e7b6b707`：无状态、无所有者的事件总线，
  不想用中继时在链上承载通道帧。
- **调试台** [tapeapi.fun/playground](https://tapeapi.fun/playground/)：按名称解析任意服务，查看 SDK 做的每一项核对，
  调用并复制代码。
- **状态页** [tapeapi.fun/status](https://tapeapi.fun/status/)，配有定时监控，排的是每 30 分钟一次，实际约每 3 到 7 小时才运行一次（GitHub 对这个仓库推迟定时任务）：服务挂了或委托不足 14 天到期时
  自动开 GitHub issue。
- **手册** [tapeapi.fun/docs](https://tapeapi.fun/docs/)，中英双语，由 [`docs/guides/`](guides/) 生成。
- **持有人控制台** [tapeapi.fun/console](https://tapeapi.fun/console/)：用手机钱包让服务上线、发布清单、签署委托。
- **规范** TAPI-20 至 TAPI-27（TapeAPI 自己的规范，不是 TAP）。TAPI-20、TAPI-21、TAPI-23 为 Stable (v1)；TAPI-26 v2 与
  TAPI-27 v2 为 Stable (v2)，2.0 起是 SDK 的默认，它们的第 1 版仍为 Stable (v1)（`labels: 'v1'`）；TAPI-20 §3.5（服务目录）、
  TAPI-22 与 TAPI-25 为实验性。TAPI-20 至 TAPI-27 仍是兼容承诺的依据。

### 4.0 是什么

**4.0 只有一个主题：先核验，再付钱。** 核验和付款都在同一个 `@tapeapi/sdk` 里，什么都不删。核验这一侧不需要付款代码也能用：
离线核验包 `@tapeapi/verify`、评价工具和 `call()`。要付钱时，付款那一侧就在同一个包里。这是使用的顺序，不是 SDK 强制的检查。
付费调用（TAPI-22）仍是实验性的：托管合约**未经审计、未部署**。

**2026-11-17 更正：** 4.0 什么都不删，全部融合。付费相关的代码、付费名字、`./agent`、根上的 `usdPricing` 和命令行工具都留在
`@tapeapi/sdk`；没有 `@tapeapi/cli`。`@tapeapi/verify` 作为单独的离线核验包保留，SDK 转发它；`@tapeapi/pay` 作为付费名字的另一个入口
保留，只做转发。最低 Node 版本改为 24（2026-11-17 已定）；`conform: false` 与 `labels: 'v1'` 保留，仍是弃用状态（2026-11-17 已定）。见
[4.0 升级指南](guides/zh-CN/upgrade-4.0.md)。原先的计划保留在下面，加删除线：

~~4.0 没有日期，且不早于 2027-05-07。它来的时候，只含移除和拆分：~~

- ~~移除 `conform: false` 与 `labels: 'v1'`。~~
- ~~付费相关的代码移出 SDK。~~
- ~~命令行工具拆成单独的包 `@tapeapi/cli`。~~
- ~~最低 Node 版本变为 24。~~

~~4.0 没有日期，且不早于 2027-05-07。~~ 4.0.0 已于 2026-12-03 发布（2026-12-03 决定：准备好就发，早于之前写的日期）。它包括：

- 发布七个包，只发 GitHub，不发 npm，除 `@tapeapi/verify` 外的 0.x 包依赖 `@tapeapi/sdk ^4.0.0`（SDK 精确依赖 `@tapeapi/verify` 0.1.0）：`@tapeapi/verify`、`@tapeapi/sdk`、`@tapeapi/server`、`@tapeapi/interop`、`@tapeapi/passport`、`@tapeapi/policy-circuit`、`@tapeapi/pay`（`@tapeapi/verify` 与 `@tapeapi/pay` 是第一次发布）。
- 最低 Node 版本为 24，这是唯一破坏兼容的改动；3.0.0 的每种 import、选项和命令照常可用，结果相同。
- 费用：TapeAPI 不收任何贡献或费用（只改文档）。付费调用（TAPI-22）仍是实验性的；托管合约未经审计、未部署。

0.x 的包要转为 1.0，下面三条必须都满足：有不是所有者的人在主网上用过它；它跟随的草案头 60 天没有变；它有独立的测试向量。4.0.0 里没有一个 0.x 包转为 1.0。付费相关的名字在 4.0.0 有自己的冻结包 `@tapeapi/pay` 0.1.0（只做转发，代码仍在 SDK）；什么都不删除，现在的每一种 import 在整个 3.x 和 4.0 里都照常可用。~~付费相关的名字到 4.0 才离开 `@tapeapi/sdk`。~~（2026-11-17 已作废：4.0 里付费名字照旧留在 `@tapeapi/sdk`。）~~4.0 不早于 2027-05-07，没有更早的日期。~~（2026-12-03 改：4.0.0 已于 2026-12-03 发布。）

4.0 之前，新能力原本在 3.x 里以 0.x 的包发布；它们都没有单独发布，全部在 4.0.0 里。~~4.0 发布之后，3.x 只再获得 3 个月的安全修复。~~4.0.0 于 2026-12-03 发布，早于之前写的「不早于 2027-05-07」（2026-12-03 决定：准备好就发）。照「4.0 发布后 3 个月」算，3.x 会在 2027-03-03 停止修复，比 1.x 和 2.x 还早，所以 3.x 按原先承诺至少能得到的日期算：安全修复到 2027-08-07（2027-05-07 之后 3 个月）。见 [SECURITY.md](../SECURITY.md#6-supported-versions)；2.x 仍到 2027-05-06，1.x 仍到 2027-04-12。

两个检查日决定之后还做多少。2027-01-31：如果至少 3 个人公开地在运行或实现 TapeAPI，并且至少有 1 个不属于所有者的 CONFIRMED 护照，就继续；否则进入维护模式。2027-07-31 是归档检查日。

## 2. 接下来

- **官方 TAP 评审。** 我们就 TapeAPI 规范的部分内容向 TapeOut 的 TAP 流程（[TapeOutProtocol/TAPs](https://github.com/TapeOutProtocol/TAPs)，TAP-01）
  提交了 14 份草稿，一律按 TAP-10 写：8 份在 2026-09-30 至 10-01，2 份关于容器代理格式在 2026-10-04 与 10-05，2 份在 2026-10-08，
  2 份在 2026-10-13。
  其中 9 份已合并为 Draft（合并不等于被采纳）：服务身份与清单 [TAP-11](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-11.md)（[#8](https://github.com/TapeOutProtocol/TAPs/pull/8)，2026-10-01）、
  签名响应 [TAP-13](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-13.md)（[#10](https://github.com/TapeOutProtocol/TAPs/pull/10)，2026-10-04），以及 2026-11-03 合并的私密通道 [TAP-14](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-14.md)（[#12](https://github.com/TapeOutProtocol/TAPs/pull/12)）、
  MCP 工具作为服务方法 [TAP-15](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-15.md)（[#16](https://github.com/TapeOutProtocol/TAPs/pull/16)）、多家交叉验证读取 [TAP-16](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-16.md)（[#18](https://github.com/TapeOutProtocol/TAPs/pull/18)）、AI 用量回执 [TAP-17](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-17.md)（[#26](https://github.com/TapeOutProtocol/TAPs/pull/26)）、
  容器代理授权书与任务消息（阶段 0）[TAP-18](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-18.md)（[#47](https://github.com/TapeOutProtocol/TAPs/pull/47)），以及 2026-11-10 合并的
  私密群聊 [TAP-19](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-19.md)（[#20](https://github.com/TapeOutProtocol/TAPs/pull/20)）、证明核验读取 [TAP-21](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-21.md)（[#28](https://github.com/TapeOutProtocol/TAPs/pull/28)）。
  另 5 份中，1 份已提交（评审中）：付费凭证（美元报价、BEM 结算）[#52](https://github.com/TapeOutProtocol/TAPs/pull/52)。
  3 份已提交、目前转为 draft PR：有证据的容器间评价 [#54](https://github.com/TapeOutProtocol/TAPs/pull/54)、支付容器服务的托管通道（Standards）[#59](https://github.com/TapeOutProtocol/TAPs/pull/59)、
  由托管通道强制执行的容器代理授权书（阶段 1）[#60](https://github.com/TapeOutProtocol/TAPs/pull/60)。清单里的代理成员 [#49](https://github.com/TapeOutProtocol/TAPs/pull/49) 已关闭。另有 1 份 Information 草稿 [#61](https://github.com/TapeOutProtocol/TAPs/pull/61)（容器网站、消息与服务的隐私地图），
  已关闭。对已合并草稿的后续修改：对 TAP-11 的 [#51](https://github.com/TapeOutProtocol/TAPs/pull/51)、[#53](https://github.com/TapeOutProtocol/TAPs/pull/53)、[#55](https://github.com/TapeOutProtocol/TAPs/pull/55) 与对 TAP-13 的 [#56](https://github.com/TapeOutProtocol/TAPs/pull/56) 已于 2026-11-03 合并；
  另有 13 份小修改 [#89](https://github.com/TapeOutProtocol/TAPs/pull/89) 至 [#101](https://github.com/TapeOutProtocol/TAPs/pull/101) 已提交，目前转为 draft PR。
  拿到编号的九份草稿，我们的文档按编号称呼并在旁边附上拉取请求号；其余的仍按拉取请求号称呼，直到编辑给它们编号。
- **评审之后再考虑稳定的状态名。** TAP-11 进入 Review、评审期满且没有未解决的异议之后，我们再考虑把 `data.status`、`SiteStatus`
  与 `svc.conform` 升为 Stable。这是"考虑"，不是承诺，也没有日期。
- **托管接口的 Standards TAP 与有界代理草稿。** 两份都已提交：规定托管接口的 Standards 草稿 [#59](https://github.com/TapeOutProtocol/TAPs/pull/59)，有界代理（阶段 1）的草稿
  [#60](https://github.com/TapeOutProtocol/TAPs/pull/60)；均已提交，目前转为 draft PR。
- **托管合约：先审计，再部署。** 送审候选版（v3）已在仓库，首个实例计划托管 BEM（TAPI-22 §3.5）。独立审计完成之前一直不部署，
  所以不存在任何通道、不收任何费用，有界代理只在本地链与测试中可用。
- **开发者控制台（完整版）。** 只读版*我的服务*已在 https://tapeapi.fun/dashboard/ 上线（添加服务名，查看健康、
  委托到期、试用和续期链接）。接下来：自动列出你持有的电路（需要索引），并在同一页面完成续期与管理。
- **npm 包** `@tapeapi/sdk` 与 `@tapeapi/server`。目前两者都从每个 GitHub Release 安装（SDK 与 `@tapeapi/verify` 一起装，再装服务端包），或在本仓库的克隆目录里使用。

## 3. 更远

- **有界代理与付费调用上主网。** 两者都依赖托管合约（TAPI-22，`contracts/src/TapeAPIEscrow.sol`），它已写好并有测试，但
  **未部署**。没有独立第三方审计就不部署，主网上的付费调用与有界代理在那之前不会开始。在此之前所有线上方法都免费。
  TapeAPI 不收任何贡献或费用；`contracts/src` 里的托管合约（未经审计、未部署）仍带一个贡献机制（`DEFAULT_CONTRIBUTION_BPS = 100`、`setContribution`、`treasuryAccrued`）；任何部署之前，必须先把它从合约里删掉。按现在的写法，它首先托管 BEM，USDT 锚定币（Binance-Peg）与 WBNB 按需。
  见 [SECURITY.md](../SECURITY.md)。
- **容器代理阶段 2：支出金库。** 让代理在单次与总额上限内调用白名单上的合约，并能立即撤销。需要新合约，也要先审计。
- **服务目录。** 按功能查找服务的地方，只用于发现：解析永远以链上为准，登记与否不改变客户端信任什么。

## 4. 我们不会做的事

- 收任何贡献或费用，或给托管合约加运营方费率开关或暂停开关（[FEES.md](FEES.md)）。
- 让客户端必须经过我们运营的端点才能解析或验证服务。解析与验证始终免费、在链上完成。
- 让目录或登记凌驾于链上事实之上。
- 悄悄降级。默认解析方式跟不上的配置（自定义地址、本地链）一律报错并写明 `conform: false`，绝不悄悄换一套规则。
- 为追赶一份 Draft 而在 2.x 里让原本能解析的输入失败。TAP 文本的收紧只先作为可选 profile 提供，默认到 3.0 才切换。

## 5. 参与决定

需要某个功能或服务，请开 [issue](https://github.com/BruceLanLan/tapeapi/issues)。规范改动从 *spec proposal (TAPI)*
issue 开始，见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
