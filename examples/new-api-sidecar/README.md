# new-api-sidecar — 给 new-api 中转站的一键签名包 / one-command signing for new-api relays

[中文](#中文) · [English](#english)

规范 / Specification: 清单字段 `ai` 见 [TAPI-20 §3.9](../../spec/TAPI-20.md)，用量回执见 [TAPI-21 §3.5](../../spec/TAPI-21.md)（英文为准）。
旁路本身的说明（格式、回执、哈希、金额算法）见 [examples/ai-proxy](../ai-proxy/README.md)。

## 中文

**给谁**：已经用 [new-api](https://github.com/QuantumNous/new-api) 运营 AI 接口的中转站，并且在上游服务商的条款范围内合规经营。

**做什么**：在 new-api **前面**加一个签名旁路（`@tapeapi/server/ai-proxy`），new-api 本身一个字节都不改：

```
用户（官方 SDK、Claude Code、Codex……）
   │ https://api.example.com   ← 你的反向代理终结 TLS
   ▼
tapeapi-sidecar:8080    /v1/* 逐字节透传，为每个回答签一份用量回执
   │ http://new-api:3000/v1
   ▼
new-api:3000            渠道、令牌、额度、倍率、计费全部照旧
```

你得到：链上身份（一枚 TapeOut 电路的容器）、钉在链上的接口地址与价目表、每次调用一份签名的用量回执（模型、token 数、金额、
请求与回应的哈希）。**你的用户不用改代码**：照旧用 new-api 发给他们的令牌和官方 SDK，只是 base URL 指向旁路。

旁路放在 new-api **前面**而不是里面：new-api 的插件接口只管异步任务，文本转发没有钩子；而且这样签的是**你对终端用户**的价格与用量。
**TapeAPI 永远不替你托管旁路**：它经手你用户的 API 密钥，只能由你自己运行。

### 5 分钟上线

还没准备好花钱？先在本机跑一遍本地试跑（不需要密钥、电路，也不花钱）：先在仓库根目录运行 `npm ci --no-audit --no-fund`，再运行
`node examples/relay-trial/trial.mjs`。下面每一步做完都可以用 `tapeapi-doctor`（实验性）检查，它会说清缺什么、去哪做、下一条命令。
它随 SDK 发布包提供，在任何目录都能运行：`npx -y --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz tapeapi-doctor <你的名字或旁路地址>`；
在本目录（`examples/new-api-sidecar`）里也可以用检出自带的 `node ../../sdk/bin/tapeapi-doctor.js`。逐步清单见 [AI 服务方指南 · 从零到上线](../../docs/guides/zh-CN/ai-providers.md#从零到上线)。

前提：一台装了 Docker 与 Docker Compose 2.17 或更高版本的服务器；一个域名和你已有的 HTTPS 反向代理（Nginx、Caddy、1Panel、宝塔都行）；
一枚已开通容器的 TapeOut 电路（在 tapeout.net 购买）；本仓库的检出（镜像由它构建）：

```sh
git clone https://github.com/BruceLanLan/tapeapi.git && cd tapeapi/examples/new-api-sidecar
```

**1. 填 `.env` 和价目表**

```sh
cp env.example .env && chmod 600 .env        # SESSION_SECRET 刻意留空，用 openssl rand -hex 32 生成；PUBLIC_URL 填旁路的 https 地址（只到域名，不带路径）
cp models.example.json models.json           # 改成你自己的模型与价格
```

`models.json` 是发布到链上的价目表（TAPI-20 §3.9 冻结的 `prices[]` 格式）：每个模型一个 `id`，可选 `aliases`（上游报告的其它名称，
如带日期的版本）和 `formats`（限定 API 格式），`prices` 按币种各一项（BEM、BNB、USDT、USDC、ETH、USD1，或仅作展示的 USD），
价格按每百万 token 给出 `input`、`output`，可选 `cacheRead`、`cacheWrite`、`cacheWrite1h`、`reasoning`。示例里的价格只是示例，
不是任何厂商的真实价格。回执按**上游报告的** model 精确匹配 `id` 或别名：如果你在 new-api 里设了“模型重定向”，上游报告的可能是
重定向后的名字，把它也写进 `aliases`，否则那些回答的回执里 `prices` 为 `null`（旁路日志会提示一次）。
表写错时旁路不会崩溃，而是进入设置模式，日志和 `/tapeapi/v1/health` 用一句话说明哪个文件的哪条规则不对。

**`FORMATS`（请设置）**：在 `.env` 里写你的 new-api **真正提供**的 API 格式，逗号分隔：`openai-chat`、`openai-responses`、
`anthropic-messages`、`openai-embeddings`，或 `all`（四种）。清单是链上的公开声明，只有这里选的格式写进清单、签发回执；渠道只兼容
OpenAI Chat 的中转站写 `FORMATS=openai-chat`，清单就不会声明你并不提供的格式。`env.example` 里留空由你来选：未设时按 `all`
（四种格式，与 2.0.0 发布的相同）运行，并在启动日志（`WARNING  FORMATS is not set, ...`）与 `/tapeapi/v1/health` 的 `warning` 里点名
`FORMATS` 与可选值；写了不认识的名字，旁路停在设置模式并点名 `FORMATS`；价目表里某个模型的 `formats` 写了没启用的格式（示例价目表的 `text-embedding-3-small` 限定为
`openai-embeddings`），也停在设置模式并指出是哪个模型。没启用的格式的计量路径（如 `/v1/messages`）不在清单里，旁路直接答
HTTP 400（`bad_path`，带 `x-tapeapi-sidecar-error: 1`），消息点名该格式与 `FORMATS`，**不转发给 new-api**，也不会无回执地悄悄
回答；`/v1/models`、`count_tokens` 等非计量路径照旧透传。

**从 2.0.0 升级**：旧部署的 `.env` 里没有 `FORMATS`，升级后旁路照常服务，仍发布 2.0.0 的四种格式，只是日志与 health 多一条警告。
请在 `.env` 里只写 new-api 真正提供的格式（只兼容 OpenAI Chat 的中转站写 `FORMATS=openai-chat`；确实四种都提供就写 `FORMATS=all`，
警告随之消失），然后 `docker compose up -d` 重启。

**2. 启动**

```sh
docker compose up -d
docker compose logs -f tapeapi-sidecar      # 第一次会显示 SETUP MODE 和缺少的变量，这是正常的
```

两个服务都只监听宿主机回环地址：旁路 `127.0.0.1:8080`，new-api `127.0.0.1:3000`。在你的反向代理里配置两个主机名：

- `PUBLIC_URL`（如 `api.example.com`）→ `127.0.0.1:8080`：所有 API 流量都走这里；
- new-api 的网页控制台（如 `console.example.com`）→ `127.0.0.1:3000`：用户在这里充值、创建令牌。建议在这个主机名上拦掉 `/v1/`，
  让每一次 OpenAI、Anthropic 格式的调用都经过旁路、都带回执。

Nginx 要点：`proxy_buffering off;`（流式逐块到达）、`proxy_read_timeout 600s;`、`client_max_body_size 32m;`、
`proxy_set_header X-Real-IP $remote_addr;`，并在 `.env` 里设 `CLIENT_IP_HEADER=x-real-ip`。Caddy 的等价写法：

```
api.example.com {
    reverse_proxy 127.0.0.1:8080 {
        flush_interval -1
        header_up X-Real-IP {remote_host}
    }
}
```

已经在跑 new-api（官方 compose，带 PostgreSQL、Redis）？不必用这里的 `new-api` 服务：把 `tapeapi-sidecar` 这一段加进你现有的
compose 文件，放在同一个网络里，`UPSTREAM_BASE_URL` 指向你的 new-api 服务（如 `http://new-api:3000/v1`），再把反向代理的 API 主机名
改指旁路即可。只用这里的 compose 从零开始时，new-api 用 SQLite，数据在 `./data`；要用 MySQL 或 PostgreSQL 就设 `SQL_DSN`。
另一种做法是现有主机名完全不动、旁路用单独的主机名（如 `tape.example.com`），见 [`OPERATOR-KIT.md`](OPERATOR-KIT.md)。

**3. 身份与发布清单：持有人操作台 https://tapeapi.fun/console/**

1. 连接持有电路的钱包，选中电路（第 1、2 步）。
2. 第 3 步“生成服务密钥”：把密钥填进 `.env` 的 `SIGNER_KEY`，页面给出的 `CIRCUITS`、`TOKEN_ID`、`CONTAINER` 也填进去；
   `docker compose up -d`（改了 `.env` 会重建旁路）。
3. 第 4 步输入 `PUBLIC_URL`，页面从 `PUBLIC_URL/tapeapi/v1/health` 读出签名地址（设置模式就是为这一步准备的），你用钱包签委托
   （EIP-712，不涉及资金，默认 30 天到期，页面上可改为 1 到 366 天）。把 `DELEGATION_EXPIRES`、`DELEGATION_SIG` 填进 `.env`，再 `docker compose up -d`。
   日志里出现 `signer …, container …, delegation until …` 和四个端点，旁路就开始签回执了。
4. 第 5 步把清单写上链。

> 第 5 步会按 SDK 的规则核对清单里的 `ai` 字段，在钱包请求之前把接口地址和价目表列成表（异常价格只提示、不拦截），发布后从链上
> 回读核对。可以先在第 5 步粘贴或上传你的 `models.json` 预览；详见
> [AI 服务方指南](../../docs/guides/zh-CN/ai-providers.md)的“用控制台发布价目表”。

**4. 告诉你的用户**

令牌不变（仍是 new-api 发的），只换 base URL：

| 客户端 | 设置 |
|---|---|
| OpenAI SDK、各类 OpenAI 兼容工具 | `base_url = https://api.example.com/v1` |
| Anthropic SDK、Claude Code（需要 `FORMATS` 含 `anthropic-messages`） | `ANTHROPIC_BASE_URL=https://api.example.com`（不带 `/v1`），`ANTHROPIC_AUTH_TOKEN=<new-api 令牌>` |
| Codex（需要 `FORMATS` 含 `openai-responses`） | `OPENAI_BASE_URL=https://api.example.com/v1`，或 `config.toml` 里 `base_url = "https://api.example.com/v1"` 加 `wire_api = "responses"` |

`FORMATS` 不含某个客户端用的格式时（例如 `FORMATS=openai-chat`），这个客户端的调用会被旁路以 HTTP 400 拒绝，不是"能用但没有
回执"：不要把那一行告诉用户。

想自己核验每次调用的用户（Claude Code、Codex 只限上面所需格式已启用时），在本机运行核验代理 `tapeapi-verify`（需要清单已上链，
见上面的现状说明），把客户端指向它；它认得全部四种格式，清单没有声明的格式的调用直接回 400、不转发（3.0 起默认严格；加 `--no-strict` 时只记为 FAIL）。`tapeapi-verify` 会一直在前台运行，客户端要在第二个终端里启动：

```sh
# 终端 1。42.1013.tape 是示例名：换成你的 TapeOut 名字（即 .env 里的 TAPE_NAME）
npx -y --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz tapeapi-verify 42.1013.tape
```

```sh
# 终端 2，macOS 或 Linux
ANTHROPIC_BASE_URL=http://127.0.0.1:8790 claude
OPENAI_BASE_URL=http://127.0.0.1:8790/v1 codex             # Codex（或 config.toml 里的 base_url）
```

```powershell
# 终端 2，Windows PowerShell
$env:ANTHROPIC_BASE_URL="http://127.0.0.1:8790"; claude
$env:OPENAI_BASE_URL="http://127.0.0.1:8790/v1"; codex
```

照原样用示例名运行会停在 “no file at /.well-known/tapeapi.json”：链上没有以 `42.1013.tape` 发布的服务。你的清单发布之后，
先自己跑一遍 `tapeapi-doctor <你的名字>`（上面的 npx 写法），全部通过（退出码 0）再告诉用户。

在 `.env` 里设 `TAPE_NAME=<你的 TapeOut 名字>`，旁路启动时会打印这条提示。用 SDK 的开发者可以用 `ai.createVerifyingFetch` 包裹官方 SDK 的 fetch。

### 用户看到什么

什么都不变：同样的回答、同样的流、同样的错误。额外多出的只有：整体回答多一个响应头 `x-tapeapi-receipt`；事件流在最终事件之前多一行
SSE 注释 `: tapeapi-receipt …`（官方 SDK、Claude Code、Codex 都忽略注释）。旁路自己的错误（限流、请求过大、new-api 不通或超时、
设置模式）是 OpenAI 格式的错误，带 `x-tapeapi-sidecar-error: 1`，不带回执。new-api 返回的失败（401、429、额度不足……）也签名，
但不声称用量、不计价格。

### 续期

操作台签的委托默认 30 天到期（3.0 之前为 90 天）。旁路在剩下不到 7 天时每次启动都会在日志里打 `RENEW`；最迟在最后 7 天内续期：

1. 操作台第 4 步选“续期”（为链上已授权的签名地址重签；服务密钥不变）；
2. 把新的 `DELEGATION_EXPIRES`、`DELEGATION_SIG` 填进 `.env`，`docker compose up -d`；
3. 第 5 步勾选“已发布过，仍要再发布”，重新发布清单。

委托一旦过期，旁路回到设置模式，所有 API 调用返回 503，直到续期。怀疑 `SIGNER_KEY` 泄露时不要续期：在第 3 步生成新密钥，重走第 3 到 5 步。

### 局限

- **回执证明的是谁回答的、针对哪些字节、声称了多少用量与价格，不证明实际运行的是哪个模型。** 签名让掺水**可追责**（回执不可抵赖），
  但本身不能发现掺水。
- **价格只是公示，现在不结算**：用户照旧按 new-api 的额度付费；按 token 的链上结算属于尚未部署的下一版托管合约。
- 旁路只转发 `/v1/*` 的 HTTP 请求，只为 `POST /v1/chat/completions`、`/v1/responses`、`/v1/responses/compact`、`/v1/messages`、
  `/v1/embeddings` 签回执；`/v1/models` 等其它 `/v1` 路径原样透传、不出回执。new-api 的 Gemini 原生路径（`/v1beta/...`）、Midjourney
  （`/mj/...`）、以及 WebSocket（`/v1/realtime`、Responses 的 WebSocket 模式 `GET /v1/responses`）都**不经过**旁路。
- new-api 看到的所有请求都来自旁路的地址（旁路不转发 `X-Forwarded-For` 之类的头），按 IP 的日志与限流会看到同一个地址；按令牌的
  额度与限流不受影响。旁路自己按客户端 IP 限流（`RATE_IP`，默认每分钟 600 次；设 `0` 则交给 new-api），反向代理后面要设
  `CLIENT_IP_HEADER`，否则所有用户共用一个限流桶。
- 回执在旁路内存里按 (id, requestSha256) 保留 1 小时（`RECEIPT_TTL_S` 可改，重启即丢），随回答送达的那一份才是主要的。免费的
  `receipt` 取回方法单独限流（每个客户端 IP 每分钟 10 次；`RECEIPT_LOOKUPS_PER_MIN` 可改，`0` 拒绝所有取回，与 Cloudflare Worker 同义——注意与 `RATE_IP=0` 表示"交给 new-api"不同；`off` 表示不单独限流、只受 `RATE_IP` 约束；其它值进入设置模式并点名该变量；2.5，实验性。2.4 不读这个变量，升级前请确认 compose 里留着的值是整数或 `off`）。有些渠道的回答 id 可以猜（Ollama 的是 `chatcmpl-` 加一个小于 999 的数），
  旁路看到这种 id 会在日志里提示；这时设 `RECEIPT_REQUIRE_HASH=1`，取回执必须同时给出请求哈希 `requestSha256`，只猜中 id 的人拿不到。
- `UPSTREAM_RESPONSE_HEADERS`（2.5，实验性，默认不设）：逗号分隔的上游响应头白名单。设置后只把列出的上游头（不区分大小写）、`content-type`（只保留媒体类型与 `charset`、`boundary`）
  和 `retry-after` 转给调用方，旁路自己的头（回执、旁路错误标记、CORS）照旧；不设或留空即不开白名单，与以前一样全部转发；除这两个之外一个都不转，就设成 `content-type`。2.4 不读这个变量，升级前请确认留着的值是逗号分隔的头名。只过滤响应头，回答正文与回执不变。
- 上限：请求体 32 MiB，非流式回答 16 MiB，非流式回答须在 600 秒内完成，流静默 300 秒即结束。

### 合规

本包面向**在上游服务商条款范围内合规经营**的中转站。身份、价目与信誉在链上，不被任何单一平台绑架；但本协议**不**提供、也**不**
帮助规避上游服务商的封禁或地区限制。

### 安全

- **旁路经手用户的 API 密钥**（new-api 令牌原样转给 new-api）。所以旁路只能由你自己运行，不交给任何第三方托管，TapeAPI 也不托管。
- **`SIGNER_KEY` 是机密**：只放在 `.env`（已被 `.gitignore` 忽略，`chmod 600`），不进 git、聊天、截图或工单。
  `docker compose config` 会把它打印出来，不要外传那段输出。也可以用 `SIGNER_KEY_FILE` 指向一个文件（例如 Docker secret）。
  `.dockerignore` 保证 `.env` 和 new-api 的 `data/` 不会进入镜像构建。
- **旁路不保存提示词或回答**：内存里只有签过名的回执（里面是哈希、模型、token 数与金额，不是内容），日志里也没有提示词。
- 旁路容器以非 root 用户、只读文件系统、去掉全部 capability 运行。

### 从 new-api 的价目生成价目表（实验性）

`pricing-convert.mjs`（`tapeapi-newapi-prices`，实验性，不属于 SDK 或 server 包，任何版本都可能改动）把 new-api 的公开价目
`GET /api/pricing` 转成 `models.json`。它只读文件：先从**你自己的** new-api 存下 `/api/pricing` 和 `/api/status`。

```sh
# 匿名取（不带 cookie 或令牌）；若站点要求登录才看价目，用普通用户而不是管理员，并改写 --fetched-as user
curl -s https://<你的 new-api>/api/pricing > pricing.json && curl -s https://<你的 new-api>/api/status > status.json
node pricing-convert.mjs pricing.json --status status.json --usd-exchange-rate 7 --fetched-as anonymous --out models.json   # 汇率必须显式确认
node pricing-convert.mjs --check pricing.json --models models.json --status status.json --fetched-as anonymous            # 之后定期检查：漂移则退出码 1
```

规则：每百万 token 美元价 = `model_ratio` × 1000000 / `quota_per_unit`（倍率 1 每 token 扣 1 额度，`quota_per_unit` 额度 = 1 美元）。
`quota_per_unit` 是站点后台可改的选项，从 `--status`（`data.quota_per_unit`）读，没有状态文件时必须用 `--quota-per-unit` 显式给出，
没有默认值；new-api 自己的默认值是 500000（即 × 2，读自源码、未实测），报告里写明本次用的值与来源。输出 = 输入 × `completion_ratio`，
缓存读 = 输入 × `cache_ratio`，缓存写 = 输入 × `create_cache_ratio`。这是 new-api 自己的“额度美元”，`currency` 写 `USD`，**仅作展示**，
不是用户实际支付的真实美元。有 `billing_mode` 的模型按 `billing_expr` 计价、`model_ratio` 只是占位：分档（`tiered_expr`）拒绝转换并说明
各档。`model_ratio = 37.5` 且没有 `billing_mode`：可能是未设价的占位，也可能真价就是 37.5，`/api/pricing` 无法区分；new-api 默认倍率表
里价格就是 37.5 的模型（`gpt-4.5-preview`、`gpt-4.5-preview-2025-02-27`）照常转换并标出，其它的拒绝（`ratio-37.5-ambiguous`），核实后用 `--accept-ratio-37.5 <模型>`
放行；站点开启**自用模式**时，new-api 会提供这类未设价模型并按 37.5 计费，拒绝说明里会写明（给出 `--status` 才能知道）。视频模型
（按名字判断，可用 `--video`、`--exclude` 补充）拒绝；`completion_ratio < 1` 标出“输出价低于输入价，请服务方确认”。
`/api/pricing` 的内容取决于**谁取的**：登录后 `group_ratio` 变成该用户分组的倍率，且只列该用户可用的分组；转换器只计 `usable_group`
里列出的分组，回答里看不到的分组标出待确认（不算缺失），`--fetched-as anonymous|user` 写进报告与来源记录。汇率读
`usd_exchange_rate`，没有默认值，只用于报告里对照价目页的人民币数。模型 id 逐码元照抄接口原名。`--out` 同时写一份来源记录
（`models.newapi-source.json`：价目内容的哈希、new-api 的构建标记、汇率、`quota_per_unit` 及来源、取价身份、每个模型的原始倍率与拒绝
原因），`--check` 用它对照：价目内容变了（包括被拒绝或手工定价的模型、分组倍率）、某个模型的价格变了、`quota_per_unit` 或汇率变了，都退出码 1。
范围信号（厂商名为 OpenAI、Anthropic 或 Google，或模型名含 claude、gpt、gemini）只打一行 NOTE、不影响退出码：转售这类模型的站点每天都有它，
退出码 1 只留给变化。范围信号只看名字、从不看厂商 id：new-api 数据库里的厂商 id 是任意的，它的默认厂商用的是负数展示 id（Anthropic −1002、Google −1006、OpenAI −1012，读自 new-api 源码
`model/pricing_default.go`），所以 id 说明不了是哪家。顶层 `pricing_version` 是 new-api 源码里的构建常量，不是价目版本：只有它变了（例如升级
new-api）只打一行 NOTE，退出码 0。不给 `--status` 时，`--check` 查不出 `quota_per_unit` 与汇率的变化（只有价目内容与转换结果）；定期检查请像上面
那样带上 `--status`。范围信号只是提示：是否可以转售某个模型由服务方自行确认。发布前逐条核对报告里的每一行。

### 不用 Docker 试一遍

```sh
npm ci --no-audit --no-fund                             # 在 tapeapi/ 根目录，一次
node examples/new-api-sidecar/smoke.mjs                 # 旁路入口 + 模拟上游（代替 new-api），Chat、Responses、Anthropic、Embeddings 全部核验回执
node --test examples/new-api-sidecar/new-api-sidecar.test.mjs
```

`smoke.mjs` 用仓库里的**模拟**上游（`examples/ai-proxy/fake-upstream.mjs`：没有真实模型、没有真实密钥）代替 new-api，
用一次性身份（随机持有人签的真实 EIP-712 委托，但不在链上），并用 SDK 的 `ai.verifyUsageReceipt` 按确切的收发字节核验每一份回执。

整条路径（假链）：`node examples/new-api-sidecar/chain-demo.mjs`，每一步都通过时退出码 0。它启动**模拟** new-api（`fake-new-api.mjs`，
独立进程，提供 `/v1`、`/api/pricing`、`/api/status`，以及按 `tapeapi reconcile --preset new-api` 期待的形状记录每次回答的用量日志 `/api/log/self` 与 `/api/log/token`），把它的价目存下来用 `pricing-convert.mjs` 转换（汇率显式确认），启动只声明
`openai-chat` 的旁路（`FORMATS=openai-chat`），把清单写进进程内的**假链**（SDK 自己的 TAP-10 测试链）、挂在名字 `42.7.tape` 下，然后：`tapeapi-doctor` 按名字
通过（TAP-10 / TAP-11 解析与 1.x 解析各一次）；SDK 按名字解析（核对委托）并核验普通与流式调用的回执（价格是转换出的 USD）；改动一个字节被拒绝；没启用的格式不出回执；
`tapeapi-verify` 的结论行为 OK（它只从真实链读名字，所以这一步用 `--dev` 地址模式）；转换器的 `--check` 先无漂移，站点改价后退出码 1。
它证明的是这些组件在本机接得上；不证明真实 new-api 的任何行为（鉴权、跨源、兑换、日志都要在真实实例上核实），不涉及真实链，
回执也从不证明实际运行的是哪个模型。

对账的那一段路（`reconcile-new-api.test.mjs`）：同样的模拟 new-api、旁路与 `tapeapi-verify --log`，四次调用后像买家那样拉取模拟的 `GET /api/log/self`，
用真实二进制跑 `tapeapi reconcile --preset new-api --amount-scale <quota_per_unit>`：全部按 `upstream_request_id` 对上并比较金额（退出码 0）；再把导出改一改：缺 id 的行按时间、模型与 token 数对上，
一行不一致、一张回执没有行、一次绕过旁路的调用只有账单行（退出码 1）；网页端 CSV 的表头预设对不上（退出码 2）。字段名取自 new-api 源码，未用真实实例核对，见[回执对账 · 与 new-api 对账](../../docs/guides/zh-CN/reconcile.md#与-new-api-对账)。

### 文件

| 文件 | 作用 |
|---|---|
| `docker-compose.yml` | new-api（官方镜像 `calciumion/new-api:v1.0.0-rc.40`）+ 旁路；两者都只发布在回环地址 |
| `Dockerfile`、`.dockerignore` | 旁路镜像：`node:24-alpine`，`@tapeapi/sdk` 与 `@tapeapi/server` 取自本次检出（compose 的命名构建上下文），按仓库的 npm 工作区布局安装 |
| `server.mjs` | 旁路入口：读环境变量、设置模式、价目表检查、Node HTTP 与旁路之间的流式桥接 |
| `models.example.json` | 示例价目表 |
| `env.example` | `.env` 模板，只有占位符（文件名不带前导点，是为了能随示例公开） |
| `smoke.mjs`、`new-api-sidecar.test.mjs`、`formats.test.mjs` | 不需要 Docker 的演练与测试（`formats.test.mjs`：`FORMATS` 开关） |
| `pricing-convert.mjs`、`pricing-convert.test.mjs`、`fixtures/` | 实验性价目转换器、测试与夹具（夹具是 new-api 价目回答的结构副本，名字都是占位） |
| `chain-demo.mjs`、`fake-new-api.mjs`、`chain-demo.test.mjs`、`reconcile-new-api.test.mjs` | 假链上的整条路径演示、模拟 new-api（含用量日志）与测试；对账端到端测试 |
| `OPERATOR-KIT.md` | 运营者工具包：把旁路加进你**现有的** new-api compose 并用单独的主机名、`GET /` 与 `OPERATOR_SITE_URL`、在服务器上生成的密钥、Worker 版、每日检查 |
| `docker-compose.sidecar.yml`、`tapeapi-sidecar.env.example`、`add-sidecar.sh` | 加进现有 compose 的旁路片段、它的设置模板（只有占位符）与文件准备脚本 |
| `wrangler.toml` | Worker 版（`../ai-proxy/worker.js`，你的 Cloudflare 账号） |
| `templates/` | 每日检查：放进**你自己的** GitHub 仓库的工作流模板与 `daily-check.mjs`（实验性） |
| `operator-kit.test.mjs`、`templates/daily-check.test.mjs`、`fixtures/doctor-report.sample.json` | 工具包的测试（不需要 Docker、不联网）；夹具是假链演示的一份 doctor 报告 |

镜像为什么从本仓库构建，而不是从发布包安装：GitHub 发布里只有 SDK 的安装包，没有 `@tapeapi/server` 的；从检出构建也保证镜像里
运行的就是你读过的代码。npm 只下载 SDK 固定版本的三个 `@noble` 依赖。

### 核实过的 new-api 事实（2026-09-28）

- 镜像 `calciumion/new-api`，最新发布 `v1.0.0-rc.40`（2026-09-21，GitHub 标记为 latest，非预发布；amd64、arm64）。
- 默认端口 3000（`common/init.go` 的 `--port` 默认值，Dockerfile `EXPOSE 3000`）；工作目录 `/data`，未设 `SQL_DSN` 时用 SQLite；
  `SESSION_SECRET` 设为 `random_string` 会拒绝启动；健康检查 `GET /api/status`（官方 compose）。
- 路由（`router/relay-router.go`，rc.40）：`POST /v1/chat/completions`、`/v1/messages`、`/v1/responses/compact`、`/v1/embeddings`、
  `GET /v1/models`；`POST /v1/responses` 由任务插件协议路由注册（`router/task_plugin_protocol_router_test.go`，README 的示例也调用它）；
  `/v1/messages/count_tokens` 在 rc.40 被暂时停用。Anthropic 格式的 `x-api-key` 会被当作 `Authorization: Bearer` 令牌（`middleware/auth.go`）。

## English

**For** relays that already run an AI API on [new-api](https://github.com/QuantumNous/new-api) and operate within their
upstream providers' terms.

**What it does**: a signing sidecar (`@tapeapi/server/ai-proxy`) goes **in front of** new-api; new-api itself does not
change by one byte. Users → your HTTPS reverse proxy → `tapeapi-sidecar:8080` (passes `/v1/*` through byte for byte and
signs a usage receipt for every answer) → `new-api:3000/v1` (channels, tokens, quotas, ratios and billing as before).

You get an on-chain identity (a TapeOut circuit's container), the endpoints and price table pinned on chain, and a signed
usage receipt for every call (model, token counts, amount, hashes of the request and the response). **Your users change
no code**: they keep the tokens new-api issued them and their official SDKs; only the base URL points at the sidecar.

In front, never inside: new-api's plugin API covers asynchronous tasks only and has no hook on text relaying, and in
front the receipt covers **your** price and usage towards your users. **TapeAPI never hosts the sidecar for you**: it sees
your users' API keys, so only you run it.

### Live in 5 minutes

Not ready to pay for anything yet? Run the local trial on your machine first (no key, no circuit, no cost):
`npm ci --no-audit --no-fund` at the repository root, then `node examples/relay-trial/trial.mjs`. After each step below,
`tapeapi-doctor` (experimental) checks it and says what is missing, where to fix it and the next command. It ships in
the SDK's release package and runs from any directory:
`npx -y --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz tapeapi-doctor <your name or sidecar URL>`; in this directory (`examples/new-api-sidecar`)
the checkout's own is `node ../../sdk/bin/tapeapi-doctor.js`. The step-by-step checklist is [AI providers · From zero to live](../../docs/guides/ai-providers.md#from-zero-to-live).

You need a server with Docker and Docker Compose 2.17 or later; a domain and your existing HTTPS reverse proxy (Nginx,
Caddy, 1Panel, ...); a TapeOut circuit with its container opened (bought on tapeout.net); and a checkout of this
repository (the image is built from it): `git clone https://github.com/BruceLanLan/tapeapi.git && cd tapeapi/examples/new-api-sidecar`.

1. **Fill in `.env` and the price table.** `cp env.example .env && chmod 600 .env` (generate `SESSION_SECRET`, left empty on purpose, with
   `openssl rand -hex 32`; set `PUBLIC_URL` to the sidecar's https origin, no path) and `cp models.example.json models.json`,
   then edit it. `models.json` is the price table published on chain, in the frozen `prices[]` shape of TAPI-20 §3.9: per
   model an `id`, optional `aliases` and `formats`, and one `prices` entry per currency (BEM, BNB, USDT, USDC, ETH, USD1,
   or USD for display) with `input` and `output` per 1M tokens and optional `cacheRead`, `cacheWrite`, `cacheWrite1h`,
   `reasoning`. The example prices are examples, not any vendor's real prices. Receipts match the model the upstream
   **reported**, exactly, against ids and aliases: with a model redirect in new-api the reported name may be the
   redirected one, so list it under `aliases` (otherwise those receipts carry `prices: null`, logged once). A wrong table
   does not crash the sidecar: it stays in setup mode and the log and `/tapeapi/v1/health` say, in one sentence, which
   rule of which file is broken.
   **`FORMATS` (set it)**: in `.env`, the API formats your new-api **really** serves, comma-separated: `openai-chat`,
   `openai-responses`, `anthropic-messages`, `openai-embeddings`, or `all` (the four). The manifest is a public statement
   on chain: only the formats chosen here are published and get receipts. A relay whose channels are OpenAI Chat
   compatible only sets `FORMATS=openai-chat`, so the manifest declares no format it does not serve. It is empty in
   `env.example` for you to choose: unset, it runs as `all` (the four formats 2.0.0 published) and warns in the
   startup log (`WARNING  FORMATS is not set, ...`) and in the `warning` of `/tapeapi/v1/health`, naming `FORMATS` and
   its values; an unknown name keeps the sidecar in setup mode, naming `FORMATS`; a model whose
   `formats` lists a format not enabled (the example table limits `text-embedding-3-small` to `openai-embeddings`) is
   setup mode too, naming the model. A metered path of a format left out (such as `/v1/messages`) is not in the
   manifest, and the sidecar answers it HTTP 400 itself (`bad_path`, with `x-tapeapi-sidecar-error: 1`), naming the
   format and `FORMATS`: it is **not forwarded to new-api** and never answered silently without a receipt. Unmetered
   paths (`/v1/models`, `count_tokens`, ...) pass through as before.
   **Upgrading from 2.0.0**: a deployment's `.env` has no `FORMATS`, so after the upgrade the sidecar keeps serving
   and publishing the four formats 2.0.0 published, with one warning in its log and health. Set only the formats your
   new-api really serves in `.env` (`FORMATS=openai-chat` for an OpenAI Chat compatible relay; `FORMATS=all` if it
   really serves all four, which also ends the warning), then restart with `docker compose up -d`.
2. **Start.** `docker compose up -d`, then `docker compose logs -f tapeapi-sidecar` (the first start shows SETUP MODE
   and what is missing; that is expected). Both services listen on the host's loopback only: the sidecar on
   `127.0.0.1:8080`, new-api on `127.0.0.1:3000`. In your reverse proxy, point `PUBLIC_URL` (e.g. `api.example.com`) at
   `127.0.0.1:8080` for all API traffic, and new-api's web console (users top up and create tokens there) at
   `127.0.0.1:3000` on a hostname of its own; block `/v1/` on the console hostname so every OpenAI- or Anthropic-format
   call goes through the sidecar and carries a receipt. For Nginx: `proxy_buffering off;`, `proxy_read_timeout 600s;`,
   `client_max_body_size 32m;`, `proxy_set_header X-Real-IP $remote_addr;` and `CLIENT_IP_HEADER=x-real-ip` in `.env`
   (the Caddy block is above). Already running new-api with its official compose (PostgreSQL, Redis)? Skip this file's
   `new-api` service: add the `tapeapi-sidecar` service to your compose on the same network with `UPSTREAM_BASE_URL` set
   to your new-api service, and point the API hostname at the sidecar. From scratch, new-api uses SQLite in `./data`;
   set `SQL_DSN` for MySQL or PostgreSQL. Or leave your API hostname exactly as it is and give the sidecar a hostname
   of its own (such as `tape.example.com`): see [`OPERATOR-KIT.md`](OPERATOR-KIT.md).
3. **Identity and the manifest, in the holder console at https://tapeapi.fun/console/.** Connect the wallet that holds
   the circuit and pick the circuit (steps 1 and 2). Step 3, "Generate a service key": put the key in `.env` as
   `SIGNER_KEY`, with the `CIRCUITS`, `TOKEN_ID` and `CONTAINER` the page shows, and `docker compose up -d` (a changed
   `.env` recreates the sidecar). Step 4: enter `PUBLIC_URL`; the page reads the signing address from
   `PUBLIC_URL/tapeapi/v1/health` (setup mode exists for this step) and you sign the delegation with your wallet
   (EIP-712, no funds move, expires in 30 days by default; the page takes 1 to 366 days). Put `DELEGATION_EXPIRES` and `DELEGATION_SIG` in `.env` and
   `docker compose up -d` again; once the log shows `signer …, container …, delegation until …` and the four endpoints,
   the sidecar signs receipts. Step 5 publishes the manifest on chain.

   > Step 5 checks the manifest's `ai` field by the SDK's rules, shows the endpoints and the price table before the
   > wallet asks (unusual prices are hinted at, never refused), and reads the manifest back from the chain once it is
   > published. You can paste or upload your `models.json` in step 5 first to preview it; see "Publish the price table
   > with the console" in the [AI provider guide](../../docs/guides/ai-providers.md).
4. **Tell your users.** Same tokens (issued by new-api), new base URL: OpenAI SDKs and OpenAI-compatible tools use
   `https://api.example.com/v1`; the Anthropic SDK and Claude Code (with `anthropic-messages` in `FORMATS`) use
   `ANTHROPIC_BASE_URL=https://api.example.com` (no `/v1`) with `ANTHROPIC_AUTH_TOKEN=<new-api token>`; Codex (with
   `openai-responses` in `FORMATS`) uses `OPENAI_BASE_URL=https://api.example.com/v1`, or
   `base_url = "https://api.example.com/v1"` with `wire_api = "responses"` in `config.toml`. When `FORMATS` leaves out
   the format a client speaks (`FORMATS=openai-chat`, say), the sidecar refuses that client's calls with HTTP 400 (the
   client gets an error, not answers without receipts), so do not hand out that line. Users who want every call
   checked (Claude Code and Codex only when their format is enabled) run the local
   verifying proxy `tapeapi-verify <your TapeOut name>` (it needs the manifest on chain, see the note above; it knows
   all four formats and answers a call to a format the manifest does not declare with 400 without forwarding it, strict
   being the default since 3.0, or only logs it as FAIL under `--no-strict`) and point
   their client at it from a second terminal, since `tapeapi-verify` keeps running in the foreground
   (`ANTHROPIC_BASE_URL=http://127.0.0.1:8790 claude`, or `OPENAI_BASE_URL=http://127.0.0.1:8790/v1 codex`; in Windows
   PowerShell `$env:ANTHROPIC_BASE_URL="http://127.0.0.1:8790"; claude` and `$env:OPENAI_BASE_URL="http://127.0.0.1:8790/v1"; codex`); set
   `TAPE_NAME` in `.env` and the sidecar prints that hint at start. SDK users can wrap the official SDK's fetch with
   `ai.createVerifyingFetch`. Before telling anyone, run `tapeapi-doctor <your TapeOut name>` (the npx form above) yourself
   and wait for exit status 0 (the documentation's `42.1013.tape` is an example name: nothing is published under it).

### What users see

Nothing changes: the same answers, the same streams, the same errors. The only additions: a whole answer carries an
`x-tapeapi-receipt` header, and an event stream carries one SSE comment `: tapeapi-receipt …` before its final event
(the official SDKs, Claude Code and Codex ignore comments). The sidecar's own errors (rate limit, request too large,
new-api unreachable or too slow, setup mode) are OpenAI-shaped, marked `x-tapeapi-sidecar-error: 1`, and carry no
receipt. Failures new-api returns (401, 429, quota exhausted, ...) are signed too, with no usage and no price claimed.

### Renewing the delegation

The console signs delegations for 30 days by default (90 before 3.0). With fewer than 7 days left the sidecar logs
`RENEW` at every start; renew within those last 7 days at the latest: step 4 of the console, "Renew" (re-signs for the signing address already on chain; same
service key); put the new `DELEGATION_EXPIRES` and `DELEGATION_SIG` in `.env` and `docker compose up -d`; step 5 with
"Already published; publish again" ticked. An expired delegation puts the sidecar back in setup mode and every API call
answers 503 until it is renewed. If you think `SIGNER_KEY` leaked, do not renew: generate a new key in step 3 and redo
steps 3 to 5.

### Limits

- **A receipt proves who answered, to which bytes, and what usage and price were claimed; it does not prove which model
  actually ran.** The signature makes watering down **attributable** (a receipt cannot be disowned); it does not detect it.
- **Prices are published, not settled**: users pay through new-api's quota as today; per-token settlement on chain
  belongs to the next escrow version, which is not deployed.
- The sidecar forwards HTTP requests under `/v1/*` only and signs receipts for `POST /v1/chat/completions`,
  `/v1/responses`, `/v1/responses/compact`, `/v1/messages` and `/v1/embeddings`; other `/v1` paths such as `/v1/models`
  pass through without a receipt. new-api's native Gemini paths (`/v1beta/...`), Midjourney (`/mj/...`) and WebSockets
  (`/v1/realtime`, the Responses WebSocket mode `GET /v1/responses`) do **not** go through the sidecar.
- new-api sees every request coming from the sidecar's address (the sidecar does not forward `X-Forwarded-For` and the
  like): per-IP logs and limits in new-api see one address; per-token quotas and limits are unaffected. The sidecar
  limits per client IP itself (`RATE_IP`, default 600 per minute; `0` leaves it to new-api); behind a reverse proxy set
  `CLIENT_IP_HEADER`, or every user shares one bucket.
- Receipts are kept in the sidecar's memory per (id, requestSha256) for 1 hour (`RECEIPT_TTL_S` changes it; a restart
  loses them); the copy delivered with the answer is the primary one. The free `receipt` lookup method has a budget of
  its own (10 per client IP per minute; `RECEIPT_LOOKUPS_PER_MIN` changes it, `0` refuses every lookup as in the
  Cloudflare Worker, unlike `RATE_IP=0`, which leaves limiting to new-api; `off` gives it no budget of its own, `RATE_IP` only;
  anything else is setup mode naming the variable; 2.5, experimental. 2.4 did not read it: before upgrading, check that a
  value left in your compose file is a whole number or `off`). Some channels' answer ids can be guessed (Ollama's are `chatcmpl-` and a
  number below 999); the sidecar's log says so when it sees such ids. Then set `RECEIPT_REQUIRE_HASH=1`: a lookup must
  also name the request hash `requestSha256`, which someone who only guessed an id does not have.
- `UPSTREAM_RESPONSE_HEADERS` (2.5, experimental, unset by default): a comma-separated allowlist of upstream response
  headers. Set, only the listed upstream headers (case-insensitive), `content-type` (its media type with `charset` and
  `boundary` only) and `retry-after` reach callers; the sidecar's own headers (the receipt, the sidecar-error mark, CORS)
  are added as before. Unset or empty, there is no allowlist and every upstream header passes as before; to pass none
  beyond those two, set it to `content-type`. 2.4 did not read it: before upgrading, check that a value left over is a
  comma-separated list of header names. It filters headers only: the answer body and the receipt are the same.
- Caps: request body 32 MiB, non-stream answer 16 MiB, a non-stream answer must complete within 600 s, a stream silent
  for 300 s is ended.

### Compliance

This package is for relays operating **within their upstream providers' terms**. Identity, prices and reputation live
on chain, where no single platform can hold them hostage; the protocol does **not** offer, and does not help with,
evading an upstream provider's bans or regional restrictions.

### Security

- **The sidecar sees your users' API keys** (new-api tokens go through to new-api as they are). Run it yourself; never
  let a third party host it. TapeAPI does not host it either.
- **`SIGNER_KEY` is a secret**: keep it only in `.env` (ignored by `.gitignore`, `chmod 600`), never in git, chat,
  screenshots or tickets. `docker compose config` prints it: do not share that output. `SIGNER_KEY_FILE` can point at a
  file instead (a Docker secret, for instance). `.dockerignore` keeps `.env` and new-api's `data/` out of the image build.
- **The sidecar stores no prompts and no answers**: its memory holds signed receipts only (hashes, model, token counts
  and amounts, not content), and its log carries no prompts.
- The sidecar container runs as a non-root user, on a read-only file system, with every capability dropped.

### A price table from new-api's price list (experimental)

`pricing-convert.mjs` (`tapeapi-newapi-prices`, experimental, not part of the SDK or server packages, may change in any
release) turns new-api's public price list, `GET /api/pricing`, into `models.json`. It reads files only: save
`/api/pricing` and `/api/status` of **your own** new-api first.

```sh
# anonymously (no cookie, no token); if the site shows prices to logged-in users only, use an ordinary user, never an
# administrator, and say --fetched-as user
curl -s https://<your new-api>/api/pricing > pricing.json && curl -s https://<your new-api>/api/status > status.json
node pricing-convert.mjs pricing.json --status status.json --usd-exchange-rate 7 --fetched-as anonymous --out models.json   # the rate is confirmed explicitly
node pricing-convert.mjs --check pricing.json --models models.json --status status.json --fetched-as anonymous            # later, regularly: exit 1 on drift
```

The rules: USD per 1M tokens = `model_ratio` x 1000000 / `quota_per_unit` (ratio 1 costs one quota per token, and
`quota_per_unit` quota = $1). `quota_per_unit` is a setting of the site: it is read from `--status`
(`data.quota_per_unit`), or must be given with `--quota-per-unit` when there is no status file; there is no default
(new-api's own default is 500000, which makes it x 2; read from its source, not measured), and the report says which
value was used and where it came from. Output = input x `completion_ratio`; cacheRead = input x `cache_ratio`;
cacheWrite = input x `create_cache_ratio`. These are new-api's own quota dollars, published as `USD` **for display only**, not the real dollars a
user pays. A model with a `billing_mode` is priced by its `billing_expr` and its `model_ratio` is a placeholder: tiered
prices (`tiered_expr`) are refused, each tier shown. `model_ratio = 37.5` without a `billing_mode` is either the
placeholder of a model with no price set or a real price of 37.5, which `/api/pricing` cannot tell apart: a model whose
price in new-api's default ratio table is 37.5 (`gpt-4.5-preview`, `gpt-4.5-preview-2025-02-27`) is converted and flagged, any other is refused
(`ratio-37.5-ambiguous`) unless you check it and pass `--accept-ratio-37.5 <model>`; in **self-use mode** new-api serves
such an unpriced model and bills it at 37.5, and the refusal says so (it knows with `--status`). Video models (by name;
`--video` and `--exclude` add more) are refused; `completion_ratio < 1` is flagged for you to confirm (the output price
below the input price). What `/api/pricing` holds depends on **who fetched it**: logged in, `group_ratio` is that
user's group's and only the groups that user can use are listed; the converter counts only the groups `usable_group`
lists, flags a group the answer does not show (not "missing"), and records `--fetched-as anonymous|user` in the report
and the source record. The exchange rate is read from `usd_exchange_rate`, has no default, and only serves the report's
CNY comparison with your pricing page. Model ids are the API's names, code unit for code unit. `--out` also writes a
source record (`models.newapi-source.json`: a hash of the price content, new-api's build marker, the rate,
`quota_per_unit` and where it came from, who fetched the list, each model's ratios and every refusal), which `--check`
compares with: changed price content (a refused or hand-priced model, or a group ratio, included), a changed price, a
changed `quota_per_unit` or rate exits 1. A scope signal (a model whose vendor is named OpenAI, Anthropic or Google, or
whose own name says claude, gpt or gemini) is one NOTE line and does not change the exit status: a site that resells
such models has it every day, and exit 1 is kept for changes. A scope signal goes by names, never by vendor id: new-api's vendor ids
are arbitrary database ids, and its default vendors carry negative display ids (Anthropic -1002, Google -1006, OpenAI
-1012, read from new-api's source, `model/pricing_default.go`), so an id does not say which vendor it is. The top-level `pricing_version` is a
constant of new-api's source (a build marker), not a price version: when only it changes (after upgrading new-api), a
NOTE line is printed and the exit status is 0. Without `--status`, `--check` cannot see a change of `quota_per_unit` or
of the rate (only of the price content and the converted prices): pass `--status` for the regular check, as above. A
scope signal is only a pointer: whether a model may be resold is the
operator's own decision. Check every line of the report before publishing.

### Try it without Docker

```sh
npm ci --no-audit --no-fund                             # once, in tapeapi/
node examples/new-api-sidecar/smoke.mjs                 # the sidecar entry + a fake upstream standing in for new-api
node --test examples/new-api-sidecar/new-api-sidecar.test.mjs
```

`smoke.mjs` puts the sidecar's own entry in front of the repository's **fake** upstream
(`examples/ai-proxy/fake-upstream.mjs`: no real model, no real key) with a throwaway identity (a random holder signs a
real EIP-712 delegation, but nothing is on chain), makes Chat, Responses, Anthropic Messages and Embeddings calls, and
checks every receipt with the SDK's `ai.verifyUsageReceipt` over the exact bytes sent and received.

The whole path, on a fake chain: `node examples/new-api-sidecar/chain-demo.mjs` exits 0 when every step passed. It starts
a **fake** new-api (`fake-new-api.mjs`, its own process, serving `/v1`, `/api/pricing`, `/api/status`, and the usage log of
every answer as `/api/log/self` and `/api/log/token`, in the shape `tapeapi reconcile --preset new-api` expects), saves its
price list and converts it with `pricing-convert.mjs` (the rate confirmed explicitly), starts the sidecar declaring
`openai-chat` only (`FORMATS=openai-chat`), writes the manifest to an in-process **fake chain** under the name
`42.7.tape` (the SDK's own TAP-10 test chain), and then: `tapeapi-doctor` passes by name (once with the TAP-10 /
TAP-11 resolution, once with the 1.x one); the SDK resolves the name (the delegation checked) and verifies
the receipts of a plain and a streamed call (priced in the converted USD); one altered byte is refused; a format left out
gets no receipt; `tapeapi-verify` prints an OK verdict (it reads names from the real chain only, so this step uses its
`--dev` URL mode); and the converter's `--check` is clean, then exits 1 once the site changes a price. It shows that the
parts fit together on one machine; it shows nothing about the real new-api (its auth, CORS, redemption and logs must be
checked on a real instance), touches no real chain, and a receipt never proves which model ran.

The reconciliation leg (`reconcile-new-api.test.mjs`): the same fake new-api, sidecar and `tapeapi-verify --log`; after four calls
the mock's `GET /api/log/self` is pulled as a buyer would and `tapeapi reconcile --preset new-api --amount-scale <quota_per_unit>` runs
through the real binary: every row matched by `upstream_request_id`, amounts compared (exit 0); then the export edited: a row
without the id joined by time, model and tokens, a differing row, a receipt with no row, a call that bypassed the sidecar with a row
and no receipt (exit 1); the dashboard CSV's headers refused by the preset (exit 2). The field names are read in new-api's source,
not checked against a real instance: [Reconcile your receipts · With new-api](../../docs/guides/reconcile.md#with-new-api).

### Files

`docker-compose.yml` (new-api from the official image `calciumion/new-api:v1.0.0-rc.40`, and the sidecar; both published
on loopback only), `Dockerfile` and `.dockerignore` (the sidecar image: `node:24-alpine`, `@tapeapi/sdk` and
`@tapeapi/server` from this checkout through compose's named build contexts, installed as the repository's own npm
workspace), `server.mjs` (the sidecar entry: environment, setup mode, price-table checks, the streaming bridge between
Node's HTTP server and the sidecar), `models.example.json`, `env.example` (placeholders only; named without the leading
dot so that it is published with the example), `smoke.mjs`, `new-api-sidecar.test.mjs` and `formats.test.mjs` (the
`FORMATS` switch), and `pricing-convert.mjs` with `pricing-convert.test.mjs` and `fixtures/` (the experimental price
converter; the fixture is a structural copy of a new-api pricing answer, with placeholder names), and `chain-demo.mjs`
with `fake-new-api.mjs` (the mock, usage log included), `chain-demo.test.mjs` (the whole path on a fake chain) and
`reconcile-new-api.test.mjs` (reconcile against the mock's log, end to end). The operator's kit,
[`OPERATOR-KIT.md`](OPERATOR-KIT.md): `docker-compose.sidecar.yml`, `tapeapi-sidecar.env.example` and `add-sidecar.sh`
(the sidecar added to your EXISTING new-api compose, on a hostname of its own, with a key made on the server),
`wrangler.toml` (the Worker in your Cloudflare account), `templates/` (a daily check for your own GitHub repository),
and their tests `operator-kit.test.mjs` and `templates/daily-check.test.mjs` (fixture: a doctor report of the chain demo).

Why the image is built from this repository rather than installed from a release: the GitHub release carries the SDK's
package only, not `@tapeapi/server`'s; and building from the checkout means the image runs exactly the code you have
read. npm fetches only the SDK's three pinned `@noble` dependencies.

### new-api facts checked on 2026-09-28

- Image `calciumion/new-api`; latest release `v1.0.0-rc.40` (2026-09-21, marked latest on GitHub, not a pre-release;
  amd64 and arm64).
- Port 3000 by default (`common/init.go`'s `--port` default, `EXPOSE 3000` in its Dockerfile); working directory
  `/data`, SQLite when `SQL_DSN` is unset; it refuses to start with `SESSION_SECRET=random_string`; health check
  `GET /api/status` (official compose file).
- Routes (`router/relay-router.go` at rc.40): `POST /v1/chat/completions`, `/v1/messages`, `/v1/responses/compact`,
  `/v1/embeddings`, `GET /v1/models`; `POST /v1/responses` is registered by the task-plugin protocol router
  (`router/task_plugin_protocol_router_test.go`; its README's example calls it); `/v1/messages/count_tokens` is disabled
  for now at rc.40. An Anthropic-style `x-api-key` is taken as the `Authorization: Bearer` token (`middleware/auth.go`).
