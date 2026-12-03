// A fake EIP-1193 wallet for the holder console's passport listing, for a browser smoke test only. serve-console.mjs
// injects it into /site/console/ before the page's own script (so the page finds it as window.ethereum), under the
// console's real CSP. Its node answers from a snapshot of the Agent Passport draft's vectors (confirmed-by-agent,
// passport/test/fixtures/vectors.json), and it signs with the draft's published TEST keys, read from that file
// (constants.testKeys): they are for tests and nothing else. It computes the EIP-712 digest of whatever typed data it is
// given, as a real wallet would, records every request, and refuses eth_sendTransaction and every other method it does
// not serve. With &auto=1 it also drives the page (connect, check, sign) and puts the outcome in document.title
// (PASS / FAIL) and window.__listingSmoke.
// Modes (?smoke=): eoa (the holder signs), wrong-key (another key signs), contract (the holder is a contract wallet, an
// EIP-1271 check against a third test key), tamper (the wallet signs another issued), not-holder (another account is
// connected), eip7702 (the holder is an EIP-7702 account whose delegate accepts the third test key's signature), older-block
// (after signing the node answers a block 5000 behind the first read), stale-node (the node's block is an hour old).
// 持有人操作台护照 listing 的假钱包，只用于浏览器冒烟测试。serve-console.mjs 在页面自己的脚本之前把它注入 /site/console/（页面因此
// 把它当作 window.ethereum），并带着操作台真实的 CSP。它的节点按草案向量的快照回答，用草案公开的**测试**密钥签名（从向量文件读取，
// 只用于测试）。它像真钱包一样对收到的任何 typed data 计算 EIP-712 摘要，记录每个请求，拒绝 eth_sendTransaction 及一切它不提供的方法。
import { keccak256, recoverAddress, addressOfKey } from '/site/console/lib.js'

const q = new URLSearchParams(location.search)
const MODE = q.get('smoke') || 'eoa'
const AUTO = q.get('auto') === '1'
const log = []
const typedSeen = []
let vectors = null
const V = async () => (vectors ??= await (await fetch('/passport/test/fixtures/vectors.json', { cache: 'no-store' })).json())
const snap = async () => (await V()).resolution.find((c) => c.id === 'confirmed-by-agent').snapshot
const keys = async () => (await V()).constants.testKeys

// ---------------------------------------------------------------- secp256k1 signing (test only) ----
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n]
const mod = (a, m = P) => ((a % m) + m) % m
const inv = (a, m = P) => { let [r0, r1, s0, s1] = [mod(a, m), m, 1n, 0n]; while (r1) { const k = r0 / r1; [r0, r1] = [r1, r0 - k * r1]; [s0, s1] = [s1, s0 - k * s1] } return mod(s0, m) }
const add = (p, r) => { if (!p) return r; if (!r) return p; if (p[0] === r[0] && mod(p[1] + r[1]) === 0n) return null; const l = p[0] === r[0] ? mod(3n * p[0] * p[0] * inv(2n * p[1])) : mod((r[1] - p[1]) * inv(r[0] - p[0])); const x = mod(l * l - p[0] - r[0]); return [x, mod(l * (p[0] - x) - p[1])] }
const mul = (k, pt) => { let acc = null; for (; k; k >>= 1n) { if (k & 1n) acc = add(acc, pt); pt = add(pt, pt) } return acc }
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const bytes = (h) => Uint8Array.from(h.replace(/^0x/, '').match(/../g) || [], (x) => parseInt(x, 16))
const w = (n) => mod(BigInt(n), 1n << 256n).toString(16).padStart(64, '0')
function sign(digestHex, keyHex) {
  const d = BigInt(keyHex), z = BigInt(digestHex)
  for (let i = 0; ; i++) {
    const k = mod(BigInt('0x' + hex(keccak256(bytes(keyHex.slice(2) + digestHex.slice(2) + w(i))))), N)
    if (!k) continue
    const R = mul(k, G), r = mod(R[0], N)
    if (!r) continue
    let s = mod(inv(k, N) * (z + r * d), N), rec = Number(R[1] & 1n)
    if (!s) continue
    if (s > N / 2n) { s = N - s; rec ^= 1 }
    return '0x' + w(r) + w(s) + (27 + rec).toString(16)
  }
}

// ---------------------------------------------------------------- EIP-712, as a wallet computes it ----
const kh = (h) => hex(keccak256(bytes(h)))
const utf8 = (s) => hex(new TextEncoder().encode(s))
function typeString(types, name) {
  const deps = new Set(), walk = (n) => { for (const f of types[n] ?? []) { const b = f.type.replace(/\[\]$/, ''); if (types[b] && !deps.has(b) && b !== name) { deps.add(b); walk(b) } } }
  walk(name)
  return [name, ...[...deps].sort()].map((n) => `${n}(${types[n].map((f) => `${f.type} ${f.name}`).join(',')})`).join('')
}
function encodeField(types, type, v) {
  if (types[type]) return hashStruct(types, type, v)
  if (type === 'string') return kh(utf8(v))
  if (type === 'bytes') return kh(String(v).slice(2))
  if (type === 'address') return String(v).slice(2).toLowerCase().padStart(64, '0')
  if (/^u?int\d+$/.test(type) || type === 'bytes32') return w(v)
  throw new Error(`fake wallet: unsupported EIP-712 type ${type}`)
}
const hashStruct = (types, name, v) => kh(kh(utf8(typeString(types, name))) + types[name].map((f) => encodeField(types, f.type, v[f.name])).join(''))
const digestOf = (t) => '0x' + kh('1901' + hashStruct(t.types, 'EIP712Domain', t.domain) + hashStruct(t.types, t.primaryType, t.message))

// ---------------------------------------------------------------- the node ----
const SIGS = { isCPU: ['address'], ownerOf: ['uint256'], accountOf: ['address', 'uint256'], isOpened: ['address', 'uint256'], cpuAt: ['uint256'], fileInfo: ['address', 'string'], read: ['address', 'string'], getMetadata: ['uint256', 'string'], getAgentWallet: ['uint256'], tokenURI: ['uint256'], isValidSignature: ['bytes32', 'bytes'] }
const SEL = Object.fromEntries(Object.entries(SIGS).map(([f, t]) => ['0x' + kh(utf8(`${f}(${t.join(',')})`)).slice(0, 8), [f, t]]))
function keyOfCall(to, data) {
  const [fn, types] = SEL[data.slice(0, 10)] ?? []
  if (!fn) return null
  const b = data.slice(10), at = (i) => b.slice(64 * i, 64 * i + 64)
  const args = types.map((t, i) => {
    if (t === 'address') return '0x' + at(i).slice(24)
    if (t === 'uint256') return BigInt('0x' + at(i)).toString()
    if (t === 'bytes32') return '0x' + at(i)
    const off = Number(BigInt('0x' + at(i))) * 2, n = Number(BigInt('0x' + b.slice(off, off + 64))) * 2, d = b.slice(off + 64, off + 64 + n)
    return t === 'bytes' ? '0x' + d : new TextDecoder().decode(bytes(d))
  })
  return { key: `${to.toLowerCase()}.${fn}(${args.join(',')})`, fn, args }
}
const rpcError = (code, message) => Object.assign(new Error(message), { code })
const SAFE_CODE = '0x6080604052'   // any non-empty code: the holder is a contract wallet in "contract" mode / 非空代码即可
const DELEGATE = '0x' + 'de'.repeat(20)   // a made-up EIP-7702 delegate address in "eip7702" mode / eip7702 模式里虚构的委托地址
const DELEGATED = '0xef0100' + DELEGATE.slice(2)
const CONTRACT_MODES = new Set(['contract', 'eip7702'])
let signed = false

async function request({ method, params = [] }) {
  log.push(method)
  const s = await snap(), K = await keys()
  const holder = K.holder.address
  const fromKey = (key) => {
    const a = s.answers[key]
    if (a === undefined) throw rpcError(-32000, 'missing trie node')
    if (a && typeof a === 'object' && 'revert' in a) throw rpcError(3, 'execution reverted')
    return a
  }
  const account = MODE === 'not-holder' ? addressOfKey(K['former-holder'].key) : holder
  switch (method) {
    case 'eth_requestAccounts': case 'eth_accounts': return [account]
    case 'eth_chainId': return '0x38'
    case 'eth_getBalance': return '0x0'
    case 'eth_blockNumber': return '0x' + (MODE === 'older-block' && signed ? s.pinnedBlock - 5000 : s.pinnedBlock).toString(16)
    // A fake node: its block is "now" by this computer's clock (an hour old in stale-node mode). / 假节点：块时间取本机现在。
    case 'eth_getBlockByNumber': return { number: params[0], hash: s.answers.block.hash, timestamp: '0x' + (Math.floor(Date.now() / 1000) - (MODE === 'stale-node' ? 3600 : 0)).toString(16) }
    case 'eth_getStorageAt': return fromKey('implSlot:' + String(params[0]).toLowerCase())
    case 'eth_getCode':
      if (CONTRACT_MODES.has(MODE) && String(params[0]).toLowerCase() === holder) return MODE === 'eip7702' ? DELEGATED : SAFE_CODE
      return s.answers['code:' + String(params[0]).toLowerCase()] ?? '0x'
    case 'eth_call': {
      const c = keyOfCall(params[0].to, params[0].data)
      if (!c) throw rpcError(-32601, 'unknown call')
      // contract mode: the holder's isValidSignature holds when the safe owner's test key signed the digest
      // contract 模式：当 safe-owner 测试密钥签了这个摘要时，持有人的 isValidSignature 成立
      if (c.fn === 'isValidSignature') {
        if (!CONTRACT_MODES.has(MODE) || params[0].to.toLowerCase() !== holder) throw rpcError(3, 'execution reverted')
        const by = recoverAddress(bytes(c.args[0]), c.args[1])
        return '0x' + (by && by.toLowerCase() === K['safe-owner'].address ? '1626ba7e' + '00'.repeat(28) : 'ffffffff' + '00'.repeat(28))
      }
      if (/\.cpuAt\(\d+\)$/.test(c.key) && s.answers[c.key] === undefined) throw rpcError(3, 'execution reverted')
      return fromKey(c.key)
    }
    case 'eth_signTypedData_v4': {
      const [from, json] = params
      const t = JSON.parse(json)
      typedSeen.push({ from, json })
      let digest = digestOf(t)
      if (MODE === 'tamper') digest = digestOf({ ...t, message: { ...t.message, issued: t.message.issued + 1 } })
      const key = MODE === 'wrong-key' ? K['former-holder'].key : CONTRACT_MODES.has(MODE) ? K['safe-owner'].key : K.holder.key
      signed = true
      return sign(digest, key)
    }
    default: throw rpcError(4200, `the fake wallet refuses ${method}`)
  }
}
window.ethereum = { request, on() {}, isFakeTestWallet: true }

// ---------------------------------------------------------------- driving the page (auto=1) ----
const until = async (f, ms = 15_000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) return null; await new Promise((r) => setTimeout(r, 50)) } }
async function drive() {
  const $ = (id) => document.getElementById(id)
  const checks = []
  const ok = (cond, what) => { checks.push({ ok: !!cond, what }); return !!cond }
  await until(() => !$('btn-connect').disabled)
  $('btn-connect').click()
  await until(() => !$('btn-listing-read').disabled)
  ok(!$('btn-listing-read').disabled, 'the check button is on once connected on BNB Chain')
  $('l-name').value = '7.2.tape'; $('l-agent').value = '1001'
  $('btn-listing-read').click()
  await until(() => $('listing-out').querySelector('.bad, .ok') !== null)
  await until(() => !$('btn-listing-sign').disabled || $('listing-out').querySelector('.bad'), 5000)
  const shown = Object.fromEntries([...$('listing-out').querySelectorAll('dl')].flatMap((dl) => [...dl.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent])))
  if (MODE === 'not-holder' || MODE === 'stale-node') {
    ok($('listing-out').querySelector('.bad'), MODE === 'not-holder' ? 'another account is told it is not the holder' : 'an hour-old block is refused (stale-block)')
    if (MODE === 'stale-node') ok(/old block/.test($('listing-out').textContent), 'the page says the node is behind')
    ok($('btn-listing-sign').disabled, 'and cannot sign')
  } else {
    ok(!$('btn-listing-sign').disabled, 'the sign button is on after the check')
    $('btn-listing-sign').click()
    await until(() => $('listing-sign-out').querySelector('.ok, .bad') && !$('btn-listing-read').disabled, 15_000)
    ok(typedSeen.length === 1, 'the wallet was asked for exactly one signature')
    const t = typedSeen[0] && JSON.parse(typedSeen[0].json)
    ok(t?.primaryType === 'PassportListing' && t.domain.chainId === 56, 'a PassportListing on chain 56')
    ok(t && Object.keys(t.message).sort().join() === 'agentId,container,issued,registry', 'exactly the four values')
    for (const k of ['agentId', 'registry', 'container']) ok(t && shown[k] === String(t.message[k]), `${k} shown = ${k} signed`)
    ok(t && String(shown.issued).startsWith(`${t.message.issued} `), 'issued shown = issued signed')
    ok(t && shown['EIP-712 摘要EIP-712 digest'] === digestOf(t), 'the digest shown is the one the wallet computed')
    const good = $('listing-sign-out').querySelector('p.ok'), file = $('listing-sign-out').querySelector('pre')
    if (MODE === 'eoa' || CONTRACT_MODES.has(MODE)) {
      ok(good && file, 'the signature holds and the registration file is shown')
      const doc = file && JSON.parse(file.textContent)
      ok(doc?.tap?.listing?.issued === t?.message.issued, 'the file carries the issued signed')
      ok(doc?.tap?.container === t?.message.container, 'and the container value that was signed')
      ok(good && good.textContent.includes(MODE === 'eoa' ? 'ECDSA' : 'EIP-1271'), `branch ${MODE === 'eoa' ? 'ECDSA' : 'EIP-1271'}`)
      if (MODE === 'eip7702') ok(good && good.textContent.includes('EIP-7702') && good.textContent.includes(DELEGATE), 'the EIP-7702 delegate is named')
    } else {
      ok(!good && !file && $('listing-sign-out').querySelector('.bad'), `${MODE}: refused, no registration file`)
      if (MODE === 'older-block') ok(/older than block/.test($('listing-sign-out').textContent), 'the page says the node answered an older block')
    }
  }
  ok(!log.includes('eth_sendTransaction'), 'no transaction was asked for')
  const allowed = new Set(['eth_requestAccounts', 'eth_accounts', 'eth_chainId', 'eth_getBalance', 'eth_blockNumber', 'eth_getBlockByNumber', 'eth_getStorageAt', 'eth_getCode', 'eth_call', 'eth_signTypedData_v4'])
  ok(log.every((m) => allowed.has(m)), `only reads and one typed-data signature (${[...new Set(log)].join(', ')})`)
  let stored = []
  try { stored = Object.keys(localStorage).filter((k) => k !== 'tapeapi.lang') } catch { /* none */ }
  ok(!stored.some((k) => /listing|passport/i.test(k)) && !JSON.stringify(Object.fromEntries(stored.map((k) => [k, localStorage.getItem(k)]))).includes(typedSeen[0]?.json?.slice(0, 40) ?? '\u0000'), 'nothing of the listing in browser storage')
  const failed = checks.filter((c) => !c.ok)
  window.__listingSmoke = { mode: MODE, checks, failed, log, typedSeen }
  document.title = failed.length ? `FAIL ${failed.length}/${checks.length} ${MODE}` : `PASS ${checks.length} ${MODE}`
}
if (AUTO) addEventListener('load', () => { drive().catch((e) => { window.__listingSmoke = { error: String(e?.stack || e) }; document.title = `FAIL error ${MODE}` }) })
