// TapeAPI 统一错误类型 / Unified error type carrying a machine-readable code.
// 3.2: the class lives in @tapeapi/verify and is re-exported here: one class, so `instanceof TapeAPIError` holds whichever
// package threw. / 3.2：这个类在 @tapeapi/verify 里，这里转发：只有一个类，无论哪个包抛出，`instanceof TapeAPIError` 都成立。
export { TapeAPIError } from '@tapeapi/verify'
