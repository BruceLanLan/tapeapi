// @tapeapi/passport (@experimental): the registration file of §5, written and checked locally, and the read-only
// preparation `tapeapi init --passport` uses. Since cbf4e03 the file carries the holder's listing signature (tap.listing,
// §5.5): this module says what to sign (the EIP-712 PassportListing typed data, W-5) and checks the signature the
// holder's own wallet returns, at the pinned block (ECDSA, or EIP-1271 for a contract holder), before any file is built.
// Nothing here sends a transaction, holds a key, signs, or writes anywhere: the holder registers the identity, signs the
// listing and stores the file in the site with their own wallet, and pays for it.
// §5 登记文件的本地生成与自检，以及 tapeapi init --passport 用到的只读准备。自 cbf4e03 起文件带持有人的 listing 签名（§5.5）：本模块
// 说明要签什么（EIP-712 PassportListing，W-5），并在生成文件之前于钉块上核对持有人钱包返回的签名（ECDSA，合约持有人走 EIP-1271）。
// 这里不发交易、不持有密钥、不签名、不往任何地方写：登记身份、签 listing、把文件写进站点都由持有人用自己的钱包完成，费用自付。
import { TapeAPIError } from '@tapeapi/sdk'
import { utf8ToBytes } from '@tapeapi/sdk/abi'
import { recoverAddress } from '@tapeapi/sdk/sig'
import {
  PASSPORT_CONFIG, PASSPORT_KEY, REGISTRATION_KEY, REGISTRATION_TYPE, MANIFEST_KEY, MAX_REGISTRATION_BYTES, MAX_LISTING_SIG_BYTES, Broken, Unavailable,
  addr, hx, unhex, canonicalJson, parseRegistrationFile, listedAgentIds, gatewayLabel, decodeKey, normaliseInput, internal,
  checkListing, listingDigest, listingTypedData, ecdsaRangeOk,
} from './passport-core.js'
import { liveReads, logsClient } from './passport-live.js'
import { reasonZh } from './passport-text.js'

const badArg = (m) => new TapeAPIError('INVALID_ARGUMENT', m)
const T = (en, zh) => ({ en, zh })
const LABEL_DOMAIN = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/

/**
 * R-3's form of the identity's agentURI: https://<gateway host label>.<gateway domain>/.well-known/agent-registration.json.
 * Another form is allowed and only gives the warning agent-uri-not-canonical. / R-3 的 agentURI 形式；别的形式只给警告。
 */
export function canonicalAgentUri(tokenId, processorNumber, gatewayDomain) {
  if (typeof gatewayDomain !== 'string' || !LABEL_DOMAIN.test(gatewayDomain)) throw badArg('gatewayDomain: a domain name such as gateway.example')
  return `https://${gatewayLabel(tokenId, processorNumber)}.${gatewayDomain}/${REGISTRATION_KEY}`
}

/**
 * A listing signature as the holder's wallet returned it -> lowercase 0x hex (§5.3). Takes 0x hex (65 bytes for an
 * account, any length up to 4,096 bytes for a contract holder), or { r, s, v | yParity | recovery } (W-5, S-3: the
 * 65-byte r ‖ s ‖ v form is assembled here; v 0 or 1 becomes 27 or 28). Throws INVALID_ARGUMENT.
 * 钱包返回的 listing 签名 -> 小写 0x 十六进制。接受十六进制，或 { r, s, v | yParity | recovery }（在这里拼成 65 字节）。
 */
export function listingSignatureHex(sig) {
  if (typeof sig === 'string') {
    if (!/^0x(?:[0-9a-fA-F]{2})+$/.test(sig) || (sig.length - 2) / 2 > MAX_LISTING_SIG_BYTES) throw badArg('listing signature: 0x and an even number of hex digits, at most 4,096 bytes')
    return sig.toLowerCase()
  }
  if (sig && typeof sig === 'object') {
    const w = (x, n) => { if (typeof x !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(x)) throw badArg(`listing signature: ${n} as 0x hex of at most 32 bytes`); return x.slice(2).toLowerCase().padStart(64, '0') }
    const id = sig.v ?? sig.yParity ?? sig.recovery
    const v = typeof id === 'string' ? Number(BigInt(id)) : Number(id)
    if (![0, 1, 27, 28].includes(v)) throw badArg('listing signature: v (or yParity) 0, 1, 27 or 28')
    return '0x' + w(sig.r, 'r') + w(sig.s, 's') + (v < 27 ? v + 27 : v).toString(16)
  }
  throw badArg('listing signature: 0x hex, or { r, s, v }')
}

/**
 * W-5, offline and for an account holder only: is `sig` the ECDSA signature of `owner` over this listing? Returns
 * { ok: true, branch: 'ecdsa', digest } or { ok: false, why, digest }. A contract holder (EIP-1271) needs the chain:
 * preparePassportRegistration checks both at a pinned block. / 离线、只对账户持有人：sig 是否为 owner 对该 listing 的 ECDSA 签名。
 */
export function checkListingSignature({ agentId, container, issued, sig, owner, registry = PASSPORT_CONFIG.identityRegistry, chainId = PASSPORT_CONFIG.chainId }) {
  const hexSig = listingSignatureHex(sig); const b = unhex(hexSig)
  const digest = hx(listingDigest(chainId, BigInt(agentId), registry, container, issued))
  if (b.length !== 65) return { ok: false, why: 'not a 65-byte ECDSA signature: a contract holder is checked on the chain (EIP-1271)', digest }
  if (!ecdsaRangeOk(b)) return { ok: false, why: 'fails the TAP-11 §4.4 range checks (high s or bad v)', digest }
  let who = null; try { who = recoverAddress(digest, hexSig).toLowerCase() } catch { who = null }
  return who === addr(owner) ? { ok: true, branch: 'ecdsa', digest } : { ok: false, why: `recovers to ${who ?? 'nothing'}, not ${addr(owner)}`, digest }
}

/**
 * §5: the registration file for one identity and one circuit, as canonical JSON (RFC 8785), at most 65,536 bytes. Every
 * value of `tap` must come from chain reads (R-1), never from a file: pass what the chain answered. `listing` is the
 * holder's signature of §5.5 (`issued` from the asking tool's clock, `sig` from the holder's wallet): the file is not
 * valid without it (registration-file-invalid), and this function does not check whose signature it is.
 * p: { agentId, processor, tokenId, container, name (on-chain name, 4246.0.tape), listing: { issued, sig },
 * manifestSha256?, displayName?, description?, image?, extraServices?, gatewayDomain? }. `problems` lists what the file's
 * own check (checkRegistrationFile) says.
 * §5：一个身份与一枚电路的登记文件（规范 JSON，≤ 65,536 字节）。tap 的每个值都必须取自链上读取，绝不取自文件。listing 是持有人
 * 按 §5.5 的签名（issued 取自发起工具的时钟，sig 来自持有人钱包）；没有它文件无效，本函数不核对签名是谁的。
 */
export function buildRegistrationFile(p) {
  if (!p || typeof p !== 'object') throw badArg('buildRegistrationFile: { agentId, processor, tokenId, container, name, listing, ... }')
  const agentId = BigInt(p.agentId); const tokenId = BigInt(p.tokenId)
  if (agentId < 0n) throw badArg('agentId: a non-negative integer')
  let processor, container
  try { processor = addr(p.processor); container = addr(p.container) } catch { throw badArg('processor and container: addresses') }
  const nm = /^([1-9][0-9]*)\.(0|[1-9][0-9]*)\.tape$/.exec(String(p.name))
  if (!nm || BigInt(nm[1]) !== tokenId) throw badArg('name: the on-chain name of this circuit, <#ID>.<processor number>.tape (BNB Smart Chain form)')
  if (p.manifestSha256 !== undefined && p.manifestSha256 !== null && !/^0x[0-9a-f]{64}$/.test(p.manifestSha256)) throw badArg('manifestSha256: 0x and 64 lowercase hex digits')
  for (const k of ['displayName', 'description', 'image']) if (p[k] !== undefined && typeof p[k] !== 'string') throw badArg(`${k}: a string`)
  if (p.extraServices !== undefined && !Array.isArray(p.extraServices)) throw badArg('extraServices: an array of service objects')
  const l = p.listing
  if (!l || typeof l !== 'object' || !Number.isSafeInteger(l.issued) || l.issued < 0) throw badArg("listing: { issued (Unix seconds, the asking tool's clock), sig (the holder's PassportListing signature, §5.5) }; listingTypedData says what the holder signs")
  const tap = { v: 1, chainId: PASSPORT_CONFIG.chainId, processor, tokenId: String(tokenId), container, listing: { issued: l.issued, sig: listingSignatureHex(l.sig) } }
  if (p.manifestSha256) tap.manifest = { path: '/' + MANIFEST_KEY, sha256: p.manifestSha256 }
  const doc = {
    type: REGISTRATION_TYPE,
    name: p.displayName ?? p.name,
    ...(p.description !== undefined ? { description: p.description } : {}),
    ...(p.image !== undefined ? { image: p.image } : {}),
    services: [{ name: 'tape', endpoint: `tape://${p.name}`, version: '1' }, ...(p.extraServices ?? [])],
    registrations: [{ agentId: agentId <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(agentId) : String(agentId), agentRegistry: `eip155:${PASSPORT_CONFIG.chainId}:${PASSPORT_CONFIG.identityRegistry}` }],
    tap,
  }
  const text = canonicalJson(doc)
  const bytes = utf8ToBytes(text)
  const check = checkRegistrationFile(bytes, { agentId, processor, tokenId, container, name: p.name })
  const agentUri = p.gatewayDomain ? canonicalAgentUri(tokenId, Number(nm[2]), p.gatewayDomain) : null
  return { bytes, text, agentUri, key: REGISTRATION_KEY, problems: check.ok ? [] : [check] }
}

/**
 * §5 on a file's bytes, and, with `expect`, R-1 (the tap member equals the chain), §5.2 item 4 (the tape service) and
 * P-10 (exactly this one identity is listed). Returns { ok } or { ok: false, reason, detail }; reason is a §6.3 name.
 * 对文件字节做 §5 检查；给了 expect 还查 R-1、tape 服务条目与 P-10。
 */
export function checkRegistrationFile(bytes, expect = {}) {
  if (!(bytes instanceof Uint8Array)) throw badArg('checkRegistrationFile: the file as a Uint8Array')
  if (bytes.length > MAX_REGISTRATION_BYTES) return { ok: false, reason: 'registration-file-too-large', detail: `${bytes.length} bytes` }
  let doc
  try { doc = parseRegistrationFile(bytes) } catch (e) { if (e instanceof Broken) return { ok: false, reason: e.reason, detail: e.detail }; throw e }
  const tap = doc.tap
  if (expect.processor !== undefined && addr(tap.processor) !== addr(expect.processor)) return { ok: false, reason: 'file-chain-mismatch', detail: 'tap.processor' }
  if (expect.tokenId !== undefined && BigInt(tap.tokenId) !== BigInt(expect.tokenId)) return { ok: false, reason: 'file-chain-mismatch', detail: 'tap.tokenId' }
  if (expect.container !== undefined && addr(tap.container) !== addr(expect.container)) return { ok: false, reason: 'file-chain-mismatch', detail: 'tap.container' }
  if (tap.chainId !== PASSPORT_CONFIG.chainId) return { ok: false, reason: 'file-chain-mismatch', detail: 'tap.chainId' }
  if (expect.name !== undefined && !doc.services.some((s) => s && typeof s === 'object' && s.name === 'tape' && s.endpoint === `tape://${expect.name}`)) return { ok: false, reason: 'tape-service-missing', detail: `tape://${expect.name}` }
  if (expect.agentId !== undefined) {
    const ids = listedAgentIds(doc, PASSPORT_CONFIG.chainId, PASSPORT_CONFIG.identityRegistry)
    if (ids.length > 1) return { ok: false, reason: 'several-listed' }
    if (ids.length === 0 || ids[0] !== BigInt(expect.agentId)) return { ok: false, reason: 'not-listed' }
  }
  return { ok: true }
}

/**
 * `tapeapi init --passport`, read-only, at one pinned block: the circuit (P-4, P-5, its on-chain name), the identity's
 * owner is the circuit's holder (P-1), the identity's tap.passport key names this circuit (P-2, P-3, P-11), and the
 * manifest's SHA-256 from the site store (for tap.manifest). Then the listing (§5.5, W-5): without `listing`, it returns
 * status 'sign' with what the holder signs in their own wallet (`listing.typedData`, eth_signTypedData_v4, over agentId,
 * the registry and the container from those reads and `issued` = o.issued, or the clock now); with
 * `listing: { issued, sig }`, it checks that signature for the identity's owner at the pinned block (ECDSA, or EIP-1271
 * when the owner has code) and only then builds the file, from those reads only. It reads, never writes, sends or signs:
 * `steps` says what the holder does next. Returns { status: 'ready' | 'sign' | 'fail' | 'unavailable', checks, listing?,
 * file?, agentUri?, ... }.
 * tapeapi init --passport 的只读准备（一个钉块）：电路、身份所有者即电路持有人、tap.passport 键指向这枚电路、清单的 SHA-256；然后是
 * listing：没给 listing 时返回 status 'sign' 与持有人要在自己钱包里签的内容；给了 { issued, sig } 时在钉块上核对它是身份所有者的签名
 * （ECDSA，或所有者有代码时走 EIP-1271），成立之后才只用这些读取生成文件。它只读，不写、不发、不签；steps 说明持有人接下来做什么。
 */
export async function preparePassportRegistration(o = {}) {
  const cfg = o.config ?? PASSPORT_CONFIG
  const inp = normaliseInput(o.circuit ? { circuit: o.circuit } : { name: o.name })
  const agentId = normaliseInput({ agentId: o.agentId }).agentId
  if (o.gatewayDomain !== undefined && (typeof o.gatewayDomain !== 'string' || !LABEL_DOMAIN.test(o.gatewayDomain))) throw badArg('gatewayDomain: a domain name such as gateway.example')
  const rpc = o.rpc ?? o.api?.rpc
  if (!rpc || typeof rpc.tap10Block !== 'function') throw badArg('preparePassportRegistration: rpc (a createRpc() client) or api (a createTapeAPI() client)')
  const table = o.api && typeof o.api.chain?.processorNumber === 'function' ? async (p, pin) => { const n = await o.api.chain.processorNumber(p, { at: pin }); return n === null ? null : Number(n) } : null
  const rd = await liveReads(rpc, { config: cfg, logs: logsClient(o.logs), ...(table ? { processorNumber: table } : {}) })
  const { fixedReads, circuit, fileInfo, call, isRevert, decAddress, decDyn, decoded } = internal
  const checks = []
  const out = (status, extra = {}) => ({ status, checks, pinnedBlock: rd.pinnedBlock, agentId: String(agentId), ...extra })
  const pass = (id, en, zh) => checks.push({ id, ok: true, detail: T(en, zh) })
  const stop = (id, reason, en, zh) => { checks.push({ id, ok: false, reason, detail: T(en, zh) }); return out('fail', { reason }) }
  try {
    await fixedReads(rd, cfg)
    pass('chain', `chain 56 at block ${rd.pinnedBlock}, registry and site store implementations as the draft lists`, `链 56，块 ${rd.pinnedBlock}，注册表与站点存储的实现与草案所列一致`)
    let processor, tokenId, known = null
    if (inp.name) {
      const r = await call(rd, `${addr(cfg.factory)}.cpuAt(${inp.name.number})`)
      if (isRevert(r)) return stop('circuit', 'not-tapeout', `no processor number ${inp.name.number}`, `没有 ${inp.name.number} 号处理器`)
      processor = decoded('cpuAt', () => decAddress(r)); tokenId = inp.name.tokenId; known = inp.name.number
    } else ({ processor, tokenId } = inp.circuit)
    let c
    try { c = await circuit(rd, cfg, processor, tokenId, known) } catch (e) {
      if (e instanceof Broken) return stop('circuit', e.reason, `the circuit: ${e.reason}`, `电路：${reasonZh(e.reason)}`)
      throw e
    }
    pass('circuit', `${c.name}: holder ${c.holder}, container ${c.container} (opened)`, `${c.name}：持有人 ${c.holder}，容器 ${c.container}（已开通）`)
    const registry = addr(cfg.identityRegistry)
    const own = await call(rd, `${registry}.ownerOf(${agentId})`)
    if (isRevert(own)) return stop('identity', 'no-such-agent', `agent ${agentId} does not exist in the identity registry: register it first, from the holder's wallet`, `身份注册表里没有 agent ${agentId}：请先用持有人的钱包登记`)
    const owner = decoded('ownerOf', () => decAddress(own))
    if (owner !== c.holder) return stop('identity', 'holder-mismatch', `agent ${agentId} is owned by ${owner}, not by the circuit's holder ${c.holder}`, `agent ${agentId} 的所有者是 ${owner}，不是电路持有人 ${c.holder}`)
    pass('identity', `agent ${agentId} is owned by the holder`, `agent ${agentId} 的所有者就是持有人`)
    const meta = await call(rd, `${registry}.getMetadata(${agentId},${PASSPORT_KEY})`)
    let key
    try { key = decodeKey(isRevert(meta) ? new Uint8Array(0) : decoded('getMetadata', () => decDyn(meta, 0))) } catch (e) {
      if (e instanceof Broken) return stop('key', e.reason, `the identity's tap.passport key: ${e.reason}; the holder writes it with register(agentURI, [("tap.passport", value)]) or setMetadata`, `身份的 tap.passport 键：${reasonZh(e.reason)}；持有人用 register(agentURI, [("tap.passport", 值)]) 或 setMetadata 写入`)
      throw e
    }
    if (key.chainId !== cfg.chainId) return stop('key', 'chain-mismatch', `tap.passport names chain ${key.chainId}`, `tap.passport 写的是链 ${key.chainId}`)
    if (key.processor !== processor || key.tokenId !== tokenId) return stop('key', 'key-circuit-mismatch', `tap.passport names #${key.tokenId} of ${key.processor}, not this circuit`, `tap.passport 指向 ${key.processor} 的 #${key.tokenId}，不是这枚电路`)
    pass('key', 'tap.passport names this circuit on chain 56', 'tap.passport 指向链 56 上的这枚电路')
    const mi = await fileInfo(rd, cfg, c.container, MANIFEST_KEY)
    const manifestSha256 = mi.chunkCount === 0n || mi.sha256 === '0x' + '00'.repeat(32) ? null : mi.sha256
    if (manifestSha256) pass('manifest', `manifest SHA-256 ${manifestSha256} (from the site store)`, `清单 SHA-256 ${manifestSha256}（取自站点存储）`)
    else checks.push({ id: 'manifest', ok: true, detail: T('no manifest in the site yet: the file is written without tap.manifest', '站点里还没有清单：文件不带 tap.manifest') })
    const number = Number(c.name.split('.')[1])
    const facts = { holder: c.holder, container: c.container, name: c.name, processor, tokenId: String(tokenId), agentUriForm: `https://${gatewayLabel(tokenId, number)}.<gateway domain>/${REGISTRATION_KEY}` }
    // §5.5 / W-5: agentId, the registry and the container from the reads above; issued from this tool's clock (or the
    // value of an earlier run, so that a signature already made still fits) / agentId、注册表、容器取自上面的读取；issued 取自本工具的时钟
    if (!o.listing) {
      const issued = o.issued ?? Math.floor((typeof o.now === 'function' ? o.now() : Date.now()) / 1000)
      if (!Number.isSafeInteger(issued) || issued < 0) throw badArg('issued: Unix seconds, a whole number')
      const typedData = listingTypedData({ agentId, registry, container: c.container, issued, chainId: cfg.chainId })
      const digest = hx(listingDigest(cfg.chainId, agentId, registry, c.container, issued))
      checks.push({ id: 'listing', ok: true, detail: T(`the holder signs the listing (EIP-712 PassportListing: agent ${agentId}, registry ${registry}, container ${c.container}, issued ${issued}), in their own wallet`, `持有人用自己的钱包签署 listing（EIP-712 PassportListing：agent ${agentId}、注册表 ${registry}、容器 ${c.container}、issued ${issued}）`) })
      return out('sign', { ...facts, listing: { agentId: String(agentId), registry, container: c.container, issued, digest, typedData }, steps: listingSteps(c.name) })
    }
    if (!Number.isSafeInteger(o.listing.issued) || o.listing.issued < 0) throw badArg('listing.issued: the Unix seconds the holder signed (the value the signing request gave)')
    const sig = listingSignatureHex(o.listing.sig)
    let accepted
    try { accepted = await checkListing(rd, cfg.chainId, registry, agentId, owner, c.container, { issued: o.listing.issued, sig }) } catch (e) {
      if (e instanceof Broken) return stop('listing', e.reason, `the signature is not the holder's listing for agent ${agentId} and this container (${e.detail}); sign the typed data again with the holder's wallet`, `这个签名不是持有人对 agent ${agentId} 与这个容器的 listing（${e.detail}）；请用持有人的钱包重新签署`)
      throw e
    }
    pass('listing', `the holder's listing signature is accepted (${accepted.branch === 'ecdsa' ? 'ECDSA' : 'EIP-1271'}, issued ${accepted.issued})`, `持有人的 listing 签名成立（${accepted.branch === 'ecdsa' ? 'ECDSA' : 'EIP-1271'}，issued ${accepted.issued}）`)
    const file = buildRegistrationFile({ agentId, processor, tokenId, container: c.container, name: c.name, listing: { issued: o.listing.issued, sig }, manifestSha256: manifestSha256 ?? undefined, displayName: o.displayName, description: o.description, gatewayDomain: o.gatewayDomain })
    if (file.problems.length) return stop('file', file.problems[0].reason, `the generated file fails its own check: ${file.problems[0].reason}`, `生成的文件自检不成立：${file.problems[0].reason}`)
    pass('file', `${file.bytes.length} bytes, canonical JSON, lists only agent ${agentId}, with the holder's listing`, `${file.bytes.length} 字节，规范 JSON，只列出 agent ${agentId}，带持有人的 listing`)
    return out('ready', { ...facts, listing: { agentId: String(agentId), registry, container: c.container, issued: o.listing.issued, digest: accepted.digest, branch: accepted.branch }, file, agentUri: file.agentUri, steps: registrationSteps(c.name) })
  } catch (e) {
    if (e instanceof Unavailable) { checks.push({ id: 'reads', ok: false, reason: e.reason, detail: T(`could not be read: ${e.reason}`, `读不到：${reasonZh(e.reason)}`) }); return out('unavailable', { reason: e.reason }) }
    throw e
  }
}

/** What the holder does to sign the listing (§5.5 item 6), in their own wallet; nothing is sent. / 持有人签 listing 的步骤。 */
export function listingSteps(name) {
  return [
    T(`Sign the PassportListing typed data (listing.typedData) with the wallet that holds ${name}, by eth_signTypedData_v4 or its equivalent, without the EIP-191 prefix. Wallets show the DeWEB hub as the verifying contract: nothing is authorised on it, nothing is sent, and it costs nothing. The wallet must show primaryType PassportListing with only the four values printed here (agentId, registry, container, issued); refuse anything else, above all a Delegation, which uses the same domain.`,
      `用持有 ${name} 的钱包签署 PassportListing 类型数据（listing.typedData），用 eth_signTypedData_v4 或等价方式，不加 EIP-191 前缀。钱包会把 DeWEB hub 显示为验证合约：不授权任何东西、不发送任何东西、不花钱。钱包显示的 primaryType 必须是 PassportListing，字段只能是这里印出的四个值（agentId、registry、container、issued）；其它任何类型一律拒签，尤其是 Delegation（它用的是同一个域）。`),
    T("Give the signature back to this step (tapeapi init --passport ... --listing-sig 0x...): it is checked for the identity's owner at a pinned block (ECDSA, or EIP-1271 for a contract wallet) before the file is written.",
      '把签名交回这一步（tapeapi init --passport ... --listing-sig 0x...）：写文件之前会在一个钉块上核对它是身份所有者的签名（ECDSA，合约钱包走 EIP-1271）。'),
    T('The listing signs only the agent identity, the identity registry, the container and the time: not the other texts of the file nor the other files of the site. It does not expire; after a change of identity, circuit or container, sign a new one.',
      'listing 只签 agent 身份、身份注册表、容器与时间：不签文件里的其它文字，也不签站点里的其它文件。它不会过期；换了身份、电路或容器就要重新签。'),
  ]
}

/** What the holder does after the file is written locally, in their own wallet and at their own cost. / 持有人接下来做的事。 */
export function registrationSteps(name) {
  return [
    T(`In the holder console, store the file with putFile under the site key ${REGISTRATION_KEY} of ${name}'s container (a transaction you send and pay for yourself).`,
      `在持有人操作台用 putFile 把文件写进 ${name} 容器站点的键 ${REGISTRATION_KEY}（交易由你自己发送并支付）。`),
    T(`Between your register transaction and that putFile, your own identity resolves as BROKEN (registration-file-missing or not-listed): store the file right after registering.`,
      `从你的 register 交易到这次 putFile 之间，你自己的身份会解析为 BROKEN（registration-file-missing 或 not-listed）：登记之后请立刻写入文件。`),
    T('The agent wallet must equal the holder (P-9): register sets it; after a transfer of the identity it is cleared, and only your own setAgentWallet signature (EIP-712) restores it.',
      'agent 钱包必须等于持有人（P-9）：register 会设置它；身份转手后它被清空，只有你自己签的 setAgentWallet（EIP-712）能恢复。'),
    T('A registration file without tap.listing (as @tapeapi/passport 0.1.0 wrote it, under the draft at cae25e6) resolves as BROKEN (registration-file-invalid) under this draft: replace it with this one. After both tokens change hands the passport is BROKEN (listing-not-by-holder) until the new holder signs a listing and rewrites the file.',
      '没有 tap.listing 的登记文件（@tapeapi/passport 0.1.0 按 cae25e6 的草案写出的那种）在本草案下解析为 BROKEN（registration-file-invalid）：请用这份替换。两枚代币都换手之后，护照为 BROKEN（listing-not-by-holder），直到新持有人签一个 listing 并重写文件。'),
    T('A passport publicly and permanently links your wallet, the identity, the container, its site and any reviews.', '护照会把你的钱包、身份、容器、站点与评价公开且永久地关联在一起。'),
  ]
}
