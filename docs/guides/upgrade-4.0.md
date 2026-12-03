# Upgrading from 3.x to 4.0

This page describes 4.0.0. Where something is still open after 4.0.0, the page says so (see [Not decided yet](#not-decided-yet)).

**4.0 removes no export.** Every name, option, subpath and command you use from `@tapeapi/sdk` in 3.x works in 4.0
from the same import. The payment code, the payment names, `./agent`, the root's `usdPricing` and the command-line
tools stay in `@tapeapi/sdk`; the command-line tools are not split into a separate package. An earlier draft of this
page (the 3.3 candidate) said 4.0 would move the payment code and the command-line tools out of the SDK and remove two
options. That plan was withdrawn on 2026-11-17.

**4.0 has one theme: verify first, then pay.** Verification and payment stay in the same `@tapeapi/sdk`, and
nothing is removed. The verification side works with no payment code: the offline verification package
`@tapeapi/verify`, the review kit and `call()`. When you pay, the payment side is in the same package. The order is how
the pieces are meant to be used, not a check the SDK enforces. Paid calls (TAPI-22) stay experimental: the escrow
contract is **not audited and not deployed**.

What 4.0 adds is listed under [What 4.0 adds](#what-40-adds): the offline verification package `@tapeapi/verify`, the
`@tapeapi/pay` entry, the review kit and `call()` working with no payment code, and the `payment` option.

## Check your project

- **`tapeapi-doctor --upgrade-4.0 [dir]`** (or `tapeapi doctor --upgrade-4.0 [dir]`) reads the source of a project (the
  current directory by default) and lists only what 4.0 changes, with a link to its section here. A payment import or
  a `tapeapi-*` command is not a finding, because both stay. It reads files only: no network, and it changes no file.
  It skips `node_modules`, dot-directories other than `.github`, and symbolic links. It reads text, not a parsed
  program, so a comment can make a finding and a name passed through a variable is missed. Exit status: 0 nothing
  found, 1 findings, 2 a usage mistake. `--json` prints the findings as JSON.
- **Deprecation notices.** A notice is one line on stderr, once per process per kind, starting with
  `[tapeapi] DEPRECATED`. Notices never change stdout, a return value or any JSON the SDK writes. Set
  `TAPEAPI_NO_DEPRECATION=1` to turn them all off (it also keeps the `conform: false` warning off the console; an
  `onWarning` you pass still receives it). The three 3.3 notices that told you to pass payment code
  (`review-payment-kit`, `usd-pricing`, `agent-kit-plans`) are withdrawn: the paths they warned about stay.

## Every name stays in 4.0

Each name in this section works in 4.0 as it does in 3.x, from the same import. Nothing here needs a change.

### Payment names

The payment names stay in `@tapeapi/sdk/agent`, and the namespace `usdPricing` stays on the SDK root. `@tapeapi/pay`
re-exports each of them, the same objects (`===` holds, and an error is still the SDK's `TapeAPIError`), as another
name for the same entry. Import from whichever you like; both work in 4.0. `@tapeapi/pay` 0.1.0 is first released
in 4.0.0, on GitHub only (not npm).

```js
// 3.x and 4.0: both work, the same objects
import { createPaymentKit, createSpendLimiter } from '@tapeapi/sdk/agent'
import { usdPricing } from '@tapeapi/sdk'
import { createPaymentKit as sameKit, usdPricing as samePricing } from '@tapeapi/pay'
```

The names, by the file that holds them. Each one is still available in 4.0 from `@tapeapi/sdk/agent`, and from
`@tapeapi/pay`.

- **The payment kit and the spend limiter** (`agent-pay.js`, 44 names): `createPaymentKit`, `paymentOrder`,
  `encodeContent`, `decodeContent`, `checkAssetAttachment`, `describeTx`, `SENT_TOPIC`, `TRANSFER_TOPIC`,
  `ATTACHMENT_STALE_S`, `ATTACHMENT_CROWDED`, `MAX_ATTACHMENTS`, `INBOX_PAGE_MAX`, `PENDING_WINDOW_BLOCKS`,
  `ATTACHMENT_RESULTS`, `TRANSFER_SELECTOR`, `EXECUTE_SELECTOR`, `escrowPlan`, `ESCROW_PLAN_PATHS`, `MAX_SESSION_S`,
  `closeOutPlan`, `planApplied`, `sessionHistory`, `sessionEntry`, `EXECUTE_FEE_SELECTOR`, `closeOutNext`,
  `closeOutSent`, `CLOSE_OUT_STATE_VERSION`, `CLOSE_OUT_RESEND_S`, `CLOSE_OUT_STAGES`, `createSpendLimiter`,
  `spendDecision`, `spendRecheck`, `spendPin`, `spendRecord`, `SPEND_REFUSALS`, `SPEND_STOPS`, `SPEND_RECORD_VERSION`,
  `SPEND_DEFAULT_CALL_PRICE_PERCENT`, `spendResume`, `SPEND_RESUME_REFUSALS`, `spendStatement`, `spendEvidence`,
  `SPEND_EVIDENCE_PROBLEMS`, `SPEND_EVIDENCE_WARNINGS`.
- **The key vault** (`agent-vault.js`, 13 names): `passphraseKeyVault`, `keyVaultKey`, `keyVaultSeal`, `keyVaultOpen`,
  `keyVaultParse`, `keyVaultAad`, `spendKeyContext`, `KEY_VAULT_VERSION`, `KEY_VAULT_SCRYPT`, `KEY_VAULT_SALT_BYTES`,
  `KEY_VAULT_NONCE_BYTES`, `KEY_VAULT_MIN_PASSPHRASE`, `KEY_VAULT_PREFIX`.
- **The enforcement backends** (`enforcement.js`, 2 names): `ENFORCEMENTS`, `enforcementBackend`.
- **The x402 batch-settlement prototype** (`x402-batch.js`, 23 names): `ENFORCEMENT_X402_BATCH`, `X402_SETTLEMENT`,
  `X402_PERMIT2_COLLECTOR`, `PERMIT2`, `X402_SPEC_COMMIT`, `X402_MIN_WITHDRAW_DELAY_S`, `X402_MAX_WITHDRAW_DELAY_S`,
  `X402_DEFAULT_MAX_WITHDRAW_DELAY_S`, `X402_DEFAULT_SESSION_S`, `X402_EOA_ONLY`, `x402ChannelConfig`,
  `x402ChannelId`, `x402VoucherDigest`, `x402ClaimBatchDigest`, `permit2DomainSeparator`, `x402DepositDigest`,
  `x402Tx`, `x402ChannelState`, `x402CheckPayer`, `x402Terms`, `x402VoucherSigner`, `x402Payer`, `x402Acceptance`.
- **The US dollar prices** (the SDK root): the namespace `usdPricing`, the same object as `@tapeapi/pay`'s.

### The `conform: false` option

`conform: false` (and `conform: null`) is the 1.x resolution, deprecated since 2.0 and kept through all of 3.x. In
4.0.0 it stays, with the type `ConformOff` and the `--no-conform` flags of `tapeapi-doctor`, `tapeapi-mcp` and
`tapeapi-verify` (decided 2026-11-17). It stays deprecated: its warning, the one 2.0 added
(`[tapeapi] DEPRECATED: conform: false is the 1.x resolution …`), keeps its text, "removal no earlier than 4.0", which
holds either way. To move off it now, leave `conform` out (the TAP-10 resolution, the default since 2.0).

| 3.x | 4.0.0 |
|---|---|
| `createTapeAPI({ conform: false })`, `conform: null` | Still accepted, with the same warning |
| `ConformOff` (type) | Unchanged |
| `--no-conform` | Unchanged |

A client made with `dev: true` reads the 1.x way and is not deprecated: if you passed `dev: true, conform: false`, you
can drop `conform: false` and nothing changes.

### The `labels: 'v1'` option

`labels: 'v1'` selects the TAPI-26/27 version 1 labels (`TAP-26/…`, `TAP-27/…`) of channels and groups, deprecated
since 2.0. In 4.0.0 it stays, and the type `Labels` stays `'v1' | 'v2'` (decided 2026-11-17). New
channels and groups should use `'v2'`, the default since 2.0; `'v1'` is for opening a channel or restoring a group made
under v1, since a group keeps its labels for life.

| 3.x | 4.0.0 |
|---|---|
| `{ labels: 'v1' }` on any channel or group function (`createInvite`, `createGroup`, `inboxRoom`, `openFromInbox`, …) | Still accepted |
| `Labels` (type) `'v1' \| 'v2'` | Unchanged |

Both sides of a channel and every member of a group must use the same version. Passing `'v1'` (or using a v1 channel
or group) writes the `labels-v1` notice.

### Command-line tools

The four commands of the SDK's `bin` field stay in `@tapeapi/sdk`, in 3.x and in 4.0; there is no separate CLI package.
Scripts and CI files that run them need no change.

| 3.x | 4.0 |
|---|---|
| `tapeapi` | `@tapeapi/sdk`, unchanged |
| `tapeapi-doctor` | `@tapeapi/sdk`, unchanged |
| `tapeapi-mcp` | `@tapeapi/sdk`, unchanged |
| `tapeapi-verify` | `@tapeapi/sdk`, unchanged |

## The `payment` option

Three SDK functions take a `payment` option (added in 3.3; the same object can serve all three). It is optional, and
stays optional in 4.0. Without it each function works as it did in 3.2, with no notice.

### The review kit, `createReviewKit`

`readReviewMessages` reads the TapeSend inbox: the inbox count and pages, each message's payload, its finality and
the sending wallet. These are strict reads of the chain; nothing is signed, sent or paid. The review kit makes them with
the SDK core's own inbox reader, so it needs no payment code and writes no notice. Nothing to change:

```js
import { createReviewKit } from '@tapeapi/sdk/review'
const reviews = createReviewKit(api)
```

`payment.createPaymentKit` is still accepted. With it, the inbox is read through the kit it builds, with the same
results.

### The agent kit, `createAgentKit`

`holderPlan`, `closeOut` and `closeOutStep` build the holder's unsigned transactions with the escrow plans. Without
`payment.escrowPlan`, `payment.closeOutPlan` and `payment.closeOutNext` the agent kit uses the SDK's own, as it always
has, and writes no notice. A plan you pass is used instead of the SDK's. Nothing to change:

```js
import { createAgentKit } from '@tapeapi/sdk/agent'
const kit = createAgentKit(api)
```

### US dollar prices in `call()`

A method priced in US dollars (a manifest with `usdPricing`) is priced with the checks of the draft: the manifest
member, the conversion, the quote, the reference rate read at one pinned block, and the charge record. They are pure
functions, constants and strict reads of the chain, and the SDK core has its own (the same objects as the root's
`usdPricing` namespace), so the client needs no payment code and writes no notice. Methods priced in tokens never touch
them. Nothing to change:

```js
import { createTapeAPI } from '@tapeapi/sdk'
const api = createTapeAPI()
```

`payment.usdPricing` is still accepted, and `api.forChain()` passes it on. Results are the same with and without it.

## What 4.0 adds

- **`@tapeapi/verify`** (experimental, 0.x), the offline verification package: canonical JSON, the hex and ABI helpers
  a digest needs, and the verification side of the signatures, with no network and no `node:` module, so the same
  files run in Node and in a browser (see [Offline verification](verify.md)). It is an extra package, not a removal:
  the SDK depends on it and its `canon`, `abi` and `sig` entries re-export the same functions, and `TapeAPIError` is
  one class for both.
- **`@tapeapi/pay`**, another entry for the payment names: it only re-exports them from the SDK, the same objects (see
  [Payment names](#payment-names)).
- **The review kit and `call()` need no payment code**: the inbox reader and the US dollar quotes they use are part of
  the SDK core (see [The `payment` option](#the-payment-option)).
- **The `payment` option** of `createReviewKit`, `createAgentKit` and `createTapeAPI`, for passing your own
  implementation; optional.

## Node 24

4.0 needs Node.js 24 or later; 3.x needs 22 or later. This was decided on 2026-11-17, and it is the one
thing in 4.0 that stops working for some users: Node 22 is no longer supported. Every package's `engines` says
`"node": ">=24"`. As in 3.0, nothing checks the version at run time, so an install on an older Node only warns (unless
npm's `engine-strict` is on). Browsers, Deno, Bun and Cloudflare Workers do not read `engines`. If your own
`package.json` sets `engines.node` to something that admits a Node below 24, the doctor lists it. There is no option
for this one: to stay on Node 22, stay on 3.x.

## Not decided yet

- What a local chain, a fork or a test chain whose addresses TAP-10 does not list should use in the long run (today
  `conform: false` or `dev: true`).
- How a v1 group is carried over to v2, and whether the v1 vectors in `spec/vectors/` stay.
- Whether the `./connect` subpath of `@tapeapi/sdk` stays.

## Support windows

4.0.0 was released on 2026-12-03, earlier than the "no earlier than 2027-05-07" written before (decided 2026-12-03: release when ready). "3 months after 4.0" would then end 3.x on 2027-03-03, before 1.x and 2.x, so 3.x keeps the date the earlier promise gave at the least: security fixes until 2027-08-07 (3 months after 2027-05-07). 2.x until 2027-05-06
and 1.x until 2027-04-12 stay as promised. Code written to the 3.x docs keeps working in every 3.x release. The full
policy is in [SECURITY.md](../../SECURITY.md).
