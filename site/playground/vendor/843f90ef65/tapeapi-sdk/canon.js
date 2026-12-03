// 3.2: canonical JSON (TAPI-21 §3.3, RFC 8785) lives in @tapeapi/verify and is re-exported here unchanged (the same
// functions). / 3.2：规范 JSON 搬进了 @tapeapi/verify，这里原样转发（同一批函数）。
export { FORBIDDEN_KEYS, findDuplicateKey, safeParseJSON, canonicalJSON } from '@tapeapi/verify'
