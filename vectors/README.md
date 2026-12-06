# @tapeapi/vectors (experimental, 0.1.0)

Test vectors for anyone who implements the TapeAPI TAPs and drafts from their text, in any language, and a checker that
runs your program against them.

- `files/`: vector files copied byte for byte. `files/taps/<ref>/` are the TAPs' own files from
  [TapeOutProtocol/TAPs](https://github.com/TapeOutProtocol/TAPs) at the commits in `manifest.json` (`main` for the
  merged TAPs, `prNN` for an open draft at its head). `files/tapeapi/` are this repository's own vector files.
  Nothing was generated or edited for this package.
- `manifest.json`: for every file, its source (repository, commit, path), size, SHA-256, the TAP or draft it follows
  with the draft head and the status, and the section the source text names for it (`null` where it names none).
- `SHA256SUMS`: check the files with `shasum -a 256 -c SHA256SUMS` in this folder.
- `bin/tapeapi-conform-run.js`: the checker. Your program reads one JSON case per line on standard input and writes one
  JSON result per line on standard output; the checker compares, prints every difference and the totals, and exits 0
  only when every case agrees. It depends on nothing but Node.js 24 or later.
- `examples/sdk-impl.mjs` (built on `@tapeapi/sdk` and `@tapeapi/passport`, agrees with every case),
  `examples/verify-impl.mjs` (since 4.0.0: built on `@tapeapi/verify` alone, agrees with every case of the ten suites
  verify covers and skips the passport ones) and `examples/wrong-impl.mjs` (one deliberate fault, to show what a
  difference looks like).

Start with [IMPLEMENTING.md](IMPLEMENTING.md): what to implement first, which section each group follows, the line
protocol and how to test yourself.

```sh
node bin/tapeapi-conform-run.js --list
node bin/tapeapi-conform-run.js -- python3 my_impl.py
node bin/tapeapi-conform-run.js --suite tap11 --suite tap13 -- ./my-impl
```

Status of the texts, as of 2026-12-03: TAP-11, TAP-13 to TAP-19 and TAP-21 merged as Draft (merging is not adoption);
#52 and #83 submitted (in review); #54, #77 and #84 submitted, now a draft PR. A draft's text and vectors can change;
each file here is pinned to the head it was read at. A vector says what a value must be; agreeing with every vector
does not make an implementation safe, and nothing here is a statement about any implementation.

Not published to npm, and not one of the GitHub Release's tarballs: use it from a checkout. Licences: the files under `files/taps/` are CC0-1.0 under the TAPs repository's `LICENSE`
(copied as `files/taps/main/LICENSE`), which names test vectors. The files under `files/tapeapi/` keep this repository's
licences: `LICENSE-SPEC` (copied as `files/tapeapi/LICENSE-SPEC`) dedicates the specification text in `spec/` to CC0
and puts everything it does not cover under MIT; it does not name the vector files. The checker and the examples are MIT
(`LICENSE`).

---

# @tapeapi/vectors（实验性，0.1.0）

给按文本自己实现 TapeAPI 各 TAP 与草案的人用的测试向量（任何语言都可以），外加一个拿这些向量检查你的程序的对照工具。

- `files/`：逐字节复制的向量文件。`files/taps/<ref>/` 是 TAPs 仓库自己的文件，提交见 `manifest.json`（`main` 是已合并的
  TAP，`prNN` 是未合并草案的头）；`files/tapeapi/` 是本仓库自己的向量文件。没有为本包生成或修改任何内容。
- `manifest.json`：每个文件的来源（仓库、提交、路径）、字节数、SHA-256、对应的 TAP 或草案（含草案头与状态），以及来源文本为它
  写明的章节（没写的为 `null`）。
- `SHA256SUMS`：在本目录运行 `shasum -a 256 -c SHA256SUMS` 核对。
- `bin/tapeapi-conform-run.js`：对照工具。你的程序从标准输入逐行读 JSON 用例，向标准输出逐行写 JSON 结果；工具逐条比对，
  打印每处差异与计数，只有全部一致才以 0 退出。除 Node.js 24 及以上外不依赖任何东西。
- `examples/sdk-impl.mjs`（基于 `@tapeapi/sdk` 与 `@tapeapi/passport`，与全部用例一致）、`examples/verify-impl.mjs`（4.0.0 起：只基于
  `@tapeapi/verify`，在 verify 覆盖的十个套件上全部一致，护照相关的用例跳过）和 `examples/wrong-impl.mjs`（故意留一处错误，展示差异长什么样）。

从 [IMPLEMENTING.md](IMPLEMENTING.md) 开始：先实现什么、每组向量对应哪一节、逐行协议、怎么自测。

文本状态（截至 2026-12-03）：TAP-11、TAP-13 至 TAP-19、TAP-21 合并为 Draft（合并不等于被采纳）；#52、#83 已提交（评审中）；
#54、#77、#84 已提交，目前转为 draft PR。草案的文字与向量都可能变，这里每个文件都钉在读取时的头上。向量只说明一个值应当是什么；
与全部向量一致不说明实现是安全的，这里也不对任何实现作任何表态。

不发布到 npm，也不在 GitHub Release 的 tarball 里：在仓库检出里使用。许可：`files/taps/` 下的文件按 TAPs 仓库的 `LICENSE`（复制为 `files/taps/main/LICENSE`，其中写明包括测试向量）
为 CC0-1.0。`files/tapeapi/` 下的文件沿用本仓库的许可：`LICENSE-SPEC`（复制为 `files/tapeapi/LICENSE-SPEC`）把 `spec/` 里的
规范文本放入 CC0，其余部分为 MIT；它没有点名向量文件。对照工具与示例为 MIT（`LICENSE`）。
