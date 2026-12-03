// @experimental (phase 1) The enforcement backends: what bounds an agent key's spending on chain. A backend answers the
// limiter's questions about a voucher; the mandate, its rules, the record and the budget are the same for every backend.
// Any other value of `enforcement` is phase 0, as before. / 执行后端；其它取值一律是阶段 0
// 3.3: the backends live in pay-facts-enforcement.js (moved there verbatim); re-exported here, the same objects
// 3.3：后端在 pay-facts-enforcement.js（原样移去）；这里转发，对象相同
export { ENFORCEMENTS, enforcementBackend } from './pay-facts-enforcement.js'
