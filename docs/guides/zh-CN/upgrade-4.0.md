# 从 3.x 升级到 4.0

本页写的是 4.0.0。4.0.0 之后仍未定的地方，本页直接写明（见「还没有定的事」）。

**4.0 不删任何导出。** 你在 3.x 里从 `@tapeapi/sdk` 用到的每个名字、选项、子路径和命令，在 4.0 里照旧可用，导入写法不变。付款代码、
付款名字、`./agent`、根上的 `usdPricing` 和命令行工具都留在 `@tapeapi/sdk`；命令行工具不拆成单独的包。本页的早先版本（3.3 候选）
写的是 4.0 要把付款代码和命令行工具搬出 SDK、删除两个选项。这个计划已在 2026-11-17 收回。

**4.0 只有一个主题：先核验，再付钱。** 核验和付款都在同一个 `@tapeapi/sdk` 里，什么都不删。核验这一侧不需要付款代码也能用：
离线核验包 `@tapeapi/verify`、评价工具和 `call()`。要付钱时，付款那一侧就在同一个包里。这是使用的顺序，不是 SDK 强制的检查。
付费调用（TAPI-22）仍是实验性的：托管合约**未经审计、未部署**。

4.0 新增的东西见「4.0 新增了什么」：离线核验包 `@tapeapi/verify`、`@tapeapi/pay` 这个入口、评价工具和 `call()` 不再需要付款代码，
以及 `payment` 选项。

## 检查你的项目

- **`tapeapi-doctor --upgrade-4.0 [目录]`**（或 `tapeapi doctor --upgrade-4.0 [目录]`）读取项目源码（默认当前目录），只列出 4.0 会变的
  东西，并附上对应小节的链接。导入付款名字、调用 `tapeapi-*` 命令都不算发现，因为两者都留着。它只读文件：不联网，不改任何文件。它跳过
  `node_modules`、除 `.github` 以外的点目录和符号链接。它读的是文本而不是解析后的程序，所以注释也可能被列出，经变量传递的名字会漏掉。
  退出码：0 没有发现，1 有发现，2 用法错误。`--json` 以 JSON 输出发现。
- **弃用提示。** 提示是 stderr 上的一行，每个进程每种只写一次，以 `[tapeapi] DEPRECATED` 开头。提示从不改变 stdout、返回值或 SDK
  写出的任何 JSON。设置 `TAPEAPI_NO_DEPRECATION=1` 可以全部关掉（它也让 `conform: false` 的警告不上控制台；你传入的 `onWarning`
  照样收到）。3.3 里劝你传付款代码的三条提示（`review-payment-kit`、`usd-pricing`、`agent-kit-plans`）都已收回：它们说的那几条路径都留着。

## 每个名字在 4.0 照旧可用

本节的每个名字在 4.0 里和 3.x 一样可用，导入写法不变。这里没有要改的地方。

### 付款名字

付款名字照旧在 `@tapeapi/sdk/agent` 里，命名空间 `usdPricing` 照旧在 SDK 根上。`@tapeapi/pay` 转发其中每一个，对象相同（`===` 成立，
错误仍是 SDK 的 `TapeAPIError`），只是同一批名字的另一个入口。从哪个导入都行，4.0 里两种都能用。`@tapeapi/pay` 0.1.0 随 4.0.0
第一次发布，只在 GitHub 上，不在 npm 上。

```js
// 3.x 和 4.0：两种都能用，对象相同
import { createPaymentKit, createSpendLimiter } from '@tapeapi/sdk/agent'
import { usdPricing } from '@tapeapi/sdk'
import { createPaymentKit as sameKit, usdPricing as samePricing } from '@tapeapi/pay'
```

这些名字按所在文件列出。每一个在 4.0 里都照旧可以从 `@tapeapi/sdk/agent` 导入，也可以从 `@tapeapi/pay` 导入。

- **付款工具与花费限额器**（`agent-pay.js`，44 个）：`createPaymentKit`、`paymentOrder`、`encodeContent`、`decodeContent`、
  `checkAssetAttachment`、`describeTx`、`SENT_TOPIC`、`TRANSFER_TOPIC`、`ATTACHMENT_STALE_S`、`ATTACHMENT_CROWDED`、`MAX_ATTACHMENTS`、
  `INBOX_PAGE_MAX`、`PENDING_WINDOW_BLOCKS`、`ATTACHMENT_RESULTS`、`TRANSFER_SELECTOR`、`EXECUTE_SELECTOR`、`escrowPlan`、
  `ESCROW_PLAN_PATHS`、`MAX_SESSION_S`、`closeOutPlan`、`planApplied`、`sessionHistory`、`sessionEntry`、`EXECUTE_FEE_SELECTOR`、
  `closeOutNext`、`closeOutSent`、`CLOSE_OUT_STATE_VERSION`、`CLOSE_OUT_RESEND_S`、`CLOSE_OUT_STAGES`、`createSpendLimiter`、
  `spendDecision`、`spendRecheck`、`spendPin`、`spendRecord`、`SPEND_REFUSALS`、`SPEND_STOPS`、`SPEND_RECORD_VERSION`、
  `SPEND_DEFAULT_CALL_PRICE_PERCENT`、`spendResume`、`SPEND_RESUME_REFUSALS`、`spendStatement`、`spendEvidence`、
  `SPEND_EVIDENCE_PROBLEMS`、`SPEND_EVIDENCE_WARNINGS`。
- **密钥保险箱**（`agent-vault.js`，13 个）：`passphraseKeyVault`、`keyVaultKey`、`keyVaultSeal`、`keyVaultOpen`、`keyVaultParse`、
  `keyVaultAad`、`spendKeyContext`、`KEY_VAULT_VERSION`、`KEY_VAULT_SCRYPT`、`KEY_VAULT_SALT_BYTES`、`KEY_VAULT_NONCE_BYTES`、
  `KEY_VAULT_MIN_PASSPHRASE`、`KEY_VAULT_PREFIX`。
- **执行后端**（`enforcement.js`，2 个）：`ENFORCEMENTS`、`enforcementBackend`。
- **x402 批量结算原型**（`x402-batch.js`，23 个）：`ENFORCEMENT_X402_BATCH`、`X402_SETTLEMENT`、`X402_PERMIT2_COLLECTOR`、`PERMIT2`、
  `X402_SPEC_COMMIT`、`X402_MIN_WITHDRAW_DELAY_S`、`X402_MAX_WITHDRAW_DELAY_S`、`X402_DEFAULT_MAX_WITHDRAW_DELAY_S`、
  `X402_DEFAULT_SESSION_S`、`X402_EOA_ONLY`、`x402ChannelConfig`、`x402ChannelId`、`x402VoucherDigest`、`x402ClaimBatchDigest`、
  `permit2DomainSeparator`、`x402DepositDigest`、`x402Tx`、`x402ChannelState`、`x402CheckPayer`、`x402Terms`、`x402VoucherSigner`、
  `x402Payer`、`x402Acceptance`。
- **美元报价**（SDK 根）：命名空间 `usdPricing`，与 `@tapeapi/pay` 的是同一个对象。

### 选项 `conform: false`

`conform: false`（以及 `conform: null`）是 1.x 的解析，2.0 起弃用，整个 3.x 保留。4.0.0 里它照旧保留，类型 `ConformOff`，以及
`tapeapi-doctor`、`tapeapi-mcp`、`tapeapi-verify` 的 `--no-conform` 旗标也都保留（2026-11-17 已定）。它仍是弃用状态：2.0 加的那条警告
（`[tapeapi] DEPRECATED: conform: false is the 1.x resolution …`）文字不变，其中「最早 4.0 才移除」这句无论如何都成立。想现在就换掉，
不传 `conform` 即可（TAP-10 解析，2.0 起的默认）。

| 3.x | 4.0.0 |
|---|---|
| `createTapeAPI({ conform: false })`、`conform: null` | 照样接受，警告相同 |
| `ConformOff`（类型） | 不变 |
| `--no-conform` | 不变 |

用 `dev: true` 建的客户端按 1.x 的方式读取，并没有弃用：如果你传的是 `dev: true, conform: false`，可以去掉 `conform: false`，行为不变。

### 选项 `labels: 'v1'`

`labels: 'v1'` 选的是通道和群组的 TAPI-26/27 第 1 版标签（`TAP-26/…`、`TAP-27/…`），2.0 起弃用。4.0.0 里它照旧保留，类型 `Labels`
仍是 `'v1' | 'v2'`（2026-11-17 已定）。新建的通道和群组应当用 2.0 起默认的 `'v2'`；`'v1'` 用来打开 v1 建立的通道、恢复 v1 的群组，因为
群组的标签终身不变。

| 3.x | 4.0.0 |
|---|---|
| 任何通道或群组函数上的 `{ labels: 'v1' }`（`createInvite`、`createGroup`、`inboxRoom`、`openFromInbox` 等） | 照样接受 |
| `Labels`（类型）`'v1' \| 'v2'` | 不变 |

通道两端、群组所有成员必须用同一个版本。传入 `'v1'`（或使用 v1 的通道、群组）会写出 `labels-v1` 提示。

### 命令行工具

SDK `bin` 字段里的四个命令在 3.x 和 4.0 里都留在 `@tapeapi/sdk`；没有单独的命令行包。运行它们的脚本和 CI 文件不用改。

| 3.x | 4.0 |
|---|---|
| `tapeapi` | `@tapeapi/sdk`，不变 |
| `tapeapi-doctor` | `@tapeapi/sdk`，不变 |
| `tapeapi-mcp` | `@tapeapi/sdk`，不变 |
| `tapeapi-verify` | `@tapeapi/sdk`，不变 |

## 选项 `payment`

有三个 SDK 函数接受 `payment` 选项（3.3 新增；同一个对象可以同时给三者用）。它是可选的，4.0 里也一直可选。不传时，每个函数都和 3.2
一样工作，不发提示。

### 评价工具 `createReviewKit`

`readReviewMessages` 读取 TapeSend 收件箱：收件箱的计数和分页、每条消息的载荷、是否已终结、发送钱包。这些都是严格读链，不签名、
不发送、不付款。评价工具用 SDK 核心自己的收件箱读取器来读，所以不需要付款代码，也不发提示。不用改：

```js
import { createReviewKit } from '@tapeapi/sdk/review'
const reviews = createReviewKit(api)
```

`payment.createPaymentKit` 照样接受。传了它，就用它建的付款工具读收件箱，结果相同。

### 代理工具 `createAgentKit`

`holderPlan`、`closeOut`、`closeOutStep` 用托管计划构造持有人的未签名交易。没有 `payment.escrowPlan`、`payment.closeOutPlan`、
`payment.closeOutNext` 时，代理工具和以前一样用 SDK 自带的，不发提示。传了的计划就用传入的。不用改：

```js
import { createAgentKit } from '@tapeapi/sdk/agent'
const kit = createAgentKit(api)
```

### 美元报价：`call()`

以美元标价的方法（清单里有 `usdPricing`）按草案的核验来计价：清单成员、换算、报价、在一个钉块上读的参考汇率、计费记录。它们都是纯函数、
常量和严格读链，SDK 核心有自己的一份（与根上 `usdPricing` 命名空间里的对象相同），所以客户端不需要付款代码，也不发提示。以代币标价的
方法完全不用它们。不用改：

```js
import { createTapeAPI } from '@tapeapi/sdk'
const api = createTapeAPI()
```

`payment.usdPricing` 照样接受，`api.forChain()` 会把它传下去。传与不传，结果都一样。

## 4.0 新增了什么

- **`@tapeapi/verify`**（实验性，0.x），离线核验包：规范 JSON、摘要要用的 hex 与 ABI 工具，以及签名的核验那一侧；不联网，不用任何
  `node:` 模块，所以同一批文件在 Node 和浏览器里都能跑（见[离线核验](verify.md)）。它是多出来的一个包，不是删减：SDK 依赖它，SDK 的
  `canon`、`abi`、`sig` 入口转发同一批函数，`TapeAPIError` 在两个包里是同一个类。
- **`@tapeapi/pay`**，付款名字的另一个入口：只从 SDK 转发，对象相同（见「付款名字」）。
- **评价工具和 `call()` 不再需要付款代码**：它们用到的收件箱读取器和美元报价已在 SDK 核心里（见「选项 `payment`」）。
- **`payment` 选项**：`createReviewKit`、`createAgentKit`、`createTapeAPI` 都可以传入自己的实现；可选。

## Node 24

4.0 需要 Node.js 24 或更高；3.x 需要 22 或更高。这一点 2026-11-17 已定，而且它是 4.0 里唯一让一部分用户不能再用的改动：
不再支持 Node 22。每个包的 `engines` 都写 `"node": ">=24"`。和 3.0 一样，运行时不检查版本，所以在较旧的 Node 上安装只会警告（除非开了
npm 的 `engine-strict`）。浏览器、Deno、Bun、Cloudflare Workers 不读 `engines`。如果你自己的 `package.json` 里 `engines.node` 允许低于
24 的 Node，体检会列出来。这一项没有选项：要留在 Node 22，就留在 3.x。

## 还没有定的事

- 本地链、分叉链，以及 TAP-10 没有列出地址的测试链，长期用什么（今天靠 `conform: false` 或 `dev: true`）。
- v1 群组怎样迁移到 v2，`spec/vectors/` 里的 v1 向量是否保留。
- `@tapeapi/sdk` 的 `./connect` 子路径是否保留。

## 支持期

4.0.0 于 2026-12-03 发布，早于之前写的「不早于 2027-05-07」（2026-12-03 决定：准备好就发）。照「4.0 发布后 3 个月」算，3.x 会在 2027-03-03 停止修复，比 1.x 和 2.x 还早，所以 3.x 按原先承诺至少能得到的日期算：安全修复到 2027-08-07（2027-05-07 之后 3 个月）。2.x 到 2027-05-06、1.x 到 2027-04-12 的承诺照旧。按 3.x 文档写的代码，在每个
3.x 版本里都照常可用。完整政策见 [SECURITY.md](../../../SECURITY.md)。
