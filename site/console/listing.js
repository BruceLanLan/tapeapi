// The holder console's passport listing (experimental): the PassportListing of the Agent Passport draft (TapeOutProtocol/TAPs
// pull request #83 at head cbf4e03, submitted (in review), not merged), as @tapeapi/passport 0.2.0 defines it, without
// loading the package (the page runs under script-src 'self' and loads no library). sdk/test/console-listing.test.mjs checks
// every value here against the package and the draft's vectors, so the page cannot ask for a signature the package would
// not ask for, nor accept one the package would refuse.
// What this module does: read, through the wallet's one node and at one recent block, the container a holder signs for
// and the checks `tapeapi init --passport` makes before asking (on the agentId the holder enters; the registry is the
// draft's fixed address and issued the local clock); build the EIP-712 typed data of a
// PassportListing on BNB Smart Chain (chain 56) and nothing else; check a returned signature in the draft's order (ECDSA
// with the TAP-11 range checks, then EIP-1271 on a holder with code); build the registration file byte for byte as
// buildRegistrationFile; describe the putFile the holder sends. It never signs, sends, stores or holds a key.
// 持有人操作台的护照 listing（实验性）：Agent Passport 草案（TAPs PR #83，头 cbf4e03，已提交（评审中），未合并）的 PassportListing，
// 按 @tapeapi/passport 0.2.0 的定义，不加载这个包（页面在 script-src 'self' 下运行，不加载任何库）。console-listing.test.mjs 逐值
// 对照包与草案向量，所以页面不会请求包不会请求的签名，也不会接受包会拒绝的签名。本模块：经钱包所连的一个节点、在同一个较新的块上
// 读出持有人要签的 container，以及 init --passport 签名前做的检查（针对持有人填写的 agentId；registry 是草案固定地址，issued 取本机时钟）；只构造 BNB 链（链 56）上的 PassportListing；按草案的
// 顺序核对签名（先 ECDSA 与 TAP-11 范围检查，再对有代码的持有人走 EIP-1271）；逐字节按 buildRegistrationFile 生成登记文件；说明持有人
// 自己要发的 putFile。它从不签名、不发送、不保存、不持有任何密钥。
import { keccak256, recoverAddress, canonicalJSON } from './lib.js?v=2c7e17688b'

// ---------------------------------------------------------------- constants (passport-core.js PASSPORT_CONFIG, §2) ----
/** The only chain a listing is built or checked for. / listing 只为这条链构造与核对。 */
export const LISTING_CHAIN_ID = 56
export const LISTING_CHAIN_HEX = '0x38'
export const IDENTITY_REGISTRY = '0x8004a169fb4a3325136eb29fa0ceb6d2e539a432'
export const IDENTITY_IMPLEMENTATIONS = Object.freeze(['0x7274e874ca62410a93bd8bf61c69d8045e399c02'])
export const FACTORY = '0x68224f668083c29e9800be2a646d42d18cedf7e2'
export const OPENER = '0x021745de2f42a7839d96f2d3634d0294487d81f1'
export const SITE_REGISTRY = '0xd006ffdd5ae313b17729621a00999cd3c71ce5e6'
export const SITE_REGISTRY_IMPLEMENTATIONS = Object.freeze(['0x1d279d138a4d803378a7d4557c056f1bed53c261'])
/** TAP-11 §4.1's verifyingContract, the DeWEB hub (never called). / TAP-11 的 verifyingContract（从不调用）。 */
export const LISTING_HUB = '0xe61a9c7213a6aa616c246a2b569e555b417b25ee'
/** EIP-1967 implementation slot. / EIP-1967 实现槽。 */
export const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc'
export const PASSPORT_KEY = 'tap.passport'
export const REGISTRATION_KEY = '.well-known/agent-registration.json'
export const MANIFEST_KEY = '.well-known/tapeapi.json'
export const REGISTRATION_TYPE = 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1'
export const LISTING_TYPE = 'PassportListing(uint256 agentId,address registry,address container,uint64 issued)'
export const EIP712_DOMAIN_TYPE = 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
export const ERC1271_MAGIC = '0x1626ba7e' + '00'.repeat(28)
/** The draft this follows (passport-core.js DRAFT). / 所依据的草案。 */
export const LISTING_DRAFT = Object.freeze({ pr: 83, head: 'cbf4e03d2990d44bf3c8c6b0f4bc3da6e0a17a3d', passport: '0.2.0' })
/** How far the block read may be from this computer's clock, either way (REVIEW-console-listing S2): 3 minutes. A BNB
 *  Chain block is a second or less; a node further behind is stale (stale-block), a clock further behind is wrong.
 *  读到的块与本机时钟最多相差 3 分钟（两个方向）。落后更多的节点是陈旧的（stale-block），落后更多的时钟是错的。 */
export const MAX_BLOCK_AGE_S = 180
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n
const MAX_TOKEN_ID = 10n ** 18n
const MAX_PROCESSOR = 10n ** 9n
const MAX_UINT256 = (1n << 256n) - 1n
const MAX_SIG_BYTES = 4096

const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const bytesOf = (h) => Uint8Array.from(String(h).replace(/^0x/, '').match(/../g) || [], (x) => parseInt(x, 16))
const utf8 = (t) => new TextEncoder().encode(t)
const kecHex = (...parts) => hex(keccak256(bytesOf(parts.map((p) => String(p).replace(/^0x/, '')).join(''))))
const isAddr = (a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a)
const lower = (a) => { if (!isAddr(a)) throw refusal('BAD_ADDRESS', String(a).slice(0, 60)); return a.toLowerCase() }
const word = (n) => BigInt(n).toString(16).padStart(64, '0')
const addrWord = (a) => lower(a).slice(2).padStart(64, '0')
const pad32 = (h) => h + '0'.repeat((64 - (h.length % 64)) % 64)
const sel = (sig) => '0x' + hex(keccak256(utf8(sig)).subarray(0, 4))

/** The calls this module makes, by selector (sdk/test/console-listing.test.mjs checks them against the SDK's ABI). */
export const LSEL = Object.freeze({
  cpuAt: sel('cpuAt(uint256)'), isCPU: sel('isCPU(address)'), ownerOf: sel('ownerOf(uint256)'),
  accountOf: sel('accountOf(address,uint256)'), isOpened: sel('isOpened(address,uint256)'),
  getMetadata: sel('getMetadata(uint256,string)'), fileInfo: sel('fileInfo(address,string)'),
  isValidSignature: sel('isValidSignature(bytes32,bytes)'), putFile: sel('putFile(address,string,string,bytes32,bytes)'),
})

/** A refusal: the page shows its code and stops. Nothing is signed after one. / 拒绝：页面显示代码并停下，之后不签任何东西。 */
export class ListingRefusal extends Error { constructor(code, detail = '') { super(`${code}${detail ? `: ${detail}` : ''}`); this.code = code; this.detail = detail } }
/** Text that came from a node or a wallet, made safe to show (REVIEW-console-listing N1): printable ASCII only (no
 *  direction marks, no look-alike characters, no sentences in another script), at most 120 characters (or `max`).
 *  来自节点或钱包的文字，显示前只留可见 ASCII（去掉方向控制符、形近字符与别的文字），最多 120 个字符（或 `max`）。 */
export const cleanDetail = (t, max = 120) => String(t ?? '').replace(/[^\x20-\x7e]+/g, '?').slice(0, max)
const nodeText = (e) => cleanDetail(e?.message ?? e)
// Every refusal's detail is printable ASCII, at most 200 characters, whatever went into it. / 每个拒绝的 detail 都只含可见 ASCII，最多 200 字符。
export const DETAIL_MAX = 200
const refusal = (code, detail) => new ListingRefusal(code, detail === undefined ? '' : cleanDetail(detail, DETAIL_MAX))
/** A refusal's detail as the page shows it: cleaned again, kept to the refusal's own limit (200), so a holder-mismatch
 *  shows both addresses in full (at 120 the holder lost its last 10 characters).
 *  页面显示的拒绝 detail：再清一次，上限与拒绝本身相同（200），holder-mismatch 的两个地址都完整显示。 */
export const refusalDetail = (e) => (e?.detail ? cleanDetail(e.detail, DETAIL_MAX) : '')

// ---------------------------------------------------------------- inputs ----
/** A BNB Smart Chain TapeOut name, canonical (`7.2.tape` or `7.2`): { tokenId, number, name }. Any other spelling, an
 *  area code included, is refused (the draft defines passports on chain 56 only). / BNB 链上的规范名字；别的写法（含区号）一律拒绝。 */
export function parseListingName(input) {
  const t = String(input ?? '').trim()
  const m = /^([1-9][0-9]{0,18})\.(0|[1-9][0-9]{0,9})(\.tape)?$/.exec(t)
  if (!m) {
    if (/^\d+\.\d+\.\d+(\.tape)?$/.test(t)) throw refusal('NOT_BNB', t.slice(0, 80))
    throw refusal('BAD_NAME', t.slice(0, 80))
  }
  if (BigInt(m[1]) > MAX_TOKEN_ID || BigInt(m[2]) > MAX_PROCESSOR) throw refusal('BAD_NAME', t.slice(0, 80))
  return { tokenId: m[1], number: m[2], name: `${m[1]}.${m[2]}.tape` }
}
/** An ERC-8004 agentId: a decimal uint256 without leading zeros, as a decimal string. / agentId：不带前导零的十进制 uint256。 */
export function parseAgentId(input) {
  const t = String(input ?? '').trim()
  if (!/^(0|[1-9][0-9]{0,77})$/.test(t) || BigInt(t) > MAX_UINT256) throw refusal('BAD_AGENT_ID', t.slice(0, 80))
  return t
}

// ---------------------------------------------------------------- reads through the wallet, at one block ----
// `rpc(method, params)` is the wallet's EIP-1193 request. Every read names the same block (the number read first), so the
// values shown come from one state of the chain. A reverted call is a fact (a missing token, no processor); any other
// failure is "could not read" and stops everything. / rpc 是钱包的 EIP-1193 请求。每次读取都指定同一个块（先读到的块号），
// 所以显示的值来自同一个链状态。回滚是事实（没有这个代币、没有这个处理器）；其它失败是“读不到”，一律停下。
// A revert is EIP-1474 code 3, or a message that begins "execution reverted" (wallets that wrap it in -32603); a message
// that merely mentions "reverted" somewhere is another failure (REVIEW-console-listing N3).
// 回滚 = 代码 3，或消息以 "execution reverted" 开头；只是提到 reverted 的消息算别的失败。
const isRevertError = (e) => Number(e?.code) === 3 || /^execution reverted/i.test(String(e?.message ?? '')) || /^execution reverted/i.test(String(e?.data?.message ?? ''))
const REVERT = Symbol('revert')
async function ethCall(rpc, pin, to, data) {
  try {
    const r = await rpc('eth_call', [{ to, data }, pin])
    if (typeof r !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(r)) throw refusal('UNREADABLE', `eth_call ${data.slice(0, 10)} on ${to}: not hex`)
    return r.toLowerCase()
  } catch (e) {
    if (e instanceof ListingRefusal) throw e
    if (isRevertError(e)) return REVERT
    throw refusal('UNREADABLE', `eth_call ${data.slice(0, 10)} on ${to}: ${nodeText(e)}`)
  }
}
const words = (r, n, what) => { const h = r.slice(2); if (h.length < n * 64) throw refusal('UNREADABLE', `${what}: short answer`); return h }
const wordAt = (h, i) => h.slice(i * 64, (i + 1) * 64)
const decAddr = (r, what) => { const h = words(r, 1, what); const w = wordAt(h, 0); if (!/^0{24}/.test(w)) throw refusal('UNREADABLE', `${what}: not an address`); return '0x' + w.slice(24) }
// A holder, container or processor of zero is no answer a working chain gives (ownerOf reverts, an opened circuit has a
// container): a node failure, never a fact (REVIEW-console-listing N4). / 零地址的持有人、容器或处理器是节点故障，不是事实。
const decNonZeroAddr = (r, what) => { const a = decAddr(r, what); if (/^0x0{40}$/.test(a)) throw refusal('UNREADABLE', `${what}: the zero address`); return a }
const decBool = (r, what) => { const v = BigInt('0x' + wordAt(words(r, 1, what), 0)); if (v > 1n) throw refusal('UNREADABLE', `${what}: not a bool`); return v === 1n }
function decBytes(r, what) {
  const h = words(r, 2, what)
  const off = BigInt('0x' + wordAt(h, 0))
  if (off % 32n !== 0n || off / 32n + 1n > BigInt(h.length / 64)) throw refusal('UNREADABLE', `${what}: bad offset`)
  const at = Number(off / 32n), len = BigInt('0x' + wordAt(h, at))
  const body = h.slice((at + 1) * 64, (at + 1) * 64 + Number(len) * 2)
  if (len > 100_000n || BigInt(body.length) !== len * 2n) throw refusal('UNREADABLE', `${what}: short dynamic value`)
  return body
}
const dynArg = (s) => word(utf8(s).length) + pad32(hex(utf8(s)))

/** §4 item 1 (passport-core.js decodeKey): the 96-byte tap.passport value -> { chainId, processor, tokenId }, or a refusal
 *  with the draft's reason name. / tap.passport 的 96 字节值；不合格按草案原因名拒绝。 */
export function decodePassportKey(valueHex) {
  const h = String(valueHex).replace(/^0x/, '').toLowerCase()
  if (h.length === 0) throw refusal('no-passport-key')
  if (h.length !== 192) throw refusal('bad-passport-key', `length ${h.length / 2}, not 96`)
  const chainId = BigInt('0x' + h.slice(0, 64)), hi = h.slice(64, 88), processor = '0x' + h.slice(88, 128), tokenId = BigInt('0x' + h.slice(128, 192))
  if (/[^0]/.test(hi)) throw refusal('bad-passport-key', 'address word has non-zero high bytes')
  if (chainId === 0n || chainId > BigInt(Number.MAX_SAFE_INTEGER)) throw refusal('bad-passport-key', 'chainId out of range')
  if (processor === '0x' + '00'.repeat(20)) throw refusal('bad-passport-key', 'zero processor')
  if (tokenId < 1n || tokenId > MAX_TOKEN_ID) throw refusal('bad-passport-key', 'tokenId out of range')
  return { chainId: Number(chainId), processor, tokenId: String(tokenId) }
}

/**
 * The reads `tapeapi init --passport` makes before it asks for a listing (passport-registration.js
 * preparePassportRegistration, in its order), through the wallet at one block: chain 56; the identity registry's and the
 * site store's implementations are the ones the draft lists; cpuAt(number) is a TapeOut processor; the circuit's holder;
 * the container (opener.accountOf) is opened; the identity exists and its owner is the circuit's holder; its tap.passport
 * key names this circuit on chain 56; the manifest's SHA-256 in the site store (for tap.manifest). The block is checked
 * first: at least `minBlock`, and within MAX_BLOCK_AGE_S of `nowS` by its timestamp. Returns the facts, or throws a
 * ListingRefusal whose code is the draft's reason name where one applies. One node (the wallet's) answers all of it.
 * init --passport 请求 listing 之前做的读取（同样的顺序），经钱包在同一个块上进行。返回读到的事实，或抛出 ListingRefusal（能对应时用草案的原因名）。
 */
export async function readListingFacts(rpc, { name, agentId, nowS = Date.now() / 1000, minBlock = 0 }) {
  const nm = parseListingName(name), id = parseAgentId(agentId)
  // Every read is wrapped: what a node says reaches the page only as a cleaned detail (REVIEW-console-listing N1).
  // 每次读取都包起来：节点说的话只以清理过的 detail 进入页面。
  const ask = async (method, params) => { try { return await rpc(method, params) } catch (e) { throw refusal('UNREADABLE', `${method}: ${nodeText(e)}`) } }
  const cid = await ask('eth_chainId', [])
  if (String(cid).toLowerCase() !== LISTING_CHAIN_HEX) throw refusal('wrong-chain', cleanDetail(cid).slice(0, 20))
  const head = await ask('eth_blockNumber', [])
  if (typeof head !== 'string' || !/^0x[0-9a-fA-F]{1,16}$/.test(head)) throw refusal('UNREADABLE', 'eth_blockNumber')
  const pin = '0x' + BigInt(head).toString(16), pinned = Number(BigInt(pin))
  // Never an older block than one read before (the read after signing; REVIEW-console-listing S2): a lagging node behind a
  // load balancer would show an older state. / 不能比之前读过的块更旧（签名后的重读）：负载均衡后面落后的节点会给出旧状态。
  if (!Number.isSafeInteger(pinned) || pinned < minBlock) throw refusal('UNREADABLE', `the node answered block ${pinned}, older than block ${minBlock} read before`)
  // The block must be recent by its own timestamp, and this computer's clock (which writes issued) not behind it.
  // 块按它自己的时间戳必须是新的；本机时钟（issued 取自它）也不能落后于它。
  let b
  try { b = await rpc('eth_getBlockByNumber', [pin, false]) } catch (e) { throw refusal('UNREADABLE', `eth_getBlockByNumber ${pin}: ${nodeText(e)}`) }
  if (!b || typeof b !== 'object' || typeof b.timestamp !== 'string' || !/^0x[0-9a-fA-F]{1,16}$/.test(b.timestamp) || (b.number !== undefined && String(b.number).toLowerCase() !== pin)) throw refusal('UNREADABLE', `eth_getBlockByNumber ${pin}: not that block`)
  const blockTime = Number(BigInt(b.timestamp))
  if (!Number.isFinite(nowS)) throw refusal('CLOCK_SKEW', 'no clock')
  const lag = Math.floor(nowS) - blockTime
  if (lag > MAX_BLOCK_AGE_S) throw refusal('stale-block', `block ${pinned} is ${lag} s old`)
  if (lag < -MAX_BLOCK_AGE_S) throw refusal('CLOCK_SKEW', `block ${pinned} is ${-lag} s ahead of this computer's clock`)
  const slot = async (proxy) => {
    let w
    try { w = await rpc('eth_getStorageAt', [proxy, IMPL_SLOT, pin]) } catch (e) { throw refusal('UNREADABLE', `eth_getStorageAt ${proxy}: ${nodeText(e)}`) }
    // a full 32-byte word whose high 12 bytes are zero (REVIEW-console-listing N2) / 完整的 32 字节字，高 12 字节为零
    if (typeof w !== 'string' || !/^0x0{24}[0-9a-fA-F]{40}$/.test(w)) throw refusal('UNREADABLE', `eth_getStorageAt ${proxy}: not a storage word holding an address`)
    return '0x' + w.slice(-40).toLowerCase()
  }
  if (!IDENTITY_IMPLEMENTATIONS.includes(await slot(IDENTITY_REGISTRY))) throw refusal('registry-changed')
  if (!SITE_REGISTRY_IMPLEMENTATIONS.includes(await slot(SITE_REGISTRY))) throw refusal('store-changed')
  const call = (to, data) => ethCall(rpc, pin, to, data)
  let r = await call(FACTORY, LSEL.cpuAt + word(nm.number))
  if (r === REVERT) throw refusal('not-tapeout', `no processor number ${nm.number}`)
  const processor = decNonZeroAddr(r, 'cpuAt')
  r = await call(FACTORY, LSEL.isCPU + addrWord(processor))
  if (r === REVERT || !decBool(r, 'isCPU')) throw refusal('not-tapeout')
  r = await call(processor, LSEL.ownerOf + word(nm.tokenId))
  if (r === REVERT) throw refusal('no-such-token')
  const holder = decNonZeroAddr(r, 'ownerOf')
  r = await call(OPENER, LSEL.accountOf + addrWord(processor) + word(nm.tokenId))
  if (r === REVERT) throw refusal('UNREADABLE', 'accountOf reverted')
  const container = decNonZeroAddr(r, 'accountOf')
  r = await call(OPENER, LSEL.isOpened + addrWord(processor) + word(nm.tokenId))
  if (r === REVERT) throw refusal('UNREADABLE', 'isOpened reverted')
  if (!decBool(r, 'isOpened')) throw refusal('not-opened')
  r = await call(IDENTITY_REGISTRY, LSEL.ownerOf + word(id))
  if (r === REVERT) throw refusal('no-such-agent', id)
  const owner = decAddr(r, 'identity ownerOf')
  if (owner !== holder) throw refusal('holder-mismatch', `the identity's owner is ${owner}, the circuit's holder is ${holder} (agent ${id})`)
  r = await call(IDENTITY_REGISTRY, LSEL.getMetadata + word(id) + word(64) + dynArg(PASSPORT_KEY))
  const key = decodePassportKey(r === REVERT ? '' : decBytes(r, 'getMetadata'))
  if (key.chainId !== LISTING_CHAIN_ID) throw refusal('chain-mismatch', `tap.passport names chain ${key.chainId}`)
  if (key.processor !== processor || key.tokenId !== nm.tokenId) throw refusal('key-circuit-mismatch', `tap.passport names #${key.tokenId} of ${key.processor}`)
  r = await call(SITE_REGISTRY, LSEL.fileInfo + addrWord(container) + word(64) + dynArg(MANIFEST_KEY))
  if (r === REVERT) throw refusal('UNREADABLE', 'fileInfo reverted')
  const fi = words(r, 5, 'fileInfo'), sha = wordAt(fi, 2), chunks = BigInt('0x' + wordAt(fi, 4))
  const manifestSha256 = chunks === 0n || /^0+$/.test(sha) ? null : '0x' + sha
  return Object.freeze({ pinnedBlock: pinned, pin, blockTime, name: nm.name, processor, tokenId: nm.tokenId, holder, container, agentId: id, owner, manifestSha256 })
}

// ---------------------------------------------------------------- the PassportListing (§5.5) ----
const deepFreeze = (o) => { if (o && typeof o === 'object') { for (const v of Object.values(o)) deepFreeze(v); Object.freeze(o) } return o }
const only56 = (chainId) => { if (chainId !== LISTING_CHAIN_ID) throw refusal('wrong-chain', `a listing is signed on chain 56 only, not ${chainId}`) }
const listingValues = ({ agentId, registry = IDENTITY_REGISTRY, container, issued }) => {
  const id = parseAgentId(String(agentId))
  if (!Number.isSafeInteger(issued) || issued < 0) throw refusal('BAD_ISSUED', String(issued))
  return { agentId: id, registry: lower(registry), container: lower(container), issued }
}
/** TAP-11 §4.1 domain separator on chain 56, as 0x hex. / 链 56 上的 TAP-11 域分隔符。 */
export function listingDomainSeparator(chainId = LISTING_CHAIN_ID) {
  only56(chainId)
  return '0x' + kecHex(kecHex(hex(utf8(EIP712_DOMAIN_TYPE))), kecHex(hex(utf8('TapeAPI'))), kecHex(hex(utf8('1'))), word(chainId), addrWord(LISTING_HUB))
}
export const LISTING_TYPEHASH = '0x' + kecHex(hex(utf8(LISTING_TYPE)))
export function listingStructHash(v) {
  const l = listingValues(v)
  return '0x' + kecHex(LISTING_TYPEHASH, word(l.agentId), addrWord(l.registry), addrWord(l.container), word(l.issued))
}
/** §5.5: keccak256(0x19 0x01 ‖ domain separator ‖ structHash), as 0x hex; chain 56 only. / listing 摘要，只限链 56。 */
export function listingDigest(v) {
  only56(v.chainId ?? LISTING_CHAIN_ID)
  return '0x' + kecHex('1901', listingDomainSeparator(), listingStructHash(v))
}
/**
 * The listing the page shows and the wallet signs, as ONE deep-frozen object: `typed` (exactly passport-core.js
 * listingTypedData), `json` (the one string sent to eth_signTypedData_v4, made from `typed` once) and `digest`. The page
 * renders the values from JSON.parse(json), i.e. from the bytes it sends. / 页面显示与钱包签名的是同一个深度冻结的对象：
 * typed、json（发给钱包的唯一字符串，只由 typed 生成一次）与 digest。页面从 JSON.parse(json) 渲染，也就是从发出的字节渲染。
 */
export function prepareListing({ agentId, container, issued, chainId = LISTING_CHAIN_ID }) {
  only56(chainId)
  const l = listingValues({ agentId, container, issued })
  const typed = {
    domain: { name: 'TapeAPI', version: '1', chainId: LISTING_CHAIN_ID, verifyingContract: LISTING_HUB },
    types: {
      EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' }],
      PassportListing: [{ name: 'agentId', type: 'uint256' }, { name: 'registry', type: 'address' }, { name: 'container', type: 'address' }, { name: 'issued', type: 'uint64' }],
    },
    primaryType: 'PassportListing',
    message: { agentId: l.agentId, registry: l.registry, container: l.container, issued: l.issued },
  }
  const json = JSON.stringify(typed)
  return deepFreeze({ typed, json, digest: listingDigest(l), values: { ...l } })
}

/**
 * The guard right before eth_signTypedData_v4: `json` must be a PassportListing on chain 56 under the TAP-11 domain with
 * exactly the four values expected, and nothing else (no extra type, field or member; above all never a Delegation, which
 * shares the domain). Returns the parsed message; throws NOT_A_LISTING. / 调用 eth_signTypedData_v4 之前的守卫：只能是链 56、
 * TAP-11 域上的 PassportListing，恰好是预期的四个值，别无其它（尤其不能是同域的 Delegation）。
 */
export function assertListingOnly(json, expect) {
  const no = (why) => { throw refusal('NOT_A_LISTING', why) }
  if (typeof json !== 'string') no('not a string')
  let t; try { t = JSON.parse(json) } catch { no('not JSON') }
  const want = prepareListing(expect)
  if (json !== want.json) no('not the exact bytes of the listing built from the values read')
  const keys = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().join(',') : null)
  if (keys(t) !== 'domain,message,primaryType,types') no('top-level members')
  if (t.primaryType !== 'PassportListing') no(`primaryType ${String(t.primaryType).slice(0, 40)}`)
  if (keys(t.types) !== 'EIP712Domain,PassportListing') no('types')
  if (JSON.stringify(t.types) !== JSON.stringify(want.typed.types)) no('type fields')
  if (JSON.stringify(t.domain) !== JSON.stringify(want.typed.domain) || t.domain.chainId !== LISTING_CHAIN_ID) no('domain')
  if (keys(t.message) !== 'agentId,container,issued,registry') no('message members')
  return t.message
}
/** How old a prepared listing may be when the wallet is asked (W-5: `issued` is the asking tool's clock; REVIEW-passport02
 *  S2): at most 15 minutes, and at most 5 minutes ahead (clock skew). / 请求签名时，准备好的 listing 最多 15 分钟旧，最多超前 5 分钟。 */
export const MAX_ISSUED_AGE_S = 900
export const MAX_ISSUED_SKEW_S = 300
export function issuedFresh(issued, nowS) {
  if (!Number.isSafeInteger(issued) || !Number.isFinite(nowS)) return false
  const age = Math.floor(nowS) - issued
  return age <= MAX_ISSUED_AGE_S && age >= -MAX_ISSUED_SKEW_S
}

// ---------------------------------------------------------------- the signature (§5.5 item 5, P-8) ----
/** The signature as the registration file carries it (§5.3): lowercase 0x hex, 1 to 4,096 bytes. / 文件里的签名形式。 */
export function listingSigHex(sig) {
  if (typeof sig !== 'string' || !/^0x(?:[0-9a-fA-F]{2})+$/.test(sig) || (sig.length - 2) / 2 > MAX_SIG_BYTES) throw refusal('BAD_SIGNATURE', 'not 0x hex of 1 to 4,096 bytes')
  return sig.toLowerCase()
}
/** TAP-11 §4.4 item 1: v 0, 1, 27 or 28; 1 <= r < n; 1 <= s <= n/2. / 范围检查。 */
export function ecdsaRangeOk(sigHex) {
  const h = sigHex.slice(2)
  if (h.length !== 130) return false
  const r = BigInt('0x' + h.slice(0, 64)), s = BigInt('0x' + h.slice(64, 128)), v = parseInt(h.slice(128), 16)
  return [0, 1, 27, 28].includes(v) && r >= 1n && r < N && s >= 1n && s <= N / 2n
}
/**
 * Is `sig` the holder's listing over `digest`? In the draft's order (passport-core.js checkListing): a 65-byte signature
 * that fails the range checks is refused without EIP-1271; one that recovers to the holder is accepted (ECDSA); otherwise
 * the holder must have code at the block `pin` and its isValidSignature(digest, sig) must return the magic word
 * (EIP-1271). `rpc` is the wallet's request. Returns { ok: true, branch: 'ecdsa' }, { ok: true, branch: 'eip1271',
 * delegate, codeBytes } (delegate: the EIP-7702 delegate, or null for a contract wallet) or { ok: false, why }; a failed
 * read throws.
 * sig 是否为持有人对 digest 的 listing：按草案顺序，65 字节但范围检查不过的直接拒绝、不走 EIP-1271；恢复出持有人即成立（ECDSA）；
 * 否则持有人在 pin 块上必须有代码，且 isValidSignature 返回魔数（EIP-1271）。读取失败会抛错。
 */
export async function verifyListingSignature(rpc, { digest, sig, holder, pin }) {
  const s = listingSigHex(sig), who = lower(holder)
  if (!/^0x[0-9a-f]{64}$/.test(digest)) throw refusal('BAD_DIGEST')
  const n = (s.length - 2) / 2
  if (n === 65) {
    if (!ecdsaRangeOk(s)) return { ok: false, why: 'range' }
    const by = recoverAddress(bytesOf(digest), s)
    if (by && by.toLowerCase() === who) return { ok: true, branch: 'ecdsa' }
  }
  let code
  try { code = await rpc('eth_getCode', [who, pin]) } catch (e) { throw refusal('UNREADABLE', `eth_getCode ${who}: ${nodeText(e)}`) }
  if (typeof code !== 'string' || !/^0x(?:[0-9a-fA-F]{2})*$/.test(code)) throw refusal('UNREADABLE', `eth_getCode ${who}: not hex`)
  if (code.length <= 2) return { ok: false, why: 'no-code' }
  const body = s.slice(2)
  const data = LSEL.isValidSignature + digest.slice(2) + word(64) + word(n) + pad32(body)
  const r = await ethCall(rpc, pin, who, data)
  if (r === REVERT) return { ok: false, why: 'eip1271-revert' }
  if (r.length < 66 || r.slice(0, 66) !== ERC1271_MAGIC) return { ok: false, why: 'eip1271-not-magic' }
  // Whose code decided (REVIEW-console-listing S5): an EIP-7702 account (0xef0100 ‖ delegate) or a contract wallet.
  // 由谁的代码决定：EIP-7702 账户（0xef0100 ‖ 委托合约）或合约钱包。
  const c = code.toLowerCase(), delegate = /^0xef0100[0-9a-f]{40}$/.test(c) ? '0x' + c.slice(8) : null
  return { ok: true, branch: 'eip1271', delegate, codeBytes: (c.length - 2) / 2 }
}

// ---------------------------------------------------------------- the registration file (§5) and its putFile ----
/**
 * The registration file, byte for byte what passport-registration.js buildRegistrationFile writes for these chain reads
 * (no displayName, description, image, extra services or gateway domain): RFC 8785 canonical JSON.
 * 登记文件：与 buildRegistrationFile 对这些链上读取写出的字节完全相同（不带 displayName 等可选项），RFC 8785 规范 JSON。
 */
export function registrationFileText({ agentId, processor, tokenId, container, name, issued, sig, manifestSha256 = null }) {
  const id = BigInt(parseAgentId(String(agentId)))
  const nm = parseListingName(name)
  if (nm.name !== name || nm.tokenId !== String(tokenId)) throw refusal('BAD_NAME', 'name and tokenId differ')
  if (!Number.isSafeInteger(issued) || issued < 0) throw refusal('BAD_ISSUED', String(issued))
  if (manifestSha256 !== null && !/^0x[0-9a-f]{64}$/.test(manifestSha256)) throw refusal('BAD_MANIFEST_SHA256')
  const tap = { v: 1, chainId: LISTING_CHAIN_ID, processor: lower(processor), tokenId: String(tokenId), container: lower(container), listing: { issued, sig: listingSigHex(sig) } }
  if (manifestSha256) tap.manifest = { path: '/' + MANIFEST_KEY, sha256: manifestSha256 }
  const doc = {
    type: REGISTRATION_TYPE,
    name,
    services: [{ name: 'tape', endpoint: `tape://${name}`, version: '1' }],
    registrations: [{ agentId: id <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(id) : String(id), agentRegistry: `eip155:${LISTING_CHAIN_ID}:${IDENTITY_REGISTRY}` }],
    tap,
  }
  return canonicalJSON(doc)
}
/**
 * The transaction the HOLDER sends (this page never does): SiteRegistry.putFile(container, ".well-known/agent-registration.json",
 * "application/json", sha256, bytes) on chain 56. Returns { to, data, key, contentType, size, value }.
 * 持有人自己发的交易（本页从不发送）：链 56 上的 SiteRegistry.putFile。
 */
export function registrationPutFile({ container, text, sha256Hex }) {
  const b = utf8(text)
  if (b.length > 24_000) throw refusal('TOO_LARGE', `${b.length} bytes; one putFile carries 24000`)
  if (!/^0x[0-9a-f]{64}$/.test(sha256Hex)) throw refusal('BAD_SHA256')
  const contentType = 'application/json'
  const k = dynArg(REGISTRATION_KEY), t = dynArg(contentType)
  const head = 5 * 32
  const data = LSEL.putFile + addrWord(container) + word(head) + word(head + k.length / 2) + sha256Hex.slice(2) + word(head + k.length / 2 + t.length / 2) + k + t + word(b.length) + pad32(hex(b))
  return Object.freeze({ to: SITE_REGISTRY, data: data.toLowerCase(), key: REGISTRATION_KEY, contentType, size: b.length, value: '0x0', chainId: LISTING_CHAIN_ID })
}
