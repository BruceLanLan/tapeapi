# Implementing from the text, and checking yourself

English first; 中文在后。

This page is for someone who writes their own implementation from the TAP texts, without TapeAPI's code. It says what
to build first, which section each group of vectors follows, how the checker talks to your program, and how to check
yourself. The vectors and the texts are the reference; the SDK is one implementation among others.

## 1. What to implement first

Each step uses only what the steps before it built.

1. **Canonical JSON** (TAP-11 §6; TAP-13 adds cases). Everything that is signed or hashed as JSON goes through it.
   Suites `tap11.canonical-json`, `tap13.canonical-json-extra`, `tapi21.canon`.
2. **EIP-712 digests and signature recovery** (TAP-11 §4). The delegation type, the TAP-11 domain on chains 56, 8453 and
   196, recovery with `v` 0/1 read as 27/28 and high `s` refused. Suites `tap11.delegation`, `tapi20.delegation`.
3. **The manifest content signature** (TAP-11 §5): canonical JSON of the manifest without `contentSig`, then step 2.
   Suites `tap11.content-signature`, `tapi20.content`.
4. **Signed responses** (TAP-13 §4, §5): the 139-byte preimage, the digest, EIP-191, and the binding rules. Suites
   `tap13.envelope`, `tapi21.envelope`.
5. **Agent passport** (draft #83 at head `cbf4e03`, submitted (in review)): first the pure rules (`passport.passport-key`,
   `passport.forbidden-name`, `passport.canonical-json`, `passport.listing`, `passport.runtime-call`,
   `passport.delegation-proposal`), then `passport.resolution`, which replays 97 recorded chain snapshots in the draft's
   snapshot format `tap-agent-passport-snapshot/1`. Your resolver reads the snapshot instead of a node.
6. Then whatever you need of the files the checker does not run yet (section 3), with the check scripts the TAPs
   repository ships next to them (`check.py` and others under each `assets/` folder).

`tapi22.voucher` (TAPI-22 §3.1, TapeAPI's own document) needs only steps 1 and 2.

## 2. What the checker runs

| Suite | Cases | Text | File |
|---|---:|---|---|
| `tap11.canonical-json` | 13 | TAP-11 §6 | `files/taps/main/assets/tap-11/canonical-json.json` |
| `tap13.canonical-json-extra` | 12 | TAP-13 §2, TAP-11 §6 | `files/taps/main/assets/tap-13/canonical-json-extra.json` |
| `tapi21.canon` | 20 | TAPI-21 §3.3 | `files/tapeapi/spec/vectors/tapi-21-canon.json` |
| `tap11.delegation` | 13 | TAP-11 §4 | `files/taps/main/assets/tap-11/delegation.json` |
| `tapi20.delegation` | 2 | TAPI-20 §3.4 | `files/tapeapi/spec/vectors/tapi-20-delegation.json` |
| `tap11.content-signature` | 2 | TAP-11 §5 | `files/taps/main/assets/tap-11/content-signature.json` |
| `tapi20.content` | 2 | TAPI-20 §3.10 | `files/tapeapi/spec/vectors/tapi-20-content.json` |
| `tap13.envelope` | 16 | TAP-13 §4, §5 | `files/taps/main/assets/tap-13/envelope.json` |
| `tapi21.envelope` | 4 | TAPI-21 §3.2 | `files/tapeapi/spec/vectors/tapi-21-envelope.json` |
| `tapi22.voucher` | 3 | TAPI-22 §3.1 | `files/tapeapi/spec/vectors/tapi-22-voucher.json` |
| `passport.resolution` | 97 | draft #83 | `files/taps/pr83/assets/tap-draft-agent-passport/vectors.json` |
| `passport.passport-key` | 10 | draft #83 | same file |
| `passport.forbidden-name` | 20 | draft #83 | same file |
| `passport.canonical-json` | 4 | draft #83 (rule R-5, TAP-11 §6) | same file |
| `passport.listing` | 3 | draft #83 | same file |
| `passport.runtime-call` | 12 | draft #83 | same file |
| `passport.delegation-proposal` | 6 | draft #83 | same file |

239 cases. Six vector entries are not run because JSON cannot carry them: four `tapi21.canon` negatives written as
JavaScript values (`-0`, `NaN`, `Infinity`, a value with `toJSON`), the `invalid` entry of TAP-11's
`content-signature.json` and the `moved` entry of `tapi-20-content.json` (each gives a signature without the content it
is checked against). `--list` prints this table from the code; `manifest.json` gives the sections of every file.

TAPI-20 to TAPI-23 are TapeAPI's own documents, not TAPs; parts of them were merged as TAP-11, TAP-13, TAP-15, TAP-16,
TAP-17 and TAP-21 (merged as Draft; merging is not adoption). Where a TAP and a TAPI document both have a file, the TAP
file is the one that follows the TAP text.

## 3. Files the checker does not run yet

Copied and pinned all the same; check them with the TAPs repository's own scripts or your own test code.

| Text | Files |
|---|---|
| TAP-11 §2 (and its Test Cases) | `mainnet-11-1013.json`, `mainnet-11-1013-resolved.json`, `mainnet-12-1013-resolved.json` |
| TAP-14 | all seven files of `assets/tap-14/` |
| TAP-15 | `tools-digest.json`, `envelopes.json`, `hidden-text.json` |
| TAP-16 | `attested-read.json`, `contradiction-record.json` |
| TAP-17 | the seven files of `assets/tap-17/` |
| TAP-18 | `vectors.json`, `worked-examples.json`, `thread-revocation-vectors.json` |
| TAP-19 | `epoch.json`, `messages.json`, `membership.json`, `negative.json` |
| TAP-21 | `trie.json`, `layouts-mainnet.json`, `negative.json`, `mainnet-bsc-11.1013.json` |
| draft #52 (in review) | four files of `assets/tap-draft-payment-vouchers/` |
| draft #54 (draft PR) | `reviews.json` |
| draft #77 (draft PR) | `visitor-grant.json` |
| draft #83 (in review) | the `feedback` (22) and `feedbackParams` (1) entries of `vectors.json` |
| draft #84 (draft PR) | `vectors.json` and the five `policies/*.tapnet` files |
| TapeAPI's own | the other files under `files/tapeapi/` (channels, groups, proofs, attested reads, AI receipts, proposals) |

## 4. The line protocol

The checker starts your program (no shell; the arguments after `--` are passed as they are), writes every case to its
standard input, one JSON object per line, then closes standard input:

```json
{"id":"tap11.delegation/valid/0","op":"delegation","input":{"chainId":56,"verifyingContract":"0xe61A…","container":"0x86DD…","signer":"0x1563…","expires":1791592000,"sig":"0x994d…1c"}}
```

Your program writes one line per case to standard output, in any order:

```json
{"id":"tap11.delegation/valid/0","output":{"digest":"0xb6c9…","recoversTo":"0x19E7…"}}
{"id":"…","skip":"not implemented yet"}
{"id":"…","error":"what went wrong"}
```

Then it exits with status 0. Write nothing else on standard output (use standard error for logs). An `id` names the
vector entry it comes from, and sometimes its group (`valid`, `invalid`, `negative`); compute from `op` and `input` only.

Comparison:

- Only the fields the vector states are compared; extra fields are ignored. Two `0x` hex strings compare without regard
  to case (an address can be EIP-55 or lower case). Everything else must be equal as a JSON value.
- `"recoversTo": null` means the signature is refused (for example high `s`, `v` outside 27/28 after reading 0/1 as
  27/28, not 65 bytes). An address there means it was accepted.
- `"reject": true` means the input has no canonical form. A refusal where the vector has a canonical form is a difference.
- `error` is a difference; `skip` is counted and makes the run fail unless `--allow-skip`.
- A case without exactly one answer, a line that is not JSON, an answer for an unknown id, a non-zero exit and a run past
  `--timeout` all make the run fail.

Exit code of the checker: 0 when every selected case agrees; 1 otherwise; 2 on a usage error.

## 5. The operations

Inputs are as in the vector file; numbers are JSON numbers, large integers are decimal strings as the vectors write them.

| `op` | `input` | `output` fields compared |
|---|---|---|
| `canonical-json-text` | `text` (JSON text) | `canonical`, `keccak256` of its UTF-8 bytes; or `reject: true` |
| `canonical-json-value` | `value` (a JSON value) | as above |
| `passport-canonical-json` | `value` | `canonical`, by the passport draft's rule R-5 |
| `delegation` | `chainId`, `verifyingContract`, `container`, `signer`, `expires`, `sig` (optional) | `domainSeparator`, `structHash`, `digest`; `recoversTo` when `sig` is given |
| `delegation-expiry` | `now`, `expires` | `valid` (TAP-11 §4.3) |
| `recover` | `digest`, `sig` | `recoversTo` |
| `content-signature` | `chainId`, `verifyingContract`, `manifest` (as published, with `contentSig`), `signerKey` | `canonical` (without `contentSig`), `contentHash`, `structHash`, `digest`, `sig` (RFC 6979), `recoversTo` |
| `envelope` | `container`, `id`, `method`, `params`, `ok`, `body`, `ts`, and `signerKey` or `sig` | `canonicalRequest`, `keccakId`, `keccakRequest`, `canonicalBody`, `keccakBody`, `preimage`, `digest`, `personalDigest`, `sig` (when `signerKey` is given, RFC 6979), `recoversTo` |
| `voucher` | `chainId`, `verifyingContract`, `consumer`, `provider`, `cumulative`, `expires`, `sig` | `digest`, `recoversTo` |
| `passport-resolve` | `snapshot` | `state`, `reasons`, `warnings`, `display` (English), `agentId` |
| `passport-key` | `bytes` (hex) | `ok` with `chainId`, `processor`, `tokenId`; or `ok: false` with `reason` |
| `passport-forbidden-name` | `name` | `forbidden` |
| `passport-listing` | `chainId`, `agentId`, `registry`, `container`, `issued`, `sig`, `signerKey` (optional) | `digest`, `recoversTo` (lower case or EIP-55), and with `signerKey`: `typeHash`, `domainSeparator`, `structHash`, `signature` |
| `passport-runtime-call` | `config`, `to`, `data`, `fromCounterpartyText` | `allowed` |
| `passport-delegation-proposal` | `now`, `expires`, `isDefault`, `signerGeneratedHere` | `ok` |

The private keys in the vectors are published test keys (repeated bytes, or keys the files derive in the open). Never use
them for anything else.

## 6. How to check yourself

```sh
cd vectors
shasum -a 256 -c SHA256SUMS                      # the files are the pinned bytes
node bin/tapeapi-conform-run.js --list           # suites and counts
node bin/tapeapi-conform-run.js --cases > cases.jsonl   # what your program will read (no expected values)
node bin/tapeapi-conform-run.js --suite tap11 --allow-skip -- python3 my_impl.py   # while you build it
node bin/tapeapi-conform-run.js -- python3 my_impl.py                              # the whole run; exit 0 = every case agrees
node bin/tapeapi-conform-run.js --json result.json -- ./my-impl                    # every result as JSON
```

The two examples show both outcomes: `node bin/tapeapi-conform-run.js -- node examples/sdk-impl.mjs` (239 of 239) and
`node bin/tapeapi-conform-run.js -- node examples/wrong-impl.mjs` (three high-`s` cases differ; exit 1). A third,
`examples/verify-impl.mjs` (since 4.0.0), is built on `@tapeapi/verify` alone: run with `--suite tap11 --suite tap13
--suite tapi20 --suite tapi21 --suite tapi22` it agrees with all 87 cases of those ten suites.

## 7. Where the vectors disagree with each other

- **`1e+21` in canonical JSON.** Draft #83's `canonicalJson` case `canon-2` gives `{"n":1e+21,…}` a canonical form
  (`…"n":1e+21}`). TAPI-21's `tapi-21-canon.json` (negative case "integer written in exponent form past 2^53") refuses
  the value `1e+21` as an integer above 2^53 − 1. TAP-11 §6 rule 3 refuses "an integer whose absolute value exceeds
  2^53 − 1" and does not say whether a number written with an exponent is an integer. The checker keeps the two as
  separate operations (`canonical-json-value` and `passport-canonical-json`); an implementation that follows both must
  tell them apart.

---

# 按文本实现，并自己检查

这一页写给不用 TapeAPI 代码、按 TAP 文本自己写实现的人：先做什么、每组向量对应哪一节、对照工具怎么和你的程序交流、怎么自测。
标准是向量和文本；SDK 只是实现之一。

## 1. 先实现什么

每一步只用到前面各步做好的东西。

1. **规范 JSON**（TAP-11 §6；TAP-13 补充用例）。所有按 JSON 签名或求哈希的东西都要经过它。套件 `tap11.canonical-json`、
   `tap13.canonical-json-extra`、`tapi21.canon`。
2. **EIP-712 摘要与签名恢复**（TAP-11 §4）：委托类型；TAP-11 的域在链 56、8453、196 上的值；`v` 为 0/1 时按 27/28 读，高 `s`
   拒绝。套件 `tap11.delegation`、`tapi20.delegation`。
3. **清单内容签名**（TAP-11 §5）：去掉 `contentSig` 后的规范 JSON，再走第 2 步。套件 `tap11.content-signature`、`tapi20.content`。
4. **签名应答**（TAP-13 §4、§5）：139 字节的原像、摘要、EIP-191，以及绑定规则。套件 `tap13.envelope`、`tapi21.envelope`。
5. **Agent 护照**（草案 #83，头 `cbf4e03`，已提交（评审中））：先做纯规则（`passport.passport-key`、`passport.forbidden-name`、
   `passport.canonical-json`、`passport.listing`、`passport.runtime-call`、`passport.delegation-proposal`），再做
   `passport.resolution`：按草案的快照格式 `tap-agent-passport-snapshot/1` 回放 97 份记录下来的链上状态，你的解析器读快照而不是节点。
6. 再按需要处理工具暂时不跑的文件（第 3 节），用 TAPs 仓库放在旁边的检查脚本（各 `assets/` 目录下的 `check.py` 等）。

`tapi22.voucher`（TAPI-22 §3.1，TapeAPI 自己的文档）只需要第 1、2 步。

## 2. 工具跑哪些

套件表见英文第 2 节（名字、用例数、文本、文件都一样），共 239 个用例。有 6 条向量因为 JSON 装不下而不跑：`tapi21.canon` 里四条
用 JavaScript 值写的反例（`-0`、`NaN`、`Infinity`、带 `toJSON` 的值），TAP-11 `content-signature.json` 的 `invalid` 一条，
`tapi-20-content.json` 的 `moved` 一条（这两条只给签名，不给它要核对的内容）。`--list` 直接从代码打印这张表；每个文件的章节见
`manifest.json`。

TAPI-20 到 TAPI-23 是 TapeAPI 自己的文档，不是 TAP；其中一部分已合并为 TAP-11、TAP-13、TAP-15、TAP-16、TAP-17、TAP-21
（合并为 Draft，合并不等于被采纳）。同一件事 TAP 和 TAPI 文档都有向量文件时，跟随 TAP 文本的是 TAP 的那份。

## 3. 工具暂时不跑的文件

同样逐字节复制并钉住；用 TAPs 仓库自带的脚本或你自己的测试代码检查。清单见英文第 3 节：TAP-11 的三份主网记录，TAP-14、TAP-15、
TAP-16、TAP-17、TAP-18、TAP-19、TAP-21 的全部文件，草案 #52（评审中）、#54（draft PR）、#77（draft PR）、#84（draft PR）的文件，
#83 的 `feedback`（22 条）与 `feedbackParams`（1 条），以及 `files/tapeapi/` 下其余的文件。

## 4. 逐行协议

工具启动你的程序（不经 shell，`--` 之后的参数原样传入），把每个用例写到它的标准输入，一行一个 JSON 对象，写完关闭标准输入。
你的程序每个用例向标准输出写一行，顺序不限：`{"id","output"}`，或 `{"id","skip":"原因"}`，或 `{"id","error":"出错信息"}`；
写完以 0 退出。标准输出不要写别的（日志写标准错误）。`id` 指明它来自哪条向量，有时也带着组名（`valid`、`invalid`、
`negative`）；计算只能依据 `op` 与 `input`。例子见英文第 4 节。

比对规则：

- 只比较向量写出的字段，多出的字段不管。两个 `0x` 十六进制字符串不区分大小写（地址可以是 EIP-55 或小写）。其余必须是相同的 JSON 值。
- `"recoversTo": null` 表示签名被拒绝（例如高 `s`；把 0/1 读成 27/28 之后 `v` 仍不是 27 或 28；不是 65 字节）。写地址表示接受。
- `"reject": true` 表示输入没有规范形式。向量给了规范形式而你说拒绝，算差异。
- `error` 算差异；`skip` 计数，除非加 `--allow-skip`，否则整次运行不算全过。
- 某个用例没有恰好一个回答、某一行不是 JSON、回答了不存在的 id、程序非 0 退出、超过 `--timeout`，整次运行都不算全过。

工具的退出码：所选用例全部一致为 0；否则为 1；用法错误为 2。

## 5. 操作

各操作的输入与比对字段见英文第 5 节的表。输入照向量文件原样给出；数字是 JSON 数字，大整数照向量的写法是十进制字符串。
向量里的私钥都是公开的测试密钥（重复字节，或文件里公开推导出的密钥），不要用于任何别的用途。

## 6. 怎么自测

命令见英文第 6 节：先 `shasum -a 256 -c SHA256SUMS` 核对文件；`--list` 看套件与计数；`--cases` 看你的程序会读到什么（不含期望值）；
边写边用 `--suite` 加 `--allow-skip`；最后不加 `--allow-skip` 跑全部，退出码 0 表示每个用例都一致；`--json` 输出全部结果。
两个示例展示两种结果：`examples/sdk-impl.mjs` 239 个全部一致；`examples/wrong-impl.mjs` 有三个高 `s` 用例不一致，退出码 1。第三个示例
`examples/verify-impl.mjs`（3.2 候选）只基于 `@tapeapi/verify`：加上 `--suite tap11 --suite tap13 --suite tapi20 --suite tapi21 --suite tapi22`，
这十个套件的 87 个用例全部一致。

## 7. 向量之间对不上的地方

- **规范 JSON 里的 `1e+21`。** 草案 #83 的 `canonicalJson` 用例 `canon-2` 给 `{"n":1e+21,…}` 规范形式（`…"n":1e+21}`）；
  TAPI-21 的 `tapi-21-canon.json`（反例「integer written in exponent form past 2^53」）把 `1e+21` 当作超过 2^53 − 1 的整数拒绝。
  TAP-11 §6 第 3 条拒绝「绝对值超过 2^53 − 1 的整数」，没有说用指数写的数算不算整数。工具把两者分成两种操作（`canonical-json-value`
  与 `passport-canonical-json`）；两边都要跟随的实现必须区分它们。
