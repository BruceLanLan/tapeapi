// Compile-only check of the hand-written .d.ts files of @tapeapi/sdk and @tapeapi/server, through the packages'
// `exports` maps (node_modules/@tapeapi/* are the workspace folders). Never run; `npm run check:types` compiles it:
//   npx --yes -p typescript@5 tsc --noEmit --strict --module nodenext --moduleResolution nodenext --target es2022 \
//     --lib es2022,dom --skipLibCheck false scripts/types-sample.ts
import {
  createTapeAPI, TapeAPIError, MAINNET, BUS_RPC_URLS, createRpc, channel, busPrivacy, webmcp, sig, abi, parseUnits, formatUnits,
  RPC_DEFAULTS, rpcUrlsFor, operatorOf, type RpcNode,
  group, deliverGroupUpdate, checkGroupInvites, type GroupDelivery, type GroupDeliveryResult, type GroupInviteCheck,
  type ResolvedService, type CallResult, type TapeAPI, type Rpc,
} from '@tapeapi/sdk'
import { TAP10_SEALS, TAP10_MAX_CHAIN_ID, tapesend } from '@tapeapi/sdk'   // 1.5
import { type ConformOff, CONFORM_PROFILE } from '@tapeapi/sdk'   // 2.0
import { TAP10_HUB_BOOT, TAP10_HUB_HISTORY, type Tap10UpgradedScan } from '@tapeapi/sdk'   // T-b, §13.8 Upgraded logs
import { formatPaymentAmount, PAYMENT_TOKENS, AUDITED_ESCROWS, type PaymentToken } from '@tapeapi/sdk'   // escrow v3, experimental
import { exposeTapeAPI, manifestToTools } from '@tapeapi/sdk/webmcp'
import { createInvite, acceptInvite, completeInvite, generateIdentity, fanIn } from '@tapeapi/sdk/channel'
import { busPrivacyReader, type BusPrivacyStats } from '@tapeapi/sdk/bus-privacy'
import { canonicalJSON } from '@tapeapi/sdk/canon'
import { validateManifest, validateAgentMember, type AgentMember } from '@tapeapi/sdk/manifest'
import * as agentKit from '@tapeapi/sdk/agent'
import { createAgentKit, createPaymentKit, paymentOrder, mandateTypedData, encodeContent, decodeContent, type Mandate, type ThreadCheck, type MandateCheck, type AttachmentCheck, type ThreadMessage } from '@tapeapi/sdk/agent'
import * as reviews from '@tapeapi/sdk/review'
import { createReviewKit, makeReview, signReview, summarizeReviews, type ReviewResult, type ReviewSummary, type ReviewRecord } from '@tapeapi/sdk/review'
import * as interop from '@tapeapi/interop'
import type { VisitorGrant, GrantReason, SignedGrant } from '@tapeapi/interop'
import * as passport from '@tapeapi/passport'   // 3.0 candidate, experimental (TAPs #83 draft at cbf4e03)
import type { PassportResult, PassportState, PassportSnapshot, ListingTypedData } from '@tapeapi/passport'
import { summariseFeedback, feedbackParams, FEEDBACK_DRAFT, type FeedbackSummary } from '@tapeapi/passport/feedback'
import * as policyCircuit from '@tapeapi/policy-circuit'   // 3.0 candidate, experimental (0.1.0)
import type { PolicyBinding, PolicyBindingResult, PolicyGateDecision, PolicyTables } from '@tapeapi/policy-circuit'
import * as verify from '@tapeapi/verify'   // 3.2 candidate, experimental (0.1.0)
import type { EIP712Domain as VerifyDomain, Delegation as VerifyDelegation } from '@tapeapi/verify'
import { snippetsFor, mcpSnippetsFor, connectReport, renderConnect, NOTES, MCP_NOTES, SNIPPET_TOOLS, MCP_SNIPPET_TOOLS, FORMAT_NAMES, type Snippet, type ConnectReport } from '@tapeapi/sdk/connect'
import { voucherDigest } from '@tapeapi/sdk/sig'
import { encodeCall } from '@tapeapi/sdk/abi'
import { createRpc as createRpc2 } from '@tapeapi/sdk/rpc'
import { createProvider, memoryStore, VERSION, type Provider } from '@tapeapi/server'
import { ai } from '@tapeapi/sdk'
import { createVerifyingFetch, verifyUsageReceipt, FORMATS, type AIFormat, type UsageReceipt, type UsageRequestSkip } from '@tapeapi/sdk/ai'
import { amountOf, maxPricesOf, completionLimitOf, type TokenBounds, type ReceiptPrice } from '@tapeapi/sdk/ai'
import { createBudget, budgetFileStore, memoryBudgetStore, type Budget, type PolicyFile } from '@tapeapi/sdk/ai'   // 3.0, experimental
import { createAIProxy, type AIProxy } from '@tapeapi/server/ai-proxy'
import { createMcpServer, receiptOf, hashReceipt, verifyLink, toolResultOf, toolsDigest, invisibleProblems, quoteProvenance, RECEIPT_META_KEY, requestEra, MCP_MODERN_PROTOCOL_VERSIONS, MCP_SUPPORTED_PROTOCOL_VERSIONS, MCP_ERRORS, type McpRequestEra, type Receipt, type HashedReceipt, type McpTool, type CallToolResult } from '@tapeapi/sdk/mcp'
import { CHAINS as CHAINS2, chainById, parseTapeName, formatTapeName, isNameShaped, type TapeOutChain, type ParsedTapeName } from '@tapeapi/sdk/chains'
import { createMcpEndpoint, listedMcpTools, mcpToolsSha256, holdToToolsSha256, MCP_PATH } from '@tapeapi/server/mcp'
import { createMcpProxy, MCP_UPSTREAM_TIMEOUT_MS, type McpProxy, type McpProxyStats } from '@tapeapi/server/mcp-proxy'
import { AI_UPSTREAM_TIMEOUT_MS } from '@tapeapi/server/ai-proxy'
import type { ManifestBase } from '@tapeapi/server'

async function consumer(): Promise<void> {
  const api: TapeAPI = createTapeAPI({
    rpcUrls: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-mainnet.public.blastapi.io', 'https://rpc-bsc.48.club'],
    quorum: 2,
  })
  const defaults: string[] = rpcUrlsFor(56)
  const nodes: readonly RpcNode[] = RPC_DEFAULTS[56]
  const who: string = operatorOf(nodes[0].url)
  const operators: string[] = createRpc({ urls: defaults, quorum: 2 }).operators
  const svc: ResolvedService = await api.resolve('11.1013.tape')
  const r: CallResult<{ bnbUsd: string }> = await api.call(svc, 'bnbUsd', {})
  const s: string = r.result.bnbUsd
  const again = await api.refresh(svc)
  const other = await api.resolve({ circuits: MAINNET.hub, tokenId: 1n })
  const q = await api.callQuorum([again, other], 'bnbUsd', { block: r.block }, { quorum: 2, onDissent: 'reject' })
  const agreed: string[] = q.agreed
  const accepted: Record<string, bigint> = api.acceptPrice(svc)
  const one: bigint | undefined = api.acceptedPrice(svc, 'bnbUsd')
  const payer = api.payer({ consumer: MAINNET.hub, sessionKey: api.randomPrivateKey(), ttl: 600 })
  const lease = await payer.reserve(svc, parseUnits('0.01'))
  await lease.commit()
  const fund = await api.tx.fund(svc, 10n ** 8n)
  const approval = await api.tx.approve({ amount: 10n ** 8n, spender: svc })
  const fundUsdt = await createTapeAPI({ escrow: MAINNET.hub, allowEscrows: [MAINNET.hub] }).tx.fund(MAINNET.hub, 1n, { token: MAINNET.hub })
  void [approval.to, fundUsdt.data]
  // escrow v3 (experimental) / 托管 v3（实验性）
  const tok: PaymentToken = await api.chain.escrow.paymentToken(svc)
  const shown: string = formatPaymentAmount(10n ** 18n, tok)
  const accrued: bigint = await api.chain.escrow.treasuryAccrued(svc)
  const claim = api.tx.claimTreasury(svc)
  const labels: string | undefined = PAYMENT_TOKENS[56]?.[tok.token.toLowerCase()]?.label
  const audited: readonly string[] = AUDITED_ESCROWS[56] ?? []
  void [shown, accrued, claim.data, labels, audited, abi.eventTopic('TreasuryClaimed'), await api.chain.escrow.token()]
  const setAll: { txs: Array<{ to: string; data: string }>; escrows: string[] } = api.tx.setContributionAll({ circuits: svc.manifest.circuits, tokenId: 1, bps: 0, escrows: audited })
  void setAll
  const pub = api.tx.publishManifest({ container: svc.container, manifest: svc.manifest })
  const rpc: Rpc | null = api.rpc
  const head: number | undefined = await rpc?.blockNumber()
  const container: string = await api.chain.accountOf(MAINNET.hub, 1)
  const keys = await api.chain.channelKeys(container)
  const bus = createRpc({ urls: [...BUS_RPC_URLS], quorum: 2, rpcTimeoutMs: 15000 })   // timeoutMs, the older name, below
  const rpc2 = createRpc2({ urls: ['http://a', 'http://b'] })
  // 2.3 (@experimental): whole-read retries after network failures, and their switch / 网络故障后的整轮重试及其开关
  const noRetry = createRpc({ urls: ['http://a', 'http://b'], quorum: 2, rpcRetries: 0, rpcRetryMaxMs: 0, rpcRetryFastMs: 0 })
  void noRetry
  void createTapeAPI({ rpcUrls: ['http://a', 'http://b'], rpcRetries: 1, rpcRetryMaxMs: 1500, rpcRetryFastMs: 1000, chains: { 196: { rpcRetries: 0, rpcRetryFastMs: 500 } } })
  const reader = busPrivacyReader({ rpc: bus, bus: MAINNET.channelBus, rooms: [channel.inboxRoom(container)], cover: { k: 8, store: new Map() }, contract: { onExceed: 'cover' } })
  reader.add('00'.repeat(32), (wire, { room }) => { void wire.length; void room.length })
  const privacy: BusPrivacyStats = reader.stats().privacy
  const k: number | null = privacy.effectiveK
  const r2 = busPrivacy.busPrivacyReader({ rpc: bus, bus: MAINNET.channelBus, mode: 'contract' })
  r2.setMode('plain')
  void [k, reader.covers, r2.mode]
  try { await api.call(svc, 'nope') } catch (e) { if (e instanceof TapeAPIError) { const c: string = e.code; void c } }
  void [s, agreed, accepted, one, fund.to, pub.txs, head, keys.x25519, bus, rpc2, formatUnits(1n), sig.randomPrivateKey(), abi.ZERO_ADDRESS]

  const tools = manifestToTools(svc.manifest, { prefix: 'x_' }).tools
  const handle = await exposeTapeAPI(api, '11.1013.tape', { modelContext: null })
  if (handle.supported) await handle.refresh()
  handle()
  const h2 = await webmcp.exposeTapeAPI(api, svc)
  h2.dispose()
  void tools[0]?.inputSchema

  const a = generateIdentity(), b = channel.generateIdentity()
  const { invite, pending } = createInvite({
    self: { container: MAINNET.hub, staticSecret: a.x25519.secretKey },
    peer: { container: MAINNET.factory, staticPublic: b.x25519.publicKey },
    relays: [{ url: 'https://relay.tapeapi.fun' }],
  })
  const acc = acceptInvite({ self: { container: MAINNET.factory, staticSecret: b.x25519.secretKey }, peer: { container: MAINNET.hub, staticPublic: a.x25519.publicKey }, invite })
  const done = completeInvite(pending, acc.accept)
  acc.session.confirm(done.ready)
  const frame: Uint8Array = done.session.seal('hi')
  void [frame, fanIn, canonicalJSON({ a: 1 }), validateManifest, voucherDigest, encodeCall('ownerOf', [1n])]
}

async function provider(): Promise<void> {
  const p: Provider = createProvider({
    manifest: {},
    signerKey: '0x' + '11'.repeat(32),
    methods: { bnbUsd: async (_params, ctx) => ({ block: ctx.block, free: ctx.price === 0n }) },
    rpcUrls: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-mainnet.public.blastapi.io'],
    rpcRetries: 0,
    store: memoryStore(),
  })
  const tok = await p.checkEscrowToken()
  if (tok.status === 'mismatch') throw new Error(tok.message)
  const server = await p.listen(8787)
  server.close()
  const res: Response = await p.handleRequest(new Request('https://x/tapeapi/v1/bnbUsd', { method: 'POST', body: '{}' }), { clientIp: '1.2.3.4' })
  const due = await p.dueSettlements({ marginS: 600 })
  void [res.status, due[0]?.reason, p.settleTx(due[0]!), VERSION, p.container]
}

// AI usage receipts: the sidecar and client-side verification. / AI 用量回执：旁路与客户端核验。
async function aiSidecar(): Promise<void> {
  const px: AIProxy = createAIProxy({
    upstream: { baseUrl: 'https://upstream.example/v1' }, manifestBase: { circuits: '0x', tokenId: '1', container: '0x', endpoints: { live: ['https://ai.example/tapeapi/v1'], async: false } },
    signerKey: '0x' + '11'.repeat(32), models: [{ id: 'm', aliases: ['m-2026'], formats: ['openai-chat'], prices: [{ currency: 'BEM', unit: '1M tokens', input: '1', output: '2', cacheRead: '0.5', cacheWrite1h: '4' }, { currency: 'USD1', unit: '1M tokens', input: '0.1', output: '0.2' }] }], priceRef: false,
  })
  const chat: AIFormat = FORMATS[0]
  const base: string = px.manifest().ai.endpoints[0].baseUrl
  const fetch = createVerifyingFetch({ service: {}, api: createTapeAPI({}), onReport: (r) => void r.receipt?.result.usage?.cache_read_tokens })
  const receipt: UsageReceipt | null = verifyUsageReceipt({ envelope: null, manifest: { container: '0x', signer: '0x' } }).receipt
  // 1.6: the client asks for the usage itself; the report says whether it did, or why not. / 客户端自己要用量；报告说明是否做到、为何没有。
  const asking = createVerifyingFetch({ service: {}, requestUsage: true, strict: false, onReport: (r) => { const asked: boolean | undefined = r.usageRequested; const why: UsageRequestSkip | undefined = r.usageRequestSkipped; void [asked, why] } })
  const member: readonly [string, string] | undefined = chat.usageMember
  // 2.5 (experimental): the receipt's own amount, and a worst-case hold for a billing layer. / 回执金额与冻结额度上限。
  const charged: string = amountOf({ input: '1.25', output: '10' }, { prompt_tokens: 1200, completion_tokens: 300 })
  const limit: number | null = completionLimitOf({ max_tokens: 512 }, 'anthropic-messages')
  const bounds: TokenBounds = { promptTokens: 4096, completionTokens: limit ?? 4096 }
  const hold: ReceiptPrice[] | null = maxPricesOf({ prices: [{ currency: 'USDT', unit: '1M tokens', input: '1.25', output: '10' }] }, bounds)
  void [charged, hold?.[0]?.amount, ai.maxAmountOf({ input: '1', output: '2' }, bounds)]
  // 3.0 (experimental): a client-side budget from a local policy file; the agent kit's limiter reads the same one.
  // 3.0（实验性）：本地策略文件的客户端预算；agent 套件的限额器读同一个。
  const policy: PolicyFile = { tapeapiPolicy: 1, rules: [{ name: 'per day', period: 'day', maxAmount: '2.5', currency: 'USD' }] }
  const budget: Budget = createBudget({ policy, store: memoryBudgetStore() })
  const budgeted = createVerifyingFetch({ service: {}, policy, budgetStore: budgetFileStore('spend.jsonl', { readFileSync: () => '', appendFileSync: () => {} }) })
  const shared = createVerifyingFetch({ service: {}, budget })
  const windows: number = budget.state().windows.length
  const limited = agentKit.createSpendLimiter().payer({ chainId: 56, payer: { consumer: '0x', signer: '0x', reserve: () => null, cumulativeOf: () => 0n }, budget: agentKit.createBudget({ policy }), tokenDecimals: 18 })
  void [budgeted, shared, windows, limited]
  // 3.0 (experimental, a proposal, not normative): a receipt's reference and its price basis; the sidecar option.
  // 3.0（实验性，提案，非规范）：回执引用与价格依据；旁路选项。
  const ref: string | null = receipt ? ai.receiptRef(receipt) : null
  const basis: string = ai.priceRefOf(px.manifest().ai)
  const signedBasis: string | undefined = receipt?.result.priceRef
  void [ref, basis, signedBasis]
  void [chat.method, base, fetch, asking, member, receipt?.result.prices?.[0]?.amount, receipt?.result.unpriced, receipt?.result.complete, receipt?.result.modelMatchedBy, receipt?.result.usage?.cache_write_1h_tokens, ai.MANIFEST_FIELD]
}

// TAPI-27 groups: the owner delivers epoch message and invites in one call; the member checks its inbox.
// TAPI-27 群聊：群主一步投递纪元消息与邀请；成员检查收件房间。
async function groups(): Promise<void> {
  const api = createTapeAPI({})
  const relay = await api.resolve('12.1013.tape')
  const me = generateIdentity()
  const created = await group.createGroup({ self: { container: MAINNET.hub }, identity: me, members: [], verifyMember: api.groupVerifier(), clock: () => Date.now() / 1000 })
  const added: number = created.added.length
  const owner: group.OwnerGroup = created.group
  const up: group.GroupUpdate = await owner.rotate()
  const invite: Uint8Array = owner.inviteFor({ container: MAINNET.hub, chainId: 56 })
  const snap: group.GroupSnapshot = owner.snapshot()
  const member: group.GroupHandle = group.joinGroup({ self: { container: MAINNET.factory }, identity: me, invite: { gid: owner.gid, owner: { container: MAINNET.hub, chainId: 56 } }, ownerKeys: {}, lastSeq: snap.lastSeq, verifyConcurrency: group.VERIFY_CONCURRENCY })
  const accepted = await member.acceptEpoch(up.epochWire, { verifyMember: 'trust-roster' })
  const msg = member.open(owner.seal('hi'), { text: true })
  const epochNow: number | null = member.epoch
  void [invite, accepted.roster.members[0]?.x25519, msg.own ? msg.seq : msg.from, epochNow, owner.epochWire.length]
  const sent: GroupDeliveryResult = await deliverGroupUpdate({ group: owner, update: created, relayClients: [{ api, service: relay }] })
  const d: GroupDelivery | undefined = sent.deliveries[0]
  await deliverGroupUpdate({ group: owner, invite: 'all', busClients: [{ address: MAINNET.channelBus, sendTx: async (tx) => tx.data }], throwOnError: false })
  const found: GroupInviteCheck = await checkGroupInvites({ self: { container: MAINNET.factory, chainId: 56 }, identity: me, relayClients: [{ api, service: relay }], cursors: new Map(), checkSelf: true })
  void [added, d?.room, d?.i, d?.error?.rateLimited, found.invites[0]?.invite.gid, found.skipped, found.room]
}

// @experimental TAPI-27 §3.8: a format-2 group (up to 128), lazy member checks / 格式 2 群（至多 128 人），惰性核验
async function groupsV2(): Promise<void> {
  const api = createTapeAPI({})
  const me = generateIdentity()
  const verify: group.MemberVerifierV2 = group.channelKeysVerifier(api)
  const created = await group.createGroup({ format: 2, self: { container: MAINNET.hub }, identity: me, members: [], verifyMember: verify })
  const owner: group.OwnerGroupV2 = created.group
  const f: 2 = owner.format
  const member: group.GroupHandleV2 = group.joinGroup({ format: 2, self: { container: MAINNET.factory }, identity: me, invite: { gid: owner.gid, owner: { container: MAINNET.hub, chainId: 56 }, format: 2 }, ownerKeys: {}, verifyMember: verify, verifyReuseS: group.VERIFY_REUSE_S })
  const r = await member.acceptEpoch(created.epochWire)
  const m = member.open(owner.seal('hi'), { text: true })
  const shown: boolean = m.own ? true : m.verified
  const checked = await member.openVerified(owner.seal('again'))
  const scan = await member.verifyMembers({ concurrency: 4 })
  const who: group.RosterMemberV2 | undefined = member.members[0]
  // GRPR-4: a format-2 snapshot resumes to a format-2 owner handle / 格式 2 快照恢复为格式 2 群主句柄
  const resumed = await group.resumeGroup({ self: { container: MAINNET.hub }, identity: me, snapshot: owner.snapshot(), verifyMember: verify })
  const owner2: group.OwnerGroupV2 = resumed.group
  // GRPR-5: format-2 options on a format-1 invite are accepted (and ignored) / 格式 1 邀请上的格式 2 选项被接受（并忽略）
  const v1: group.GroupHandle = group.joinGroup({ self: { container: MAINNET.factory }, identity: me, invite: { gid: owner.gid, owner: { container: MAINNET.hub, chainId: 56 } }, ownerKeys: {}, verifyMember: verify })
  void [f, r.unverified, shown, checked, scan.failed[0]?.error.code, who?.verified, group.MAX_MEMBERS_V2, group.FORMAT_V2_MARK, group.VERIFY_NEGATIVE_S, owner2.format, v1.format]
}

// MCP: the SDK core, the provider's remote endpoint and the signing proxy (review G1 M12). / MCP：SDK 核心、远程端点、签名代理。
async function mcpAll(): Promise<void> {
  const server = createMcpServer({ info: { name: 'x', version: '1' }, listTools: async (): Promise<McpTool[]> => [], callTool: async (): Promise<CallToolResult> => ({ content: [], isError: false }) })
  const answer: Record<string, unknown> | null = await server.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
  const receipt: Receipt = receiptOf({ envelope: {}, method: 'm', params: {}, circuits: '0x', tokenId: 1, name: '11.1013.tape' })
  const hashed: HashedReceipt = hashReceipt(receipt)
  const link: string = verifyLink(hashed, undefined, { content: false })
  const shown: CallToolResult = toolResultOf({ receipt, checkedBy: 'client' })
  const digest: string = toolsDigest([])
  const bad: string[] = invisibleProblems([])
  const quoted = quoteProvenance([{ type: 'text', text: 'x' }])
  const era: McpRequestEra = requestEra('tools/list', { _meta: { 'io.modelcontextprotocol/protocolVersion': MCP_MODERN_PROTOCOL_VERSIONS[0], 'io.modelcontextprotocol/clientCapabilities': {} } })
  const refused: number | undefined = era.era === 'modern' ? era.error?.code : undefined
  const unsupported: -32022 = MCP_ERRORS.UNSUPPORTED_PROTOCOL_VERSION
  void [refused, unsupported, MCP_SUPPORTED_PROTOCOL_VERSIONS.length]
  const provider = createProvider({ manifest: {}, signerKey: '0x', methods: {} })
  const ep = createMcpEndpoint({ provider, manifest: provider.manifest, name: '11.1013.tape', linkContent: false, allowedOrigins: ['https://app.example'], pinnedToolsSha256: 'ab'.repeat(32), onMessage: (m) => void m.method })
  const res: Response = await ep.handleRequest(new Request('https://x.example' + MCP_PATH), { clientIp: '1.2.3.4' })
  const pinned: string = await ep.toolsSha256()
  const listed: McpTool[] = await listedMcpTools(provider.manifest)
  const held = holdToToolsSha256({ m: async (p: { a?: number }) => ({ b: p.a }) }, { manifest: provider.manifest, published: await mcpToolsSha256(provider.manifest) })
  void [pinned, listed.length, held.m]
  const base: ManifestBase = { circuits: '0x', tokenId: '1', container: '0x', endpoints: { live: ['https://m.example/tapeapi/v1'], async: false } }
  const px: McpProxy = createMcpProxy({ upstream: { url: 'https://up.example/mcp' }, manifestBase: base, signerKey: '0x', name: '11.1013.tape', upstreamTimeoutMs: MCP_UPSTREAM_TIMEOUT_MS, allowedOrigins: ['http://localhost:5173'] })
  // 3.0: '*' restores the 2.x CORS * for every origin. / 3.0：'*' 恢复 2.x 的任何来源。
  const pxAny: McpProxy = createMcpProxy({ upstream: { url: 'https://up.example/mcp' }, manifestBase: base, signerKey: '0x', allowedOrigins: '*' })
  void pxAny
  const st: McpProxyStats = px.stats()
  const timeouts: number[] = [MCP_UPSTREAM_TIMEOUT_MS, AI_UPSTREAM_TIMEOUT_MS]
  void [answer, link, shown.isError, digest, bad, quoted, res.status, st.drift, px.tools().length, timeouts, RECEIPT_META_KEY]
}

// Chains and names. / 各链与名字。
function chainsAll(): void {
  const bnb: TapeOutChain | null = chainById(56)
  const x: TapeOutChain = CHAINS2[196]
  const p: ParsedTapeName | { error: string } | null = parseTapeName('1.2.344.tape')
  const name: string = formatTapeName({ tokenId: 1n, processor: 344, chainId: 196 }, { suffix: false })
  const shaped: boolean = isNameShaped('11.1013')
  void [bnb?.payments, x.area, p && !('error' in p) ? p.chainId : null, name, shaped]
}

// Option interfaces carry no index signature since 1.0 (review G1 S12): a misspelt option is a compile error.
// 1.0 起选项接口不带索引签名：拼错的选项是编译错误。
function optionTypos(): void {
  // @ts-expect-error rpcTimeoutMs, not timeoutMs; and no unknown keys
  createTapeAPI({ rpcUrl: ['https://a.example'] })
  // @ts-expect-error a misspelt provider option
  createProvider({ manifest: {}, signerKey: '0x', methods: {}, allowHTTP: true })
  // @ts-expect-error a misspelt channel option
  channel.createInvite({ self: { container: '0x', staticSecret: new Uint8Array(32), staticSecrets: 1 }, peer: { container: '0x', staticPublic: '0x' } })
}

void consumer; void provider; void aiSidecar; void groups; void mcpAll; void chainsAll; void optionTypos

// FIXED RC-11 (review 2026-09-29, O P1-8): the documented usages the declarations used to reject under --strict, as the
// guides write them (docs/guides/groups.md, channels.md, public-api.md; index.d.ts's own advice on BUS_RPC_URLS).
// FIXED RC-11：声明文件曾在 --strict 下拒绝的文档用法，按指南原样写出。
async function documentedUsages(myContainer: string, myIdentity: ReturnType<typeof generateIdentity>, bobContainer: string): Promise<void> {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), quorum: 2 })
  const relay = { api, service: await api.resolve('12.1013.tape') }                       // a TapeAPI is a relay client's api
  const members = await Promise.all([bobContainer].map((c) => api.chain.channelKeys(c)))
  const created = await group.createGroup({
    self: { container: myContainer, chainId: 56 }, identity: myIdentity, members, verifyMember: api.groupVerifier(),
    relays: [{ url: 'https://relay.tapeapi.fun/tapeapi/v1', container: relay.service.container }],
  })
  await deliverGroupUpdate({ group: created.group, update: created, relayClients: [relay] })   // createGroup's result is an update
  const g = created.group
  await deliverGroupUpdate({ group: g, update: await g.addMembers([await api.chain.channelKeys(bobContainer)], { verifyMember: api.groupVerifier() }), relayClients: [relay] })
  await deliverGroupUpdate({ group: g, update: await g.removeMembers([bobContainer]), relayClients: [relay] })
  await deliverGroupUpdate({ group: g, update: await g.rotate(), relayClients: [relay] })
  const resumed = await group.resumeGroup({ self: { container: myContainer, chainId: 56 }, identity: myIdentity, snapshot: g.snapshot(), verifyMember: api.groupVerifier() })
  await deliverGroupUpdate({ group: resumed.group, update: resumed, relayClients: [relay] })
  const link = channel.relayTransport({ api, service: relay.service, inbound: created.group.room, outbound: created.group.room })
  link.start((wire) => {
    const t = channel.decodeWire(wire)
    if (t.groupEpoch) void t.groupEpoch.byteLength                                          // the group wires decode too
    if (t.groupMessage) void t.groupMessage.byteLength
    if (t.handshake) void t.handshake
  })
  const busRpc = createRpc({ urls: BUS_RPC_URLS, quorum: 2, timeoutMs: 15000 })            // the readonly defaults as they are
  void busRpc
}
void documentedUsages

// Security 1.2 (@experimental): the Merkle proof mode. / 默克尔证明模式。
async function security12(): Promise<void> {
  const { proof } = await import('@tapeapi/sdk')
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), pin: true, proofs: 'strict' })
  const svc = await api.resolve('11.1013.tape')
  const root: string | null | undefined = svc.proofs?.stateRoot
  const reads: string[] = (svc.proofs?.verified ?? []).map((x) => x.read)
  const missing: Array<string | undefined> = (svc.proofs?.unavailable ?? []).map((x) => x.reason)
  const b = await api.rpc!.confirmedBlock('finalized', { stateRoot: true })
  const sr: string | undefined = b.stateRoot
  const slots = proof.STORAGE.fileInfo(svc.container, '.well-known/tapeapi.json')
  const s: bigint = slots.sha256Hash
  const checked = proof.verifyAccountProof(b.stateRoot!, MAINNET.siteRegistry, [slots.size, slots.sha256Hash], { accountProof: [], storageProof: [] })
  const v: bigint | undefined = checked.values.get(slots.size)
  const leaf: Uint8Array | null = proof.verifyMptProof(proof.EMPTY_TRIE_ROOT, '0x' + '00'.repeat(32), [], { secure: true })
  try { await api.resolve('11.1013.tape') } catch (e) { if (e instanceof TapeAPIError && (e.code === 'PROOF_INVALID' || e.code === 'PROOF_UNAVAILABLE')) { const what: unknown = e.data?.read; void what } }
  const relaxed = createTapeAPI({ rpcUrls: rpcUrlsFor(56), pin: true, proofs: true })
  void root; void reads; void missing; void sr; void s; void v; void leaf; void relaxed
}
void security12

// Security 1.1 (@experimental): pinning, sentinel, content signature, delegation floor, evidence, second opinions.
async function security11(): Promise<void> {
  const { security } = await import('@tapeapi/sdk')
  const { manifestContentTypedData, manifestContentDigest, MANIFEST_CONTENT_FIELD } = await import('@tapeapi/sdk/sig')
  const api = createTapeAPI({
    rpcUrls: rpcUrlsFor(56), clock: () => Date.now() / 1000, pin: { maxAgeS: 120, by: 'hash' }, sentinel: 'strict',
    requireContentSig: true, delegationFloor: new Map(), onWarning: (w) => { const c: string = w.code; void c },
  })
  const svc = await api.resolve('11.1013.tape')
  const at: number | undefined = svc.pinned?.number
  const seen: 'match' | 'mismatch' | 'unchecked' | undefined = svc.sentinel?.container
  const ok: boolean | undefined = svc.contentSig?.valid
  const block = await api.rpc!.confirmedBlock('finalized')
  const n: number = block.number
  const local: string = security.erc6551Account({ registry: MAINNET.hub, implementation: MAINNET.hub, chainId: 56, tokenContract: MAINNET.factory, tokenId: 1n })
  const td = manifestContentTypedData(56, MAINNET.hub, { container: local, manifest: { tapeapi: '0.1' } })
  const d: Uint8Array = manifestContentDigest(56, MAINNET.hub, { container: local, contentHash: '0x' + '00'.repeat(32) })
  const field: 'contentSig' = MANIFEST_CONTENT_FIELD
  try { await api.callQuorum([svc], 'read', {}) } catch (e) {
    for (const rec of security.contradictionsOf(e)) {
      const check = await security.verifyContradiction(rec, { signerOf: async (c) => (await api.resolve(c)).manifest.signer })
      if (check.valid) { const kind: 'self' | 'cross' = check.kind; const yes: true = check.signersChecked; void kind; void yes }
      else if (check.signaturesConsistent) { const kind: 'self' | 'cross' = check.kind; const no: false = check.signersChecked; void kind; void no }
      else { const why: string = check.reason; void why }
    }
  }
  try { await api.resolve('11.1013.tape') } catch (e) {
    if (e instanceof TapeAPIError && e.code === 'DELEGATION_INVALID' && e.data?.floor) { const had: boolean = await api.clearDelegationFloor(e.data as { container: string; holder: string; signer: string }); void had }
  }
  const unchecked: false | undefined = svc.contentSig?.checked
  const checked = security.withSpotCheck(api, { rate: 0.05, alternates: [svc], onMismatch: (o) => { const same: boolean = o.same; void same }, onError: async (e) => { void e } })
  const r = await checked.call(svc, 'bnbUsd', {})
  void [at, seen, ok, n, td, d, field, r.spotCheck, unchecked]
}
void security11

// @experimental 1.4: the TAP-10 conformance mode and siteStatus / TAP-10 一致模式与 siteStatus
async function conform14() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: 'tap10', chains: { 8453: { opener: MAINNET.hub } } })
  const s = await api.siteStatus('#11@1013')
  const status: 'ok' | 'unpaid' | 'not-opened' | 'store-changed' | 'no-such-cpu' | 'no-such-token' | 'not-tapeout' = s.status
  const isLive: boolean | null | undefined = s.activation?.isLive
  const lag: number = s.pinned.lag
  try {
    const svc = await api.resolve('tape://11.1013.tape/')
    const site: 'ok' | undefined = svc.conform?.site
    const mode: 'tap10' | undefined = svc.pinned?.mode
    void [site, mode]
  } catch (e) {
    if (e instanceof TapeAPIError && e.code === 'SITE_STATUS') { const why: unknown = e.data?.status; void why }
  }
  const pinned = createTapeAPI({ rpcUrls: rpcUrlsFor(56), pin: 'tap10' })
  const b = await pinned.rpc!.tap10Block({ maxLag: 400 })
  void [status, isLive, lag, b.lag]
}
void conform14

// 2.0: the conformance mode is the default; conform: false (or null) is the deprecated 1.x resolution (ConformOff)
// 2.0：一致模式是默认；conform: false（或 null）是已弃用的 1.x 解析
function conform20() {
  const byDefault = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const legacy = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: false, pin: 'latest', onWarning: (w) => { if (w.code === 'DEPRECATED') { const opt: unknown = w.option; void opt } } })
  const off: ConformOff = null
  const alsoLegacy = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: off })
  void [byDefault, legacy, alsoLegacy]
}
void conform20

// 2.0: the texts the conformance mode resolves by (CONFORM_PROFILE, svc.conform.profile) / 一致模式依据的文本版本
async function conformProfile20() {
  const svc = await createTapeAPI({ rpcUrls: rpcUrlsFor(56) }).resolve('11.1013.tape')
  const p: 'tap10@1.1+tap11@draft' = CONFORM_PROFILE
  const seen: typeof CONFORM_PROFILE | undefined = svc.conform?.profile
  const asText: string | undefined = svc.conform?.profile
  const v: '1.1' | undefined = svc.conform?.version
  void [p, seen, asText, v, seen === CONFORM_PROFILE]
}
void conformProfile20

// @experimental 1.5: the conformance mode's messaging path / 一致模式的消息路径
async function conform15() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: 'tap10', sealStatusStore: new Map<string, unknown>() })
  const k = await api.chain.tapeSendKey('0x86DDaEF00401E3F10418398D67D7189fc458eA95')
  const key: string = k.staticPublic
  const sealed: boolean | undefined = k.tap10?.seal.factory
  const block: number | undefined = k.tap10?.pinned.number
  const basis: 'slot' | 'slot+logs' | undefined = k.tap10?.hub.basis
  const scan: Tap10UpgradedScan | undefined = k.tap10?.hub.upgraded
  const named: string[] = scan?.status === 'ok' ? scan.implementations : []
  const why: string | undefined = scan?.status === 'unavailable' ? scan.reason : undefined
  const from: number = TAP10_HUB_HISTORY[56].createdAt
  void [basis, named, why, from, TAP10_HUB_BOOT, TAP10_HUB_HISTORY[56].listed[0]]
  const rec = await api.chain.channelKeys('0x86DDaEF00401E3F10418398D67D7189fc458eA95')
  const accepted: boolean | undefined = rec.tap10?.implementations[0]?.accepted
  const beacon: string = TAP10_SEALS[56].circuitBeacon
  const max: bigint = TAP10_MAX_CHAIN_ID
  const ep: Uint8Array = tapesend.endpoint('0x86DDaEF00401E3F10418398D67D7189fc458eA95', 8453, { conform: 'tap10' })
  void tapesend.endpoint('0x86DDaEF00401E3F10418398D67D7189fc458eA95', 56, null)
  const id: string = tapesend.messageId({ chainId: 56, toChainId: 8453, hub: MAINNET.hub, to: '0x86DDaEF00401E3F10418398D67D7189fc458eA95', inboxIndex: 0, conform: 'tap10' })
  void [key, sealed, block, accepted, beacon, max, ep, id]
}
void conform15

// @experimental 1.5: input without chain information on every chain / 无链信息的输入在所有链上解析
async function conform15all() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: 'tap10', allChains: true })
  const s = await api.siteStatus('0x86DDaEF00401E3F10418398D67D7189fc458eA95')
  const chains: Array<{ chainId: number; status: string }> | undefined = s.chains
  const live: boolean | undefined = s.activation?.isLive
  try { await api.resolve('0x0565EA48CA41Ae559d8d491dbb0a9ec945DB551b#1') } catch (e) {
    if (e instanceof TapeAPIError && e.data?.status === 'ambiguous') { const c: unknown = e.data.candidates; void c }
  }
  const svc = await api.resolve('4246.0.tape')
  const seen: Array<{ chainId: number; status: string }> | undefined = svc.conform?.chains
  createTapeAPI({ allChains: null }); createTapeAPI({ allChains: false })
  void [chains, live, seen]
}
void conform15all

// @experimental 1.7: container agents, phase 0 (the whole @tapeapi/sdk/agent subpath) / 容器代理阶段 0
async function agent17() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const kit = createAgentKit(api, { nonces: new Map(), revocationFloor: new Map(), clock: () => 1789000000 })
  const m: Mandate = { principal: '0x86DDaEF00401E3F10418398D67D7189fc458eA95', agent: '0x19366c3c69FFEB3b286D9fA6cC5e616375BAafd3', agentKey: '0x' + '77'.repeat(20), mode: agentKit.MODE_PAY, taskHash: agentKit.taskHashOf({ kind: 'x' }), scope: [], feeToken: '0x' + '00'.repeat(20), feeCap: '0', notBefore: 1, expires: 2, nonce: 1n, subdelegate: false }
  const typed = mandateTypedData(56, MAINNET.hub, m, { task: { kind: 'x' } })
  const w: agentKit.WalletRequest = agentKit.forWallet(typed, { chainId: 56, hub: MAINNET.hub })
  const fileBytes: Uint8Array = agentKit.revocationFileBytes({ chainId: 56, revocation: { principal: m.principal, mandateHashes: [], revokedBefore: 0, issued: 1 }, sig: '0x' })
  const resolution: 'tap10' | 'client' | 'caller' = kit.resolution   // since 2.0.0: how the agent and providers are resolved
  void [w, fileBytes, resolution]
  const checked: MandateCheck = await kit.verifyMandate({ mandate: m, sig: '0x' }, { agentKey: m.agentKey, readSite: true })
  const none: 'none' = checked.enforcement
  const msgs: ThreadMessage[] = []
  const t: ThreadCheck = await kit.verifyTaskThread(msgs, { at: 1789000000 })
  const self: boolean = t.selfHire
  const pay = createPaymentKit(api, { tokenAllowed: () => false })
  const tx = await pay.transferToContainer({ name: '12.1013.tape', token: '0x' + 'b0'.repeat(20), amount: '1' })
  const lines: string[] = tx.summary
  const viaFee: string = pay.viaContainer({ from: '0x' + 'c1'.repeat(20), tx, value: '200000000000000' }).value
  const viaNoFee: string = pay.viaContainer({ from: '0x' + 'c1'.repeat(20), tx }).value
  const msg = await pay.readMessage({ recipient: '0x' + 'a6'.repeat(20), inboxIndex: 0 })
  const r: AttachmentCheck = await pay.verifyAttachment(msg, msg.attachments[0])
  const order = paymentOrder({ clock: () => 1 })
  order.recordTransfer({ recipient: '0x' + 'a6'.repeat(20), tx: '0x' + '12'.repeat(32) })
  const bytes: Uint8Array = encodeContent({ body: 'paid', attachments: [{ type: 'erc20', chainId: 56, token: '0x' + 'b0'.repeat(20), amount: '1', tx: '0x' + '12'.repeat(32) }] })
  const decoded = decodeContent(bytes)
  const member: AgentMember = validateAgentMember({ tasks: [{ kind: 'x', pricing: { mode: 'free' } }], mandates: { accepts: true } })
  void [typed, none, self, lines, viaFee, viaNoFee, r, decoded, member, agentKit.THREAD_KINDS]
}
void agent17

// @experimental phase 1 (internal, local chains only): the escrow-channel switch, the phase-1 payload and the holder's plan
// 阶段 1（内部，仅本地链）：escrow-channel 开关、阶段 1 载荷与持有人交易计划
async function agentPhase1() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const kit = createAgentKit(api, { clock: () => 1789000000, allowEscrows: ['0x' + 'e1'.repeat(20)] })
  const m: Mandate = { principal: '0x86DDaEF00401E3F10418398D67D7189fc458eA95', agent: '0x19366c3c69FFEB3b286D9fA6cC5e616375BAafd3', agentKey: '0x' + '77'.repeat(20), mode: agentKit.MODE_SPEND, taskHash: agentKit.taskHashOf({ kind: 'x' }), scope: [{ provider: '0x' + '5e'.repeat(20), token: '0x' + 'b0'.repeat(20), cap: '100000000' }], feeToken: '0x' + '00'.repeat(20), feeCap: '0', notBefore: 1, expires: 2, nonce: '1', subdelegate: false }
  const typed = mandateTypedData(56, MAINNET.hub, m, { enforcement: 'escrow-channel', decimals: { ['0x' + 'b0'.repeat(20)]: 8 } })
  const shown: string | undefined = typed.display?.amounts?.[0]?.display
  const w: agentKit.WalletRequest = agentKit.forWallet(typed, { chainId: 56, hub: MAINNET.hub, enforcement: 'escrow-channel', decimals: {} })
  const plain: MandateCheck = await kit.verifyMandate({ mandate: m, sig: '0x' })
  const r = await kit.verifyMandate({ mandate: m, sig: '0x' }, { enforcement: 'escrow-channel', fundingPath: 'holder' })
  const e: 'none' | 'escrow-channel' = r.enforcement
  if (r.phase === 1) { const s: agentKit.ChannelReading[] | undefined = r.scope; const ws: agentKit.AgentProblem[] = r.warnings; const b: 'channel' = r.bound; void [s, ws, b] }
  const t = await kit.verifyTaskThread([], { enforcement: 'escrow-channel' })
  const te: 'none' | 'escrow-channel' = t.enforcement
  const plan: agentKit.EscrowPlan = agentKit.escrowPlan(m, { chainId: 56, holder: '0x' + '11'.repeat(20), providers: [{ provider: '0x' + '5e'.repeat(20), escrow: '0x' + 'e1'.repeat(20), token: '0x' + 'b0'.repeat(20) }], allowEscrows: ['0x' + 'e1'.repeat(20)] })
  const first: string = plan.steps[0].tx.data
  const probs: agentKit.AgentProblem[] = agentKit.phase1Problems(agentKit.normalizeMandate(m))
  const warns: agentKit.AgentProblem[] = agentKit.phase1Warnings(agentKit.normalizeMandate(m)); void warns
  const live: boolean = agentKit.withdrawRequestLive(1789000000, 1789000001) && agentKit.WITHDRAW_COOLDOWN_S + agentKit.WITHDRAW_WINDOW_S > 0
  const withFee = await kit.verifyMandate({ mandate: m, sig: '0x' }, { enforcement: 'escrow-channel', fundingPath: 'container', feeDue: '5' })
  if (withFee.phase === 1 && withFee.fee) { const k: number | null = withFee.fee.agentKeySession; void k }
  void [live]
  // M3: the facts, the session history, the close-out and the read-back / M3：事实、会话历史、收尾与读回
  const path: agentKit.FundingPath = agentKit.DEFAULT_FUNDING_PATH
  const hist: agentKit.SessionHistory = agentKit.sessionHistory(plan.record)
  const p2: agentKit.EscrowPlan = agentKit.escrowPlan(m, { chainId: 56, path, holder: '0x' + '11'.repeat(20), currentHolder: '0x' + '11'.repeat(20), providers: [{ provider: '0x' + '5e'.repeat(20), escrow: null, token: null, escrowCode: true, session: 0, claimed: 0n, otherPath: { channel: '0', session: 0 } }], history: hist.entries(), hub: MAINNET.hub, now: 1 })
  const close: agentKit.CloseOutPlan = agentKit.closeOutPlan(m, { chainId: 56, holder: '0x' + '11'.repeat(20), now: 1, channels: [{ provider: '0x' + '5e'.repeat(20), escrow: '0x' + 'e1'.repeat(20), channel: '5', pending: null }] })
  const applied: agentKit.PlanApplied = agentKit.planApplied(plan, m, { allowances: [], channels: [{ provider: '0x' + '5e'.repeat(20), channel: '1', session: 2, claimed: '0' }] })
  const startAt: string | null | undefined = plan.record[0]?.claimedAtPlan
  const entry: agentKit.SessionEntry = agentKit.sessionEntry(plan.record[0])
  void [p2, close, applied, entry, agentKit.FUNDING_PATHS, agentKit.EXECUTE_FEE_SELECTOR]
  // M4: the spend limiter / M4：花费限额器
  const casStore: agentKit.SpendStore = { get: (k: string) => k, set: (_k: string, _v: string, o?: { ifSeq: number | null }) => o?.ifSeq !== 1 }
  const lim: agentKit.SpendLimiter = agentKit.createSpendLimiter({ store: casStore })
  const rec: agentKit.SpendRecord = await lim.start({ chainId: 56, check: r })
  const dec: agentKit.SpendDecision = agentKit.spendDecision(rec, { chainId: 56, provider: '0x' + '5e'.repeat(20), escrow: '0x' + 'e1'.repeat(20), consumer: '0x' + '11'.repeat(20), cumulative: 1n, price: '1', now: 1 })
  const decListed: agentKit.SpendDecision = agentKit.spendDecision(rec, { chainId: 56, provider: '0x' + '5e'.repeat(20), escrow: '0x' + 'e1'.repeat(20), consumer: '0x' + '11'.repeat(20), cumulative: 1n, price: '1', now: 1, listedPrice: 0n })
  void decListed
  if (!dec.ok) { const why: string = dec.refused; void why }
  const lp: agentKit.LimitedPayer = lim.payer({ chainId: 56, payer: api.payer({ consumer: '0x' + '11'.repeat(20), sessionKey: '0x' + '77'.repeat(32) }) })
  const seq: number = rec.seq
  // the per-call ceiling: one amount, one per provider, or the default / 单次上限：一个数、按 provider，或默认值
  const lp2: agentKit.LimitedPayer = lim.payer({ chainId: 56, payer: api.payer({ consumer: '0x' + '11'.repeat(20), sessionKey: '0x' + '77'.repeat(32) }), maxPrice: { ['0x' + '5e'.repeat(20)]: 10n } })
  const pct: 10 = agentKit.SPEND_DEFAULT_CALL_PRICE_PERCENT
  // the key vault / 钥匙保险箱
  const vault: agentKit.KeyVault = agentKit.passphraseKeyVault({ passphrase: 'correct horse battery staple' })
  const blob: string = await vault.seal(new Uint8Array(32), { context: agentKit.spendKeyContext(56, '0x' + '11'.repeat(20)) })
  const opened: Uint8Array = agentKit.keyVaultOpen(await agentKit.keyVaultKey('correct horse battery staple', agentKit.keyVaultParse(blob).salt), blob, { context: 'x' })
  void [opened, agentKit.KEY_VAULT_SCRYPT.N, agentKit.KEY_VAULT_PREFIX]
  // resuming after a restart / 重启后恢复
  const limR: agentKit.SpendLimiter = agentKit.createSpendLimiter({ store: casStore, vault })
  await limR.keepKey({ chainId: 56, agentKey: '0x' + '11'.repeat(20), secret: '0x' + '77'.repeat(32) })
  const resumed = await limR.resume({ chainId: 56, agentKey: '0x' + '11'.repeat(20), check: r })
  const sk: string = resumed.secret
  const rs = agentKit.spendResume(null, { chainId: 56, agentKey: '0x' + '11'.repeat(20), key: 'missing' })
  if (!rs.ok) { const why: string = rs.refused; void why }
  await limR.forgetKey({ chainId: 56, agentKey: '0x' + '11'.repeat(20) })
  void [sk, agentKit.SPEND_RESUME_REFUSALS]
  void [lp, lp2, pct, seq, agentKit.SPEND_REFUSALS, agentKit.spendRecheck(rec, r).stop]
  // M7: the spend statement and its reconciliation / M7：花费说明与对账
  const stmt: agentKit.SpendStatementEntry[] = agentKit.spendStatement(rec, r)
  const se = agentKit.spendEvidence(stmt, { mandate: m, calls: [{ provider: '0x' + '5e'.repeat(20), method: 'read', ok: true }], readings: r.phase === 1 ? r.scope ?? null : null, prices: { ['0x' + '5e'.repeat(20)]: { read: '10' } } })
  const rc: 'equal' | 'above' | 'below' | null | undefined = se.items[0]?.reconciled
  const evc: agentKit.EvidenceCheck = await kit.verifyEvidence({ receipts: [], receiptsHash: '0x' + '00'.repeat(32), spend: stmt }, { mandate: m, enforcement: 'escrow-channel', scope: r.phase === 1 ? r.scope : undefined })
  const spendWarn: agentKit.AgentProblem[] | undefined = evc.spend?.warnings
  void [rc, spendWarn, agentKit.SPEND_EVIDENCE_PROBLEMS, agentKit.SPEND_EVIDENCE_WARNINGS]
  const kp = await kit.holderPlan(m, { holder: '0x' + '11'.repeat(20), path: 'container', history: hist.entries(), maxExecuteFee: 200000000000000n })
  const feeAll: string | undefined = kp.fees?.total
  const fee: string | null | undefined = kp.facts.executeFee
  const kc = await kit.closeOut(m, { holder: '0x' + '11'.repeat(20), escrows: { ['0x' + '5e'.repeat(20)]: '0x' + 'e1'.repeat(20) }, history: kp.record, fullRequest: true })
  const scan: agentKit.InheritedSessionScan = await kit.inheritedSessions(m, { path: 'container', history: hist.entries(), fromBlock: 1 })
  const scanned = await kit.holderPlan(m, { holder: '0x' + '11'.repeat(20), path: 'container', history: hist.entries(), maxExecuteFee: 1n, sessionScan: { fromBlock: 1, refuse: false } })
  void scan.sessions; void scanned.sessionScan
  const kstep: agentKit.CloseOutNext = await kit.closeOutStep(m, { holder: '0x' + '11'.repeat(20), history: kp.record, state: null })
  const kstep2 = await kit.closeOutStep(m, { holder: '0x' + '11'.repeat(20), history: kp.record, state: kstep.state, resendAfterS: 60 })
  void kstep2.waitUntil; void kc.sendNow; void kc.sendLater
  const pureNext: agentKit.CloseOutNext = agentKit.closeOutNext(m, { chainId: 56, holder: '0x' + '11'.repeat(20), now: 1, channels: [{ provider: '0x' + '5e'.repeat(20), escrow: '0x' + 'e1'.repeat(20), channel: '5', pending: null }], state: null })
  void pureNext.phase
  // @ts-expect-error closeOutStep needs state (null to begin)
  void kit.closeOutStep(m, { holder: '0x' + '11'.repeat(20), history: [] }).catch(() => null)
  const replaced: { amount: string; requestedAt: number } | undefined = kc.items[0]?.replaces
  const bal: string | number | bigint | undefined = kp.facts.holderBalance
  const ka = await kit.afterPlan(kp, m)
  const logs: agentKit.SessionEntry[] = await kit.sessionLogs({ escrow: '0x' + 'e1'.repeat(20), consumer: '0x' + '11'.repeat(20), fromBlock: 1, toBlock: 2 })
  // review p1m3 recheck 3: whether a history was given at all / 是否给了历史
  const checkedHistory: boolean = kp.checked.history && kc.checked.history && close.checked.history
  const recordBlock: number | null | undefined = kp.record[0]?.block
  const ks = await kit.holderPlan(m, { holder: '0x' + '11'.repeat(20), history: [], signed: { mandate: m, sig: '0x' + '11'.repeat(65) } })
  const kSigner: string | null | undefined = ks.facts.signer
  const checkedSigner: boolean = ks.checked.signer
  void [kSigner, checkedSigner, agentKit.escrowPlan(m, { chainId: 56, holder: '0x' + '11'.repeat(20), providers: [], signer: null })]
  const pinned: agentKit.EscrowPlan = agentKit.escrowPlan(m, { chainId: 56, holder: '0x' + '11'.repeat(20), providers: [], pinBlock: 1 })
  void [recordBlock, pinned]
  // @ts-expect-error the kit's holderPlan needs history ([] when the console has none)
  void kit.holderPlan(m, { holder: '0x' + '11'.repeat(20) }).catch(() => null)
  // @ts-expect-error the kit's closeOut too
  void kit.closeOut(m, { holder: '0x' + '11'.repeat(20) }).catch(() => null)
  void [fee, kc.pin.hash, ka.ok, logs, checkedHistory]
  void [shown, w, plain, e, te, first, probs, agentKit.ENFORCEMENT_ESCROW_CHANNEL, agentKit.MANDATE_ESCROW_CHANNEL_WARNING, agentKit.MAX_SESSION_S, agentKit.ESCROW_PLAN_PATHS]
}
void agentPhase1

// @experimental USD pricing (TAP draft "Payment Vouchers", TAPs#52): the SDK namespace, the client options, the server options.
import { usdPricing } from '@tapeapi/sdk'
import { memoryQuoteStore, type QuoteStore } from '@tapeapi/server'
export async function usdPricingSample(): Promise<void> {
  const c = usdPricing.convertUsd({ priceUSD: '0.01', rate: '0.0004', priceBEM: '100' })
  const charge: bigint = c.charge
  const up = usdPricing.validateUsdPricing({ methods: [], usdPricing: {} }, { usdTokens: null })
  const q = usdPricing.validateQuote({ rate: '1', asOf: 1, validUntil: 2 }, { maxQuoteS: 120, ts: 1 })
  const rec = usdPricing.chargeRecord({ consumer: '0x' + '11'.repeat(20), cumulative: 1n, amount: 1n })
  const api = createTapeAPI({ usdPricing: { toleranceBps: 100, approve: async ({ charge: x }) => x < 10n ** 10n }, settlementFacts: { amountPaid: async () => 0n } })
  const store: QuoteStore = memoryQuoteStore()
  await store.put(q, '0x' + '22'.repeat(20))
  void [charge, up?.maxQuoteS, rec.amount.amount, api, usdPricing.BAD_VOUCHER_REASONS[0], sig.recoverVoucherSigner]
}

// 1.8.1: TAPI-26 / TAPI-27 version 2 labels (tape-channel/, tape-group/), opt-in; the default from 2.0. Both sides pass the same.
// 1.8.1：TAPI-26 / TAPI-27 第 2 版标签（tape-channel/、tape-group/），可选；2.0 起为默认。双方传同样的值。
async function labelsV2(): Promise<void> {
  const labels: channel.Labels = 'v2'
  const a = generateIdentity(), b = generateIdentity()
  const { invite, pending } = createInvite({ self: { container: MAINNET.hub, staticSecret: a.x25519.secretKey }, peer: { container: MAINNET.factory, staticPublic: b.x25519.publicKey }, labels })
  const acc = acceptInvite({ self: { container: MAINNET.factory, staticSecret: b.x25519.secretKey }, peer: { container: MAINNET.hub, staticPublic: a.x25519.publicKey }, invite, labels })
  const listen = channel.roomsFor(pending.cid, { labels: pending.labels })
  const inbox: string = channel.inboxRoom(MAINNET.factory, 56, { labels })
  const wire: Uint8Array = channel.sealInvite(invite, { to: b.x25519.publicKey, labels })
  const v: 'v1' | 'v2' = acc.session.labels
  const me = generateIdentity()
  const created = await group.createGroup({ self: { container: MAINNET.hub }, identity: me, members: [], labels })
  const snap: group.GroupSnapshot = created.group.snapshot()
  const v3: group.GroupSnapshotLabelsV2 = { ...snap, v: 3, labels: 'v2', format: 1 }
  const v1snap: group.GroupSnapshotV1 = { v: 1, gid: snap.gid, owner: snap.owner, epoch: snap.epoch, role: 'owner', labels: 'v1' }
  const resumed = await group.resumeGroup({ self: { container: MAINNET.hub }, identity: me, snapshot: snap, labels })
  const room: string = group.groupRoom(created.group.gid, { labels: created.group.labels })
  const member: group.GroupHandle = group.joinGroup({ self: { container: MAINNET.factory }, identity: me, invite: group.openGroupInvite(wire, { self: {}, labels }), ownerKeys: {}, labels })
  const api = createTapeAPI({})
  const found: GroupInviteCheck = await checkGroupInvites({ self: { container: MAINNET.factory }, identity: me, relayClients: [{ api, service: await api.resolve('12.1013.tape') }], labels })
  // 2.0: v2 is the default; 'v1' (deprecated) still type-checks for channels and groups with 1.x peers
  // 2.0：默认 v2；'v1'（已弃用）对与 1.x 对端的通道和群仍可通过类型检查
  const dflt = createInvite({ self: { container: MAINNET.hub, staticSecret: a.x25519.secretKey }, peer: { container: MAINNET.factory, staticPublic: b.x25519.publicKey } })
  const old = createInvite({ self: { container: MAINNET.hub, staticSecret: a.x25519.secretKey }, peer: { container: MAINNET.factory, staticPublic: b.x25519.publicKey }, labels: 'v1' })
  const oldInbox: string = channel.inboxRoom(MAINNET.factory, 56, { labels: 'v1' })
  void [listen.toInitiator, inbox, v, snap.labels, resumed.group.labels, room, member.labels, found.room, v3, v1snap, dflt.pending.labels, old.pending.labels, oldInbox]
}
void labelsV2

// @experimental (internal, draft TAPs #54): evidence-backed reviews between containers / 评价记录（实验，内部）
async function reviews54() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const kit = createReviewKit(api, { clock: () => 1789000000, eip1271: true })
  const reviewer = reviews.endpointId(56, '0x86DDaEF00401E3F10418398D67D7189fc458eA95')
  const id: string = reviews.reviewRequestId('0x86DDaEF00401E3F10418398D67D7189fc458eA95')
  const { review, text } = makeReview({ reviewer, reviewee: { chainId: 8453, container: '0x19366c3c69FFEB3b286D9fA6cC5e616375BAafd3' }, score: 5, text: { body: 'fast', tags: ['fast'] }, issued: 1 })
  const record: ReviewRecord = { review, sig: signReview(review, '0x' + '11'.repeat(32)), text }
  const typed = reviews.reviewTypedData(review, { revieweeName: '12.1013.tape', text })
  const r: ReviewResult = await kit.verifyReview(record)
  const offline: ReviewResult = await reviews.checkReview(record, { holders: {} }, { now: 1 })
  const file = await kit.readReviewFile('0x86DDaEF00401E3F10418398D67D7189fc458eA95', { reviewee: review.reviewee })
  const sent = await kit.readReviewMessages({ chainId: 8453, container: '0x19366c3c69FFEB3b286D9fA6cC5e616375BAafd3' }, { chainId: 56, limit: 10 })
  const s: ReviewSummary = summarizeReviews([...file.items, ...sent.items, { record, result: r }])
  const bytes: Uint8Array = reviews.reviewFileBytes([record])
  const content: Uint8Array = reviews.reviewMessageContent(record, { body: 'a review' })
  const level: 0 | 1 | 2 = offline.level
  const wallet = sent.items[0]?.carriage?.walletDiffersFromHolder
  void [id, typed.primaryType, s.level1.scores, bytes, content, level, wallet, reviews.REVIEW_PROBLEMS, reviews.REVIEWS_KEY]
}
void reviews54

// @experimental: visitor grants between apps; a prototype, not a TAP / 访客授权（实验性原型）
async function interopGrants() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const chain = interop.chainReadsFromApi(api, { chainId: 56 })
  const m: VisitorGrant = await interop.prepareGrant({ chain, user: '0x' + '3a'.repeat(20), callerName: '12.7.tape', callerKey: '0x' + '4b'.repeat(20), audience: '0x' + '5e'.repeat(20), audienceName: '13.7.tape', methods: ['history'], maxCalls: 5, now: 1789000000, lang: 'zh' })
  const { payload } = interop.grantForWallet(interop.grantTypedData(56, MAINNET.hub, m), { chainId: 56, hub: MAINNET.hub, callerName: '12.7.tape', audienceName: '13.7.tape' })
  const g = interop.withGrant(fetch)
  const signed: SignedGrant = { chainId: 56, hub: MAINNET.hub, message: m, userSig: '0x', callerKeyPk: '0x' + '4b'.repeat(32) }
  const svc = await api.resolve('13.7.tape')
  const r = await g.call(api, svc, 'history', {}, signed)
  const used: number = r.grant.used
  const store = interop.memoryGrantStore()
  const methods = interop.grantMethods({ history: async () => ({}) }, { chainId: 56, hub: MAINNET.hub, name: '13.7.tape', store, chain })
  const bounded = interop.grantMethods({ history: async () => ({}) }, { chainId: 56, hub: MAINNET.hub, name: '13.7.tape', store, chain, timeoutMs: interop.GRANT_HANDLER_TIMEOUT_MS, perGrantWindow: { calls: 10, windowS: 60 } })
  const wait: number = store.take('grant:0x:0x', 10, 60)
  const reason: GrantReason | null = interop.grantReasonOf(new Error('x'))
  const limited: GrantReason = 'rate-limited'
  void [payload.primaryType, used, methods, bounded, wait, reason, limited, interop.grantHashOf(56, MAINNET.hub, m)]
}
void interopGrants

// @experimental: `tapeapi connect` as data and text (the card, client settings for the declared formats) / 实验性
async function connectS1() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: 'tap10' })
  const report: ConnectReport = await connectReport('42.1013.tape', { api, tool: 'all', port: 8790 })
  const text: string = renderConnect(report, { lang: 'zh', color: false, next: report.exitCode ? 'tapeapi doctor 42.1013.tape' : null })
  const s: Snippet[] = snippetsFor(report.ok ? { ai: { endpoints: report.service?.endpoints ?? [] } } : null, { target: '42.1013.tape', tool: 'claude-code' })
  void [text, s.map((x) => [x.via, x.verifies, x.title.zh]), NOTES.receipt.en, SNIPPET_TOOLS.codex, FORMAT_NAMES.length]
}
void connectS1

// @experimental: `tapeapi connect` for an MCP tool service (TAPI-20 §3.8) / 实验性：MCP 工具服务
async function connectMcp() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: 'tap10' })
  const report: ConnectReport = await connectReport('42.1013.tape', { api, tool: 'claude-desktop', version: '2.1.0' })
  const kind: 'ai' | 'mcp' | null = report.kind
  const m = report.service?.mcp
  const s: Snippet[] = m ? mcpSnippetsFor({ mcp: m }, { target: '42.1013.tape', version: '2.1.0', tool: 'claude-code' }) : []
  void [kind, report.service?.tools?.length, s.map((x) => [x.via === 'stdio', x.format]), MCP_NOTES.tools.zh, MCP_SNIPPET_TOOLS.length]
}
void connectMcp

// @experimental prototype: enforcement 'x402-batch' (x402 batch-settlement channels) / 实验原型
async function x402Batch(kit: ReturnType<typeof createAgentKit>, m: Mandate) {
  const r = await kit.verifyMandate({ mandate: m, sig: '0x' }, { enforcement: 'x402-batch', x402: { terms: { ['0x' + '5e'.repeat(20)]: { receiverAuthorizer: '0x' + '15'.repeat(20), token: agentKit.X402_SETTLEMENT, withdrawDelay: 3600 } }, maxWithdrawDelayS: 172800 } })
  const e: 'none' | 'x402-batch' | 'escrow-channel' = r.enforcement
  const ids = r.phase === 1 ? r.scope.map((s) => s.channelId) : []
  const payer: agentKit.X402Payer = agentKit.x402Payer({ chainId: 56, consumer: '0x' + '70'.repeat(20), sessionKey: '0x' + '11'.repeat(32), terms: {} })
  const lim = agentKit.createSpendLimiter()
  const limited = lim.payer({ chainId: 56, payer })
  const acc = agentKit.x402Acceptance({ chainId: 56, container: '0x' + '5e'.repeat(20), receiverAuthorizer: '0x' + '15'.repeat(20), token: '0x' + 'b0'.repeat(20), withdrawDelay: 3600, read: async () => '0x' })
  const p: Provider = createProvider({ manifest: {}, signerKey: '0x' + '22'.repeat(32), methods: {}, enforcement: acc })
  const tx = agentKit.x402Tx.approvePermit2('0x' + 'b0'.repeat(20))
  void [e, ids, limited.reserve, p, tx.data, agentKit.X402_EOA_ONLY, agentKit.enforcementBackend('x402-batch')?.name]
}
void x402Batch

// @experimental (3.0 candidate) policy circuits: the Policy Circuit Gate TAP draft (TAPs #84, not merged) / 实验性：策略电路
async function policyCircuits(api: TapeAPI, rpc: Rpc, file: Uint8Array, binding: PolicyBinding, sig: `0x${string}`, tables: PolicyTables) {
  const c = policyCircuit.loadPolicyCircuit(file, { declaredStateful: true })
  const req = { amount: '1000000000000000', asset: '0x' + 'aa'.repeat(20), counterparty: '0x' + '11'.repeat(20), kind: 1, ts: 1793008800n }
  const e = policyCircuit.evaluatePolicyRequest(c, req, tables, c.zeroState())
  const r: PolicyBindingResult = policyCircuit.checkPolicyBinding(56, binding, sig, tables, { now: 1793008800, policyFile: file, binder: '0x' + '7b'.repeat(20) })
  const ladder: true | false | null | 'conditional' = r.enforceable
  const binder = policyCircuit.policyBinderFromApi(api, { rpc, chainId: 56 })
  const r2 = await policyCircuit.verifyPolicyBinding(56, binding, sig, tables, { now: 1793008800, policyFile: file, binder })
  const gate = await policyCircuit.createPolicyGate({ chainId: 56, binding, sig, tables, policyFile: file, binder, revocations: () => [], store: policyCircuit.memoryPolicyTraceStore() })
  const d: PolicyGateDecision = await gate.admit({ amount: '1', asset: req.asset, counterparty: req.counterparty, kind: 1 })
  const td = policyCircuit.policyBindingTypedData(56, { netlistHash: c.netlistHash, ...policyCircuit.policySubject.account('0x' + '0c'.repeat(20)), tables })
  void [e.verdict, e.newState, ladder, r2.eip1271, d.verdict === 'allow', td.bindingHash, gate.status().open, policyCircuit.POLICY_REASONS[1], policyCircuit.policyRequestWord(req, tables).length]
}
void policyCircuits
// @tapeapi/passport (3.0 candidate, experimental): resolve, replay, the registration file, the card, §10 (conditional).
async function passportSample() {
  const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
  const pin = await api.rpc!.tap10Block({ maxLag: 400 })
  const n: string | null = await api.chain.processorNumber('0x' + '50'.repeat(20), { at: pin })
  const r: PassportResult = await passport.resolvePassport({ name: '4246.0.tape' }, { api, logs: { urls: ['https://a.example/', 'https://b.example/'], fromBlock: 0 }, recordSnapshot: true })
  const s: PassportState = r.state
  const snap: PassportSnapshot | undefined = r.snapshot
  const again = snap ? await passport.resolveFromSnapshot(snap) : r
  const f = passport.buildRegistrationFile({ agentId: 1n, processor: '0x' + '50'.repeat(20), tokenId: 4246n, container: '0x' + '86'.repeat(20), name: '4246.0.tape', gatewayDomain: 'gateway.example', listing: { issued: 1799999000, sig: '0x' + '00'.repeat(65) } })
  const ok: boolean = passport.checkRegistrationFile(f.bytes, { agentId: 1n }).ok
  const plan = await passport.preparePassportRegistration({ api, agentId: '1', name: '4246.0.tape' })
  const td: ListingTypedData = passport.listingTypedData({ agentId: 1n, container: '0x' + '86'.repeat(20), issued: 1799999000 })
  const ls = passport.checkListingSignature({ agentId: 1n, container: '0x' + '86'.repeat(20), issued: 1799999000, sig: { r: '0x' + '11'.repeat(32), s: '0x' + '22'.repeat(32), yParity: 1 }, owner: '0x' + '19'.repeat(20) })
  const signed = await passport.preparePassportRegistration({ api, agentId: '1', name: '4246.0.tape', listing: { issued: td.message.issued, sig: passport.listingSignatureHex('0x' + '00'.repeat(65)) } })
  const branch: 'ecdsa' | 'eip1271' | undefined = signed.listing?.branch ?? r.listing?.branch
  const card = passport.agentCardFromPassport({ result: r, manifest: {}, manifestSha256: '0x' + '00'.repeat(32), a2aEndpoints: [] })
  const key = passport.decodePassportKey(passport.encodePassportKey(56, '0x' + '50'.repeat(20), 4246n))
  const fb: FeedbackSummary = await summariseFeedback(passport.snapshotReads(snap!), r, { clientAddresses: ['0x' + '11'.repeat(20)] })
  const fp = feedbackParams({ review: { reviewer: '0x', reviewee: '0x', kind: 1, score: 5, subject: '0x', evidenceHash: '0x', textHash: '0x', issued: 1 } }, 1, '1.0.tape', 'gateway.example', 1)
  void [n, s, again.display.en, again.draft.head, ok, plan.status, plan.status === 'sign' && plan.listing?.digest, ls.ok, branch, passport.LISTING_TYPEHASH, passport.listingSteps('4246.0.tape')[0]?.en, plan.steps?.[0]?.zh, card.card, key.tokenId, fb.computed, fp.tag2, FEEDBACK_DRAFT.pr, passport.DRAFT.vectorsSha256, passport.checkDelegationProposal(0, 1, true, true).ok]
}
void passportSample

// 3.2 candidate: @tapeapi/verify 0.1.0, and the SDK's re-exports are the same declarations' values.
// 3.2 候选：@tapeapi/verify 0.1.0；SDK 转发的是同一批值。
function verifySample(): void {
  const d: VerifyDelegation = { container: '0x' + '11'.repeat(20), signer: '0x' + '22'.repeat(20), expires: 1800000000n }
  const dom: VerifyDomain = verify.delegationDomain(56, '0x' + '33'.repeat(20))
  const digest: Uint8Array = verify.delegationDigest(56, dom.verifyingContract, d)
  const who: string = verify.recoverAddress(digest, '0x' + '00'.repeat(65))
  const c: string = verify.canonicalJSON({ a: 1 })
  const e: verify.TapeAPIError = new verify.TapeAPIError('X')
  const same: typeof sig.recoverAddress = verify.recoverAddress
  const h: string = verify.responseBodyHash({ ok: true })
  void [who, c, e.code, same, h, verify.RESPONSE_DIGEST_PREFIX, verify.MANIFEST_CONTENT_FIELD, verify.toHex(verify.keccak256('x')), verify.DELEGATION_TYPEHASH]
}
void verifySample

// 3.3: the payment implementations the three implicit payment paths take / 3.3：三条隐式付款路径接受的付款实现
import { escrowPlan, closeOutPlan, closeOutNext } from '@tapeapi/sdk/agent'
export function paymentInjectionSample(api: ReturnType<typeof createTapeAPI>): void {
  createTapeAPI({ payment: { usdPricing } })
  createAgentKit(api, { payment: { escrowPlan, closeOutPlan, closeOutNext } })
  createAgentKit(api, { payment: { closeOutNext } })
  createReviewKit(api, { payment: { createPaymentKit } })
}
