import { keccak_256 } from '@noble/hashes/sha3'
import { bytesToHex, hexToBytes as nobleHexToBytes, concatBytes, utf8ToBytes } from '@noble/hashes/utils'
import { TapeAPIError } from './errors.js'

// ---------- hex 工具 / hex helpers ----------
export function strip0x(h) { return h.startsWith('0x') || h.startsWith('0X') ? h.slice(2) : h }
export function hexToBytes(h) {
  if (typeof h !== 'string') throw new TapeAPIError('ABI_INVALID', 'hex must be string')
  let s = strip0x(h)
  if (s.length % 2) s = '0' + s
  if (!/^[0-9a-fA-F]*$/.test(s)) throw new TapeAPIError('ABI_INVALID', 'bad hex')
  return nobleHexToBytes(s)
}
export function toHex(bytes) { return '0x' + bytesToHex(bytes) }
export { bytesToHex, concatBytes, utf8ToBytes }

export function keccak256(data) {
  const b = typeof data === 'string' ? (data.startsWith('0x') ? hexToBytes(data) : utf8ToBytes(data)) : data
  return keccak_256(b)
}

// ---------- 地址 / addresses ----------
export function isAddress(a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a) }
export function checksumAddress(a) {
  if (!isAddress(a)) throw new TapeAPIError('ABI_INVALID', `bad address ${a}`)
  const low = strip0x(a).toLowerCase()
  const h = bytesToHex(keccak_256(utf8ToBytes(low)))
  let out = '0x'
  for (let i = 0; i < 40; i++) out += parseInt(h[i], 16) >= 8 ? low[i].toUpperCase() : low[i]
  return out
}
export function eqAddr(a, b) { return typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase() }

// ---------- 编码 / encoding ----------
const UINT_RE = /^uint(\d+)$/
// {name,type} 描述符归一为纯类型 / Normalise {name,type} descriptors to bare types.
function norm(t) { return (typeof t === 'object' && t !== null && t.type !== 'tuple') ? t.type : t }
function isTuple(t) { return typeof t === 'object' && t !== null && t.type === 'tuple' }
function isDynamic(t) {
  t = norm(t)
  if (isTuple(t)) return t.components.some(isDynamic)
  return t === 'string' || t === 'bytes'
}
function headLen(t) {
  t = norm(t)
  if (isDynamic(t)) return 32
  if (isTuple(t)) return t.components.reduce((n, c) => n + headLen(c), 0)
  return 32
}
function toBig(v, t) {
  if (typeof v === 'bigint') return v
  if (typeof v === 'number') { if (!Number.isSafeInteger(v)) throw new TapeAPIError('ABI_INVALID', `unsafe number for ${t}`); return BigInt(v) }
  if (typeof v === 'string' && /^(0x[0-9a-fA-F]+|\d+)$/.test(v)) return BigInt(v)
  if (typeof v === 'boolean') return v ? 1n : 0n
  throw new TapeAPIError('ABI_INVALID', `cannot convert ${String(v)} to ${t}`)
}
function padUint(v, bits) {
  if (v < 0n || v >= (1n << BigInt(bits))) throw new TapeAPIError('ABI_INVALID', `uint${bits} out of range`)
  return hexToBytes(v.toString(16).padStart(64, '0'))
}
function padRight(b) {
  const out = new Uint8Array(Math.ceil(b.length / 32) * 32); out.set(b); return out
}
function encodeOne(t, v) {
  t = norm(t)
  if (isTuple(t)) {
    const vals = Array.isArray(v) ? v : t.components.map(c => v[c.name])
    return encodeParams(t.components, vals)
  }
  if (t === 'address') { if (!isAddress(v)) throw new TapeAPIError('ABI_INVALID', `bad address ${v}`); return hexToBytes(strip0x(v).toLowerCase().padStart(64, '0')) }
  if (t === 'bool') return padUint(toBig(v, t), 8)
  const m = UINT_RE.exec(t)
  if (m) return padUint(toBig(v, t), Number(m[1]))
  if (t === 'bytes32') { const b = typeof v === 'string' ? hexToBytes(v) : v; if (b.length !== 32) throw new TapeAPIError('ABI_INVALID', 'bytes32 length'); return b }
  if (t === 'bytes') { const b = typeof v === 'string' ? hexToBytes(v) : v; return concatBytes(padUint(BigInt(b.length), 256), padRight(b)) }
  if (t === 'string') { const b = utf8ToBytes(v); return concatBytes(padUint(BigInt(b.length), 256), padRight(b)) }
  throw new TapeAPIError('ABI_INVALID', `unsupported type ${JSON.stringify(t)}`)
}
export function encodeParams(types, values) {
  if (types.length !== values.length) throw new TapeAPIError('ABI_INVALID', 'arity mismatch')
  const heads = [], tails = []
  let offset = types.reduce((n, t) => n + headLen(t), 0)
  types.forEach((t, i) => {
    if (isDynamic(t)) {
      const enc = encodeOne(t, values[i])
      heads.push(padUint(BigInt(offset), 256)); tails.push(enc); offset += enc.length
    } else heads.push(encodeOne(t, values[i]))
  })
  return concatBytes(...heads, ...tails)
}
