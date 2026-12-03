// Internal, not a package export: the SDK's own payment implementation behind the one implicit payment path left, taken
// only when the caller passed no `payment` implementation of its own (createReviewKit and createTapeAPI have none any
// more: they read the inbox and check US dollar quotes with core modules, inbox-reader.js and usd-quote.js):
//   - createAgentKit(api) without payment.escrowPlan / closeOutPlan / closeOutNext (agent-verify.js): the holder's plans.
// The path writes no notice: in the 4.0 candidate (fused) the `payment` plans stay optional and this path stays. Besides
// the forwarding entries (agent-public.js, the root's `usdPricing`), this is the only core module that imports a payment
// file, and scripts/check-pay-decoupling.mjs holds every other core module to that.
// 内部模块，不导出：剩下的一条隐式付款路径背后 SDK 自带的付款实现，只在调用方没有自己传 `payment` 实现时使用：代理工具的持有人
// 计划（评价工具与 call() 的美元报价已不需要：它们用核心模块 inbox-reader.js、usd-quote.js）。这条路径不发提示：4.0 候选（融合）
// 里 `payment` 的计划函数一直可选，这条路径保留。除了转发入口（agent-public.js、根上的 `usdPricing`），这是唯一 import 付款文件的
// 核心模块，其余核心模块由 scripts/check-pay-decoupling.mjs 守住。
export { escrowPlan, closeOutPlan, closeOutNext } from './agent-pay.js'
