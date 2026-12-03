# TapeOut 容器今天能做什么、不能做什么

每个 TapeOut 电路都有一个容器：一个 ERC-6551 账户，TapeAPI 把它当作电路的地址、收件箱和站点。TapeAPI 的好几项功能取决于这个容器做什么，
而它做什么由已部署的代码决定，不由任何规范决定。本页列出这些代码在 2026-11-09 的回答、任何人怎样再问一遍，以及 TapeAPI 由此得出的结论。
本页只报告读数：不说这些合约为什么这样写，也不说 TapeOut 打算怎样处理它们。

下面每个值都只用免费的只读调用（`eth_getCode`、`eth_getStorageAt`、`eth_call`、`eth_getLogs`）在公共节点上读出，不用密钥、不发交易。
每条链在一个块上读，读遍 SDK 在该链的每家默认运营方，各家对每个值的回答都一致：

| 链 | 块 | 出块时间（UTC） | 回答的运营方 |
|---|---|---|---|
| BNB 智能链（56） | 132,553,371 | 2026-11-09 08:34:28 | NodeReal（`bsc-dataseed.bnbchain.org`）、Alchemy（`bsc-mainnet.public.blastapi.io`）、48 Club（`rpc-bsc.48.club`） |
| X Layer（196） | 75,444,244 | 2026-11-09 08:34:40 | OKX（`rpc.xlayer.tech`）、dRPC（`xlayer.drpc.org`） |
| Base（8453） | 55,114,594 | 2026-11-09 08:34:54 | Coinbase（`mainnet.base.org`）、Allnodes（`base-rpc.publicnode.com`）、Tenderly（`base.gateway.tenderly.co`）；dRPC（`base.drpc.org`）回答了的值全部一致，其余被限流 |

样本容器是：BNB 智能链处理器 0 上 #4246 的容器（`4246.0.tape`，`0x86DDaEF00401E3F10418398D67D7189fc458eA95`）、X Layer 处理器
`0x839bdD6fa7A66416A609A735e11DE5411B98574e` 上 #196 的容器（`0xE2E5FfD861C8a0b50Ce21A7bcbDD6Bb5aaC250aB`）、Base 处理器
`0x0565EA48CA41Ae559d8d491dbb0a9ec945DB551b` 上 #1 的容器（`0x4591b393399452eA24ECB10424CdBA194F1c4E64`）。在这些块上，三个电路的持有人都是
`0x571d447f4f24688eC35Ccf07f1D6993655F6aF15`。一条链上所有容器共用同一份逻辑，所以任何一个已开通的容器回答都一样。

**这里的一切都可能变。** 容器逻辑可以升级（事实 2）。依赖它之前请再读一遍。

## 事实

### 1. 容器的逻辑在一个信标后面

容器是一个 ERC-6551 最小代理，指向 TAP-10 在 Deployments 里列出的容器实现（BNB 智能链 `0xAf4E78a2257C9c5480c2F8310E3b00437260751d`，
X Layer 与 Base `0xAC4F791353eE9F06e2C50Ae4C34680D28Ea52a57`）。这个实现本身又是一个信标代理：信标地址写在它的字节码里，每次调用它都先向信标要
`implementation()`，再运行那份代码。

| | BNB 智能链 | X Layer | Base |
|---|---|---|---|
| 容器信标 | `0xE88f14464eFe088267bBb8C5A7e6012F9CB75013` | `0x9b135f586F7850A3Fa92210c298F732b20bC8f44` | `0x9b135f586F7850A3Fa92210c298F732b20bC8f44` |
| `beacon.implementation()` | `0xD4D2262d70015246Bb08812e748F3260A2650308` | `0x6B6fDa1483367e939314070a4f233c1DFD35996B` | `0x6B6fDa1483367e939314070a4f233c1DFD35996B` |
| 那份代码的大小与 keccak256 | 4,720 字节，`8d2394b2…29e8fdf9` | 4,723 字节，`35c87844…2d38aa04` | 4,717 字节，`37619833…93a2e7e3` |

X Layer 与 Base 的逻辑地址相同、字节不同。TAP-10 的 Deployments 表列出了容器实现，没有列出它背后的信标。

对 TapeAPI 的含义：SDK 钉住了容器实现（它是 SDK 推导出的每个容器地址的一部分），但这个钉子管不到容器实际运行的代码。下面的事实只对这里列出的实现成立。

### 2. 容器信标有所有者，所有者是一个 Safe

三条链上 `beacon.owner()` 都是 `0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138`，`pendingOwner()` 都是 0。信标代码里有
`upgradeTo(address)`、`transferOwnership(address)`、`renounceOwnership()` 与 `acceptOwnership()`（两步转移所有权）的选择器，所以它的所有者
可以让一条链上的所有容器改用另一份逻辑。

这个所有者有代码，是一个 Safe 代理：`masterCopy()` 为 `0x29fcB43b46531BcA003ddC8FCB67FFE91900C762`，`VERSION()` 为 `"1.4.1"`，
`getThreshold()` 为 3，`getOwners()` 列出五个地址：`0x571d447f4f24688eC35Ccf07f1D6993655F6aF15`、`0x1183a1a0f98Dd2eF8f66895C6811bbf43032843e`、
`0x10234c956Afb92e72981395Bd2D7bFB93BE83eFa`、`0x9e511687c9cb754C9879E94409C8C68e33968789`、`0x847FD73F075130B5913B72d846fDB8B947091bc5`。
它没有模块（`getModulesPaginated` 返回空列表），没有守卫（守卫槽为 0）；回退处理器是 `0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99`。三条链上同一地址
是同一个 Safe，所有者与门槛都相同；`nonce()` 在 BNB 智能链为 4、X Layer 为 5、Base 为 2。第一个所有者同时是三条链上 DeWebHub 的 `owner()`（同日读出），
也是三个样本电路的持有人。五把钥匙由谁持有、怎样做决定，链上读不出来。

在 Base 上读了信标的全部日志（块 51,400,000 至 55,117,001）：它在块 51,487,991（2026-09-18）创建，所有者为 `0x571d…aF15`，指向
`0x6B6f…996B`；向这个 Safe 转移所有权在块 51,771,492（2026-09-25）发起、在块 51,860,168（2026-09-27）接受；此外没有别的 `Upgraded` 事件。
本页没有读 BNB 智能链与 X Layer 上的历史。

处理器不一样：三条链上电路信标的 `owner()` 都是 0（BNB 智能链 `0xf8D6d8EB894d6971c8976Ad8b4971cbEFE028156`，X Layer 与 Base
`0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C`），`implementation()` 等于 TAP-10 列出的 `circuitImplementation`。TAP-10 v1.2 草案（TAPs #88，未合并）
把这称为"处理器已冻结"，日期为 2026-10-22。容器信标没有类似的情况。

对 TapeAPI 的含义：我们对容器行为说的任何话都只是"在所列的块上读到的"。只读监控（`scripts/monitor.mjs`）每次运行都读 BNB 智能链信标的
`implementation()` 与 `owner()`，任一项与脚本里钉住的值不同时给一条带名字的提示（`container-beacon-implementation-changed`、
`container-beacon-owner-changed`），读不到时给 `container-beacon-unreadable`，意思是"无法判定"。提示是请人去读新代码；它不让任何服务停下，
SDK 也不因此拒绝任何东西。

### 3. 容器不能签名：签名的是持有人，容器只是被指向的对象

三条链上 `container.isValidSignature(hash, signature)`（EIP-1271）对 65 字节的签名和空签名都回答一个 32 字节的零字。接受签名的合约回答
`0x1626ba7e`；零的意思是"无效"，所以今天任何钥匙的任何签名对 TapeOut 容器都无效。此前在 BNB 智能链分叉（块 129,111,153，见
[容器代理](container-agents.md)）上读到的结果相同。

容器知道自己的持有人：`isValidSigner(holder, "")`（ERC-6551）对每个样本电路的持有人回答 `0x523e3260`，对其它任何地址回答 0。

对 TapeAPI 的含义：**我们从不说容器签了什么。** TapeAPI 为电路核对签名时（委托、授权书、护照登记），核对的是电路**持有人**的签名，持有人在核对所在的块上
从处理器读出：一把 ECDSA 钥匙，或者本身是合约（比如 Safe）、用 EIP-1271 回答的持有人。容器可以被点名、被付款、被写入；凡是要求付款账户本身签名的
（Permit2、x402 存款），容器都不能当付款方，也不能签出委托。

### 4. `execute` 要收费

持有人调用容器的 `execute(to, value, data, operation)` 而不附带原生币时，交易 revert 为 `0xafd49700(paid, required)`。用 `eth_call` 模拟
（什么都不发出），`from` 为持有人、调用目标为持有人自己：

| 链 | `required`（wei） | 折合原生币 |
|---|---|---|
| BNB 智能链 | 200000000000000 | 0.0002 BNB |
| X Layer | 1300000000000000 | 0.0013 OKB |
| Base | 60000000000000 | 0.00006 ETH |

`value` 等于 BNB 智能链这个数额时，同一个模拟没有报错。我们不知道有哪个公开函数能读出这个数额；revert 数据是我们读到它的唯一地方。

对 TapeAPI 的含义：容器经 `execute` 做的任何事（一笔 ERC-20 转账、一次授权）都要在 gas 之外再付这笔费。SDK 既不读取也不写死它
（[容器代理](container-agents.md) 的 `viaContainer`）：先模拟交易，再把数额作为 `value` 传入。

### 5. 写入中枢必须来自持有人的地址

TAP-10 §13.4 列出 DeWebHub 对每次写入做的检查；第 4 步是处理器的 `ownerOf(#ID)` 返回 `msg.sender`，否则 `NotHolder`。所以为一个容器写
TapeSend 消息或密钥记录的，是电路持有人的地址本身：不是持有人委托的钥匙，也不是容器经 `execute`（容器的地址不是持有人）。

对 TapeAPI 的含义：Agent 自己的钥匙不能为 Agent 的容器写 TapeSend 消息，只有持有人的地址可以。（TAP-18 §9 改用 TAP-13 调用承载任务消息，
这需要一个在线端点。）

## 按链

| | BNB 智能链（56） | X Layer（196） | Base（8453） |
|---|---|---|---|
| TapeOut 名字 | `<#ID>.<处理器>.tape`，不带区号 | `<#ID>.2.<处理器>.tape`（区号 2） | `<#ID>.3.<处理器>.tape`（区号 3） |
| TapeOut 合约（工厂、开通合约、站点存储、付费合约、ERC-6551 注册表） | 有代码 | 有代码 | 有代码 |
| DeWebHub `0xe61A9C7213a6Aa616C246a2B569e555B417b25ee` | 有代码；实现 `0x80aFE7B7…7EE85` | 有代码；实现 `0xdCC57797…3F9C6` | 有代码；实现 `0x38A2d320…23867` |
| 容器信标与逻辑 | `0xE88f…5013` → `0xD4D2…0308` | `0x9b13…8f44` → `0x6B6f…996B` | `0x9b13…8f44` → `0x6B6f…996B` |
| 容器信标所有者 | Safe `0xB3D8…3138`，5 取 3 | 同左 | 同左 |
| 电路信标所有者 | 0 | 0 | 0 |
| 容器 `isValidSignature` | 零字 | 零字 | 零字 |
| `execute` 费 | 0.0002 BNB | 0.0013 OKB | 0.00006 ETH |
| ERC-8004 Identity Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | 有代码（130 字节） | 有代码（130 字节） | 有代码（130 字节） |
| ERC-8004 Reputation Registry `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | 有代码（130 字节） | 有代码（130 字节） | 有代码（130 字节） |
| MetaMask Delegation Framework（ERC-7710 的一个实现），v1.3.0：DelegationManager `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`、EIP7702StatelessDeleGator `0x63c0c19a282a1B52b07dD5a65b58948A07DAE32B` | 两处都有代码 | **两处都没有代码** | 两处都有代码 |
| EIP-7702 账户 | 未读（见下） | 未读 | 未读 |
| ChannelBus `0x486110c35d9b90a9d6D85c8063A065f9e7b6b707` | 有代码（977 字节） | 无代码 | 无代码 |
| TapeAPI 的支付（托管、BEM） | 只在这条链 | 无 | 无 |
| 默认节点（SDK） | 3 家运营方，quorum 2 | 2 家运营方，quorum 2：**没有余量**，任一家停下，所有读取都停 | 4 家运营方，quorum 2 |
| 2026-11-09 的节点实况 | 对几分钟前的块，48 Club 回答 `not supported`、NodeReal 回答 `missing trie node`：钉一个新近的块，或用归档节点 | 两家都回答了 | dRPC 对部分读取限流；Allnodes 的 `eth_getLogs` 每次最多 50,000 个块 |

ERC-8004 与委托框架的地址是各自项目公布的；本页只核对了那里有代码，没有核对代码是什么。不找一个已经在用 EIP-7702 的账户，单靠读合约看不出一条链是否
启用了 EIP-7702；本页没有读这样的账户，因此不对它下任何结论。这里没有任何内容表示这些项目与 TapeAPI 或 TapeOut 有任何关系。

## 自己再读一遍

该链的任何节点都可以。每条命令都是免费的只读调用，都不需要密钥。加上 `--block <块号>` 就在上面所列的块上读（BNB 智能链的公共节点只保留新近的状态：
读旧块请用归档节点）。

```sh
RPC=https://bsc-mainnet.public.blastapi.io     # X Layer: https://rpc.xlayer.tech   Base: https://base-rpc.publicnode.com
CONTAINER=0x86DDaEF00401E3F10418398D67D7189fc458eA95   # 该链任何一个已开通的容器

# 1. 容器是指向容器实现的代理；容器实现的代码里写着信标地址
cast code $CONTAINER --rpc-url $RPC
cast code 0xAf4E78a2257C9c5480c2F8310E3b00437260751d --rpc-url $RPC    # 找 7f000000000000000000000000<信标>
BEACON=0xE88f14464eFe088267bBb8C5A7e6012F9CB75013                     # X Layer 与 Base：0x9b135f586F7850A3Fa92210c298F732b20bC8f44

# 2. 信标的逻辑与所有者；所有者是一个 Safe
cast call $BEACON "implementation()(address)" --rpc-url $RPC
cast call $BEACON "owner()(address)" --rpc-url $RPC
cast call $BEACON "pendingOwner()(address)" --rpc-url $RPC
OWNER=0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138
cast call $OWNER "VERSION()(string)" --rpc-url $RPC
cast call $OWNER "getThreshold()(uint256)" --rpc-url $RPC
cast call $OWNER "getOwners()(address[])" --rpc-url $RPC
cast call $OWNER "getModulesPaginated(address,uint256)(address[],address)" 0x0000000000000000000000000000000000000001 10 --rpc-url $RPC

# 3. 对容器任何签名都无效；持有人是有效的签名人
cast call $CONTAINER "isValidSignature(bytes32,bytes)(bytes4)" 0x$(printf '11%.0s' {1..32}) 0x$(printf 'ab%.0s' {1..65}) --rpc-url $RPC
HOLDER=$(cast call $CONTAINER "owner()(address)" --rpc-url $RPC)
cast call $CONTAINER "isValidSigner(address,bytes)(bytes4)" $HOLDER 0x --rpc-url $RPC

# 4. execute 费：以持有人为 from、不带 value 模拟；revert 数据的第二个字就是以 wei 计的费
cast call $CONTAINER "execute(address,uint256,bytes,uint8)" $HOLDER 0 0x 0 --from $HOLDER --rpc-url $RPC

# 5. 电路信标没有所有者（X Layer 与 Base：0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C）
cast call 0xf8D6d8EB894d6971c8976Ad8b4971cbEFE028156 "owner()(address)" --rpc-url $RPC

# 合约是否存在：回答为空（0x）即没有代码
cast code 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432 --rpc-url $RPC
cast code 0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3 --rpc-url $RPC
```

在 BNB 智能链上，监控替你做第 2 步的前两次读取：`node scripts/monitor.mjs --json` 把它们和读取所在的块一起列在 `containerBeacon` 下。

## 本页不说的

- 这个 Safe 的钥匙由谁持有、它会按什么流程升级容器、会不会升级。这些都不在链上。
- `execute` 费是否固定。今天三条链要的数额不同；这里读到的任何东西都说明不了它会不会变、怎样变。
- 容器将来会不会回答 EIP-1271，或者像处理器那样被冻结。
- BNB 智能链与 X Layer 上信标的历史。
