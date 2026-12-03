// @tapeapi/verify 0.1.0: the export list, the purity of the sources (no network, no Node-only module, no @tapeapi/sdk),
// the dependencies, and a known answer per group. The vector suites it covers run in vectors/test (examples/verify-impl.mjs).
// Network-free.
// @tapeapi/verify 0.1.0：导出名单、源码的纯净（不联网、不用仅限 Node 的模块、不依赖 @tapeapi/sdk）、依赖，以及每组一个已知答案。
// 它覆盖的向量套件在 vectors/test 里运行（examples/verify-impl.mjs）。不联网。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as V from '@tapeapi/verify'

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))

const EXPORTS = [
  'TapeAPIError',
  'FORBIDDEN_KEYS', 'findDuplicateKey', 'safeParseJSON', 'canonicalJSON',
  'keccak256', 'checksumAddress', 'isAddress', 'eqAddr', 'hexToBytes', 'toHex', 'bytesToHex', 'utf8ToBytes', 'concatBytes', 'encodeParams',
  'recoverAddress', 'parseSignature', 'personalDigest', 'domainSeparator', 'typedDigest',
  'delegationDomain', 'hashDelegation', 'delegationDigest', 'DELEGATION_TYPE', 'DELEGATION_TYPEHASH',
  'voucherDomain', 'hashVoucher', 'voucherDigest', 'recoverVoucherSigner', 'VOUCHER_TYPE', 'VOUCHER_TYPEHASH',
  'manifestContentHash', 'hashManifestContent', 'manifestContentDigest', 'MANIFEST_CONTENT_TYPE', 'MANIFEST_CONTENT_TYPEHASH', 'MANIFEST_CONTENT_FIELD',
  'responseDigest', 'recoverResponseSigner', 'responseRequestHash', 'responseBodyHash', 'responseDigestFromHashes', 'recoverResponseSignerFromHashes',
  'RESPONSE_DIGEST_PREFIX',
]

test('verify 0.1.0 exports exactly the offline verification set: no signer, no decoder, no function table', () => {
  assert.deepEqual(Object.keys(V).sort(), [...EXPORTS].sort())
  for (const n of ['signDigest', 'signResponse', 'privateKeyToAddress', 'randomPrivateKey', 'decodeParams', 'FUNCTIONS', 'delegationTypedData', 'voucherTypedData']) assert.equal(n in V, false, n)
})

test('the package is 0.1.0, experimental, and depends only on the @noble versions the SDK pins', () => {
  assert.equal(pkg.version, '0.1.0')
  assert.match(pkg.description, /experimental/)
  const sdk = JSON.parse(readFileSync(join(PKG, '../sdk/package.json'), 'utf8'))
  assert.deepEqual(Object.keys(pkg.dependencies).sort(), ['@noble/curves', '@noble/hashes'])
  for (const [n, v] of Object.entries(pkg.dependencies)) assert.equal(v, sdk.dependencies[n], `${n} is the SDK's exact version`)
  assert.deepEqual(Object.keys(pkg.exports), ['.', './package.json'])
})

test('the sources are browser-plain: no node:, require, dynamic import, Buffer, process, fetch or @tapeapi/sdk', () => {
  const files = readdirSync(join(PKG, 'src')).filter((f) => f.endsWith('.js'))
  assert.deepEqual(files.sort(), ['abi.js', 'canon.js', 'errors.js', 'index.js', 'sig.js'])
  const bare = new Set()
  for (const f of files) {
    const code = readFileSync(join(PKG, 'src', f), 'utf8').replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, '')
    assert.doesNotMatch(code, /from\s*['"]node:|\brequire\s*\(|\bimport\s*\(/, f)
    assert.doesNotMatch(code, /\bBuffer\b|\bprocess\b|\bfetch\b|\bXMLHttpRequest\b|\bWebSocket\b/, f)
    for (const m of code.matchAll(/from\s*'([^'.][^']*)'/g)) bare.add(m[1])
  }
  assert.deepEqual([...bare].sort(), ['@noble/curves/secp256k1', '@noble/hashes/sha3', '@noble/hashes/utils'])
})

test('known answers: canonical JSON, keccak256, checksum, EIP-712 and EIP-191', () => {
  assert.equal(V.canonicalJSON({ b: 1, a: [true, null, 'x'] }), '{"a":[true,null,"x"],"b":1}')
  assert.equal(V.toHex(V.keccak256('')), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470')
  assert.equal(V.checksumAddress('0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'), '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed')
  assert.equal(V.toHex(V.DELEGATION_TYPEHASH), V.toHex(V.keccak256(V.DELEGATION_TYPE)))
  assert.equal(V.RESPONSE_DIGEST_PREFIX, 'TAPI-1/resp/v2')
  assert.equal(V.MANIFEST_CONTENT_FIELD, 'contentSig')
  assert.throws(() => V.safeParseJSON('{"a":1,"a":2}'), (e) => e instanceof V.TapeAPIError && e.code === 'CANON_INVALID')
  assert.throws(() => V.recoverAddress('0x' + 'ab'.repeat(32), '0x00'), (e) => e instanceof V.TapeAPIError && e.code === 'BAD_SIGNATURE')
})
