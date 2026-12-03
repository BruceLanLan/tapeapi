[English](../verify.md) | 中文

# 用 @tapeapi/verify 离线核验（实验性）

`@tapeapi/verify` 只做一件事：核验 TapeAPI 的签名。给它一个签名和签名覆盖的字段，它重算摘要，告诉你是哪个地址签的：委托和清单内容签名（TAPI-20）、
响应信封（TAPI-21）和凭证（TAPI-22），外加计算摘要所需的规范 JSON、十六进制与 ABI 小工具。每个函数只靠参数：不联网、
不读链、不用 `node:` 模块、`Buffer` 或 `process`。同一份文件在 Node 和浏览器里都能用，不需要构建。

> **实验性，0.1.0。** 本包不受兼容承诺约束：可能在任何一次发布中改变或撤下。4.0.0 是它的第一次发布，不在 npm 上。从 GitHub Release 安装（要用 SDK 时连同 SDK 的 tgz 一起装）：
> `npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz`。在本仓库里它是一个工作区（在根目录运行 `npm ci` 即可链接）。

## 它做什么，不做什么

- 它只**核验**，不签名：签名、钱包载荷（`*TypedData`）、ABI 解码器和 TapeOut 函数表留在 `@tapeapi/sdk`。
- 它**什么都不读**。恢复出的地址只说明谁签了名。这个地址今天是否持有电路、委托是否仍然有效，都要读链；那是 `@tapeapi/sdk` 的
  `resolve` 做的事，本包不做。
- 签名的回答或回执只证明签名者说过什么，不证明内容为真。
- 凭证相关函数依据付费凭证草稿（TAPI-22，实验性）；托管合约未经审计、未部署。

## 一个完整的离线核对

下面的值是 [`spec/vectors/tapi-20-delegation.json`](../../../spec/vectors/tapi-20-delegation.json) 的 `cases[0]`：电路持有人把一个热签名
地址委托 30 天。签名用测试私钥做出；这里不签名。

```js
import { delegationDigest, recoverAddress, eqAddr, TapeAPIError } from '@tapeapi/verify'

const chainId = 56
const hub = '0xe61A9C7213a6Aa616C246a2B569e555B417b25ee'      // DeWebHub：委托域的 verifyingContract
const holder = '0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A'   // 实际使用时，是从链上读到的电路持有人
const delegation = {
  container: '0x86DDaEF00401E3F10418398D67D7189fc458eA95',
  signer: '0x1563915e194D8CfBA1943570603F7606A3115508',
  expires: 1791592000,
}
const sig = '0x994dcf9eb17d5a15516f6950754a02396ea980d5cda5d234218421432af87f4b3046e4061758dc5d04a31224c2bd152e45429d9c119a21a20659a3e84092567c1c'

const who = recoverAddress(delegationDigest(chainId, hub, delegation), sig)
console.log(who, eqAddr(who, holder))

const moved = recoverAddress(delegationDigest(chainId, hub, { ...delegation, expires: delegation.expires + 1 }), sig)
console.log(eqAddr(moved, holder))

try {
  recoverAddress(delegationDigest(chainId, hub, delegation), sig.slice(0, -2))
} catch (e) {
  console.log(e instanceof TapeAPIError, e.code, e.message)
}
```

在检出里存成 `.mjs` 文件，用 `node` 运行，输出：

```text
0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A true
false
true BAD_SIGNATURE signature must be 65 bytes
```

第一行是持有人：这个签名是持有人对恰好这些字段签的。把到期时间改动一秒，摘要就变了，同一个签名恢复出的是另一个地址。长度不对的签名
会被拒绝，抛出 `TapeAPIError`，而不是给出一个地址。

其它签名的用法相同：签名的回答用 `recoverResponseSigner(信封字段, sig)`（TAPI-21 §3.2），凭证用 `recoverVoucherSigner`，清单内容签名（TAPI-20 §3.10）用
`manifestContentDigest` 加 `recoverAddress`。全部导出见 [`verify/README.md`](../../../verify/README.md)。

## 在浏览器里

[`examples/verify-browser/`](../../../examples/verify-browser/) 是一个不需要构建的 HTML 文件。它的 import map 把 `@tapeapi/verify` 指向
`verify/src/index.js`，把每个 `@noble/*` 说明符指向浏览器加载的 ESM 文件；页面对同一条向量做上面的核对。用 http 托管仓库根目录
（模块脚本不能从 `file://` 加载）：

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# 打开 http://127.0.0.1:8000/examples/verify-browser/
```

`node --test examples/verify-browser/verify-browser.test.mjs` 在 Node 里经由页面自己的 import map 运行同一个 `check.mjs`。另有两项测试
保证本包在浏览器里可用：

- `verify/test/closure.test.mjs` 读取整个导入闭包（verify 的 5 个文件，加上它们用到的 14 个 `@noble` 文件，按浏览器条件解析），确认没有
  `node:` 导入、没有动态 `import(` 或 `require(`、没有自由的 `Buffer` 或 `process`；
- `verify/test/budget.test.mjs` 把发布体积和闭包体积限制在 3.2 实测值加 10% 以内。

## 与 @tapeapi/sdk 的关系

代码在 3.2 候选里从 `@tapeapi/sdk` 原样搬来。SDK 以精确版本依赖 `@tapeapi/verify`，SDK 的 `canon`、`abi`、`sig` 入口转发这些函数：
每个名字在两个包里是同一个值。`TapeAPIError` 是同一个类，由 SDK 转发，所以无论哪个包抛出、你从哪个包导入它，
`instanceof TapeAPIError` 都成立（`sdk/test/verify-reexport.test.mjs` 两个方向都核对）。

如果你只需要核对手里已有的签名，比如在网页或小型 worker 里，单独用 `@tapeapi/verify`。如果要解析服务、读链、调用或签名，用
`@tapeapi/sdk`；这里的一切它都已包含。
