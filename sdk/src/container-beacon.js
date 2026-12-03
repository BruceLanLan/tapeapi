// The beacon behind every TapeOut container's logic on BNB Smart Chain, and what it answered when this was written. A
// container is an ERC-6551 proxy to accountImplementation (chains.js), which is a beacon proxy: the beacon address is in its
// bytecode, and beacon.implementation() is the logic every container runs (execute, isValidSignature, ...). Read 2026-11-09,
// read-only, at BSC block 132553371 on the SDK's three default operators (NodeReal, Alchemy, 48 Club), all three equal:
// implementation() and owner() (a Safe proxy, VERSION() 1.4.1, threshold 3 of 5); docs/guides/container-facts.md lists the
// reads and the commands that repeat them. One copy: scripts/monitor.mjs and tapeapi-mcp's inspect (agent-checks.js) both
// import it. Leaf module: no imports.
// BNB Smart Chain 上所有 TapeOut 容器逻辑背后的信标，以及写这段时它的回答。容器是指向 accountImplementation 的 ERC-6551 代理，
// accountImplementation 又是信标代理：信标地址写在它的字节码里，beacon.implementation() 就是所有容器运行的逻辑。2026-11-09 在 BSC
// 块 132553371 上经 SDK 的三家默认运营方只读读出，三家一致：implementation() 与 owner()（一个 Safe 代理，VERSION() 1.4.1，5 取 3）。
// 只有这一份：监控（scripts/monitor.mjs）和 tapeapi-mcp 的 inspect（agent-checks.js）都从这里导入。叶子模块，不导入任何东西。
export const CONTAINER_BEACON = Object.freeze({
  chainId: 56,
  beacon: '0xe88f14464efe088267bbb8c5a7e6012f9cb75013',
  implementation: '0xd4d2262d70015246bb08812e748f3260a2650308',
  owner: '0xb3d85b42a045c1a88d800cad0f55d2566a4d3138',
  readAt: Object.freeze({ block: 132553371, date: '2026-11-09' }),
})
