[中文](README.md) | English

<p align="center"><a href="https://github.com/BruceLanLan/tapeapi/releases/tag/v4.0.0"><img src=".github/assets/readme-4.0-en.png" width="100%" alt="TapeAPI 4.0, released 2026-12-03: verify first, then pay. 1. New @tapeapi/verify: who signed, offline. 2. The SDK reads the chain: is the delegation in force, is the signer the holder. 3. New @tapeapi/pay: experimental and frozen; the escrow is not audited and not deployed; nothing is charged."></a></p>

# TapeAPI

**TapeAPI is the signed API layer of [TapeOut](https://tapeout.net): it reads the service behind a `.tape` name from BNB Chain, calls it, and checks on your own machine that the answer was signed by that service.**

> **Latest release: 4.0.0 (2026-12-03).** Published only as a [GitHub Release](https://github.com/BruceLanLan/tapeapi/releases/tag/v4.0.0), not on npm. The one breaking change is the Node.js 24 floor; code written for 3.0 keeps working.

[![CI](https://github.com/BruceLanLan/tapeapi/actions/workflows/ci.yml/badge.svg)](https://github.com/BruceLanLan/tapeapi/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Spec: CC0-1.0](https://img.shields.io/badge/spec-CC0--1.0-lightgrey.svg)](LICENSE-SPEC)
[![Docs](https://img.shields.io/badge/docs-tapeapi.fun-blue.svg)](https://tapeapi.fun/docs/)
[![Playground](https://img.shields.io/badge/try-playground-orange.svg)](https://tapeapi.fun/playground/)
[![Status](https://img.shields.io/badge/status-tapeapi.fun%2Fstatus-green.svg)](https://tapeapi.fun/status/)

[中文说明](README.md) · [Website](https://tapeapi.fun) · [Docs](https://tapeapi.fun/docs/) · [Guides](docs/guides/) · [Specifications](spec/) · [Examples](examples/) · [Changelog](CHANGELOG.md) · [Roadmap](docs/ROADMAP.md) · [Upgrading to 2.0](docs/guides/upgrade-2.0.md) · [Upgrading to 3.0](docs/guides/upgrade-3.0.md) · [Upgrading to 4.0](docs/guides/upgrade-4.0.md)

## New in 4.0: verify first, then pay

4.0 has one theme: verify first, then pay. Nothing is removed: every import, option and command of 3.0.0 works in 4.0.0 with the same results. The one breaking change is the Node.js 24 floor. [Upgrading to 4.0](docs/guides/upgrade-4.0.md)

- **`@tapeapi/verify` 0.1.0** (experimental): the offline verification core (canonical JSON, the digests, signer recovery) as a package of its own that runs in a browser as it is, with no network and no chain reads. The SDK depends on it and re-exports the same functions. It says only who signed; whether a delegation is still current is a chain read, which the SDK makes. [Offline verification](docs/guides/verify.md)
- **Any implementation, in any language, can check itself:** `tapeapi-conform-run` in `vectors/` (run from a checkout, Node.js 24 only; the vectors package is not in the Release) sends the test vectors to your program line by line and compares every result; an independent Python implementation, `spec/vectors/verify.py`, agreed on all 2,019 checks before 4.0.0 was released. Agreeing with every vector does not make an implementation safe. [Implementing](vectors/IMPLEMENTING.md)
- **`@tapeapi/pay` 0.1.0** (experimental, frozen): another entry for the SDK's payment names that only re-exports them; the code stays in the SDK and every name is the SDK's own object; no new payment features. The escrow contract is still **not audited and not deployed**, and nothing is charged today; TapeAPI takes no contribution or fee (see [Fees](#fees)).
- **Also in 4.0.0:** a strict read asks again when a node is a few blocks behind the pinned block; `tapeapi-mcp` lists two read-only checks, `inspect` and `passport`; `@tapeapi/passport` 0.2.0 and the holder's listing signature in the [console](https://tapeapi.fun/console/); the [passport lookup page](https://tapeapi.fun/passport/). [CHANGELOG](CHANGELOG.md)
- **Install from the GitHub Release.** Nothing is on npm; install `@tapeapi/verify`'s tarball together with the SDK's (see [Try it](#try-it)).

## Run it

This runs on mainnet today. No wallet, no key, no cost (you need git, Node.js 24 or later, and a macOS or Linux shell):

```bash
git clone https://github.com/BruceLanLan/tapeapi.git && cd tapeapi && npm ci --no-audit --no-fund
cat > try.mjs <<'EOF'
import { createTapeAPI, rpcUrlsFor } from '@tapeapi/sdk'
const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })     // public BNB Chain nodes of 3 operators
const service = await api.resolve('11.1013.tape')           // our public service, read from the chain at one pinned block
const { result, verified } = await api.call(service, 'bnbUsd', {})
console.log(result.bnbUsd, verified)                        // true: the signature matches the key delegated on chain
EOF
node try.mjs
```

What it printed on our machine (2026-12-06 06:46 UTC, Node.js 26.0.0):

```text
437.096988619984344125 true
```

The first value is the BNB price in USDT from the PancakeSwap V2 WBNB/USDT pair at the pinned block; `true` means the signature checked out. It reads the chain from 3 public nodes, so it took 5 to 25 seconds when we measured it; when one node is rate-limited (`429`) or behind, it stops with `RPC_UNAVAILABLE`, and running it again a little later is enough; if it keeps happening, add a node of your own to `rpcUrls`. There is no `@tapeapi` organisation on npm yet, so `npm install @tapeapi/sdk` fails with a 404 today; that is why this runs from a checkout. To install from the GitHub release instead, see [Try it](#try-it).

**Not on mainnet yet:** a service that publishes an `ai` endpoint (to watch an AI receipt verify end to end, run `node examples/relay-trial/trial.mjs` in the checkout above: local, no cost); any known CONFIRMED Agent Passport; paid calls (the escrow contract is **not audited and not deployed**).

## Start here

| You are | First step | Guide |
|---|---|---|
| **Just looking to see it run** | The snippet above; to install nothing, the [playground](https://tapeapi.fun/playground/) runs the SDK in your browser | [Public API](docs/guides/public-api.md) |
| **Checking for yourself, or writing an implementation in another language** | Check signatures offline with `@tapeapi/verify` (runs in a browser as it is, no network, no chain read); in a checkout, run `node vectors/bin/tapeapi-conform-run.js -- <your program>` against the test vectors | [Offline verification](docs/guides/verify.md) · [Implementing](vectors/IMPLEMENTING.md) |
| **Calling an AI service, checking receipts** | No mainnet service publishes an `ai` endpoint today, so start with the local trial above; with a real provider, use `tapeapi-verify <provider name>` (Claude Code and Codex can point at it) or `createVerifyingFetch` in your code | [Call a service](docs/guides/consume.md) · [Try it](#try-it) |
| **Running an AI service** (new-api, a gateway, your own models) | Run `docker compose up` in [`examples/new-api-sidecar`](examples/new-api-sidecar/), publish your price table in the [holder console](https://tapeapi.fun/console/), point your users' base URL at the sidecar, then run `tapeapi-doctor <your name>` | [For AI providers](docs/guides/ai-providers.md) |
| **An MCP server author** | Run the [signing proxy](examples/mcp-proxy/) in front of your server, then publish the manifest with the console | [Tape out your MCP server](docs/guides/mcp.md#tape-out-your-own-mcp-server) |
| **A Claude, Cursor or other MCP user** | Add `https://api.tapeapi.fun/mcp` as a connector | [MCP](docs/guides/mcp.md) |
| **A TapeOut circuit holder** | Open your circuit's container and activate its name, then generate a service key, sign the delegation and publish the manifest in the console | [Run a service](docs/guides/provide.md) |
| **Building or hiring an agent** (experimental) | Check it before it calls: `npx tapeapi passport <name>` (after the two installs below this table) resolves its Agent Passport, read-only, with exit status 0 only for CONFIRMED (no CONFIRMED passport is known on mainnet yet); `tapeapi receipts statement` sums what its receipts claim to have cost | [Agent Passport](docs/guides/passport.md) · [Policy circuits](docs/guides/policy-circuit.md) · [Reconcile](docs/guides/reconcile.md) |
| **An app developer** | Check AI receipts with `createVerifyingFetch`; start channels and groups from [`examples/group-chat`](examples/group-chat/) | [Channels](docs/guides/channels.md) · [Groups](docs/guides/groups.md) |
| **Hiring an agent for a container, or building one** (experimental) | Run `node examples/agent-service/hire.mjs` from a checkout and read what each step asks a wallet to sign | [Container agents](docs/guides/container-agents.md) |
| **Upgrading from 3.x, 2.x or 1.x** | 4.0's one breaking change is the Node.js 24 floor; 3.0 has five breaking changes ([below](#upgrading)); from 1.x also search your code for `conform`, `labels`, the top-level `TapeAPIError` aliases and `CHANNEL_INVALID`, and add `conform: false` where you use your own addresses or a local chain | [Upgrading to 4.0](docs/guides/upgrade-4.0.md) · [Upgrading to 3.0](docs/guides/upgrade-3.0.md) · [Upgrading to 2.0](docs/guides/upgrade-2.0.md) |

**Agent Passport, from an empty directory:** install the SDK, then the passport package of the same release, then run the command.

```bash
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-passport-0.2.0.tgz
npx tapeapi passport 4246.0.tape    # a TapeOut name (an example); exit status 0 only for CONFIRMED
```

## What it is

TapeAPI is the signed API layer of [TapeOut](https://tapeout.net). Put a sidecar in front of your OpenAI- or Anthropic-compatible API and every answer comes with a receipt anyone can check; your users keep their official SDKs and change only the base URL. The same on-chain identity and signatures also cover MCP tools and end-to-end encrypted channels and groups, on BNB Chain, X Layer and Base. 3.0 adds four things you can re-check on your own machine: **identity** (Agent Passport), **tools** (MCP tool definitions pinned on chain), **accounts** (receipts, reconcile, a spend statement, a local budget) and **rules** (policy circuits). 4.0 has the theme "verify first, then pay": a signature can be checked offline with `@tapeapi/verify` alone (no network, no chain read; whether a delegation is still current is a chain read, the SDK's job), and an implementation in any language can check itself against the test vectors; the payment side stays experimental, the escrow contract is **not audited and not deployed**, and nothing is charged today.

## Status

> **The latest release is 4.0.0.** Everything live today is free. **Stable:** everything not marked `@experimental` or `@internal`; code written to the 3.0 docs keeps working in 4.0.0 on Node.js 24 or later (the Node.js 24 floor is 4.0's one breaking change) and in every 3.x release. **Experimental, outside the compatibility promise:** the 0.x packages (`@tapeapi/verify` 0.1.0, `@tapeapi/pay` 0.1.0, `@tapeapi/interop` 0.1.1, `@tapeapi/passport` 0.2.0, `@tapeapi/policy-circuit` 0.1.1), `@tapeapi/sdk/agent`, `@tapeapi/sdk/review`, and paid calls (TAPI-22), which are not deployed: the escrow contract is **not audited and not deployed**. **Support:** security fixes for 3.x until 2027-08-07, 2.x until 2027-05-06, 1.x until 2027-04-12, the 0.x packages none (fixes only in a new 0.x release). Nothing here has had a third-party audit. **Security note:** on 1.0.0 to 1.4.0, streamed AI receipt verification could, under particular chunking, report a truncated or content-injected stream as verified; it was fixed in 1.5.0 ([release notes](https://github.com/BruceLanLan/tapeapi/releases/tag/v1.5.0)).

## New in 3.0

3.0 has one theme: before you let an agent call, check it yourself. The new pieces are experimental and outside the compatibility promise; what 2.x did, 3.0 still does, except the five changes under "Upgrading" below. The live services answer as 2.5.0 does, except for the version number.

- **Agent Passport** (`tapeapi passport <name>` and `@tapeapi/passport` 0.2.0, released with 4.0.0; 3.0.0 carried 0.1.0). Read-only: one wallet holds both an ERC-8004 identity and a TapeOut circuit, and the holder published the link. Every read is at one pinned block and the nodes of at least two operators must agree; the answer is one state word (`CONFIRMED`, `BROKEN`, `UNAVAILABLE`, ...) with a named reason, and reads that do not agree give "unknown", never a guess. It follows the open draft [TAPs #83](https://github.com/TapeOutProtocol/TAPs/pull/83) (submitted, in review, not merged); the package (0.2.0) follows the text at head `cbf4e03`, and each result carries the head it was read against. *Limits:* a passport says nothing about the code an agent runs or whether it is honest, and no CONFIRMED passport is known on mainnet yet. [Agent Passport](docs/guides/passport.md)
- **Policy circuits** (`@tapeapi/policy-circuit` 0.1.0). The principal writes a spending rule as a small circuit, fixed by its hash and bound to an account by signature; the other side re-runs the request on its own machine, and the gatekeeper's `admit()` denies whenever it cannot tell (no circuit, wrong hash, expired or revoked binding, new holder, revocations unreadable). It follows the open draft [TAPs #84](https://github.com/TapeOutProtocol/TAPs/pull/84) at head `0b73174` (submitted, now a draft PR, not merged). *Limits:* it is an off-chain check that binds only the parties that run it, deploys nothing and sends no transaction. [Policy circuits](docs/guides/policy-circuit.md)
- **Spend statement and local budget.** `tapeapi receipts statement` sums what the receipts claim by service, model and UTC day, next to your limits; a client-side budget refuses a call that would go over a limit before it is sent. Both build on the signed receipts and `tapeapi reconcile` of 2.x, whose formats do not change. *Limits:* a receipt proves only what its signer said, and nothing signs the statement. [Reconcile](docs/guides/reconcile.md)
- **Also experimental in 3.0:** visitor grants between container apps (`@tapeapi/interop` 0.1.0, a prototype with no TAP behind it, [TAPI-28](spec/TAPI-28.md)); an x402 batch-settlement backend for bounded agents (`enforcement: 'x402-batch'`, off by default, payers that are ordinary wallets only, never run on mainnet); a receipt-reference proposal (`ai.receiptRef`, off by default). Every paid call now checks the escrow's token first and is refused with an unsigned 503 when it cannot. The escrow contract is still **not audited and not deployed**. [CHANGELOG](CHANGELOG.md)

Submitting a TAP draft is not adoption: #83 and #84 are submitted, not merged.

### Upgrading

Five breaking changes: Node.js 22 or later; `createAIProxy` refuses undeclared formats by default; `createMcpProxy` refuses browser origins you did not list; `tapeapi-verify` is strict by default; the MCP proxy negotiates the upstream's version by default. Each but the first has an option that keeps the 2.x behaviour. [Upgrading to 3.0](docs/guides/upgrade-3.0.md)

## How it fits together

```mermaid
flowchart LR
    client["Client<br/>official SDK, Claude Code, Codex"]
    sidecar["Signing sidecar or MCP proxy<br/>(you run it)"]
    upstream["Your API or MCP server"]
    chain[("On chain: BNB Chain, X Layer, Base<br/>identity, manifest, price table, signer delegation")]
    client -- "request" --> sidecar
    sidecar -- "same bytes" --> upstream
    sidecar -- "answer + signed receipt" --> client
    sidecar -. "published once by the holder" .-> chain
    client -. "verify against" .-> chain
```

| Layer | What it is | Spec |
|---|---|---|
| **Identity** | A TapeOut circuit's ERC-6551 container. Whoever holds the circuit owns the service; transfer the circuit and the service moves with it. Resolved as TAP-10 and TAP-11 §2 say. | [TAPI-20](spec/TAPI-20.md), [TAP-11](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-11.md) (Draft) |
| **Manifest** | `.well-known/tapeapi.json` in the container's on-chain site: endpoints, methods, the AI price table, the hash of MCP tool definitions, the signing key and the holder's delegation of it. | [TAPI-20](spec/TAPI-20.md) |
| **Signed answers and receipts** | Every answer is signed and bound to its request; AI calls get a usage receipt. | [TAPI-21](spec/TAPI-21.md), [TAP-13](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-13.md) (Draft) |
| **Channels and groups** | End-to-end encrypted, over a relay or ChannelBus; the carrier sees ciphertext only. | [TAPI-26 v2](spec/TAPI-26-v2.md), [TAPI-27 v2](spec/TAPI-27-v2.md) |

## What a receipt proves, and what it does not

A receipt proves **who answered** (a key the circuit's holder delegated on chain), **to exactly which request bytes**, **with exactly which answer** (its exact bytes; for a stream, the data of its events, read by a fixed rule), and **what usage and price were claimed**, priced from the table on chain.

It does **not prove which model actually ran**: a provider could label a cheaper model's answer as a dearer one. What the signature adds is accountability. A receipt cannot be disowned, so anyone running the [spot-check probe](examples/spot-check/) and publishing the results leaves evidence. A receipt proves only what the signer said.

## Try it

**A signed answer.** The public service `11.1013.tape` answers eight free, block-pinned reads of BNB Chain:

```bash
curl -s https://api.tapeapi.fun/tapeapi/v1/bnbUsd -H 'content-type: application/json' -d '{"id":"1","params":{}}'
```

curl shows the signed envelope but checks nothing. The SDK checks it.

**Install from the GitHub release.** There is no `@tapeapi` organisation on npm yet, so installing by name fails with a 404; install the SDK from the release's package instead (Node.js 24 or later). The addresses below name the release this README ships with:

```bash
npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz
```

Once it is installed, the `try.mjs` from the top runs in that directory as it is. The server package (`@tapeapi/server`: providers, the AI sidecar, the MCP proxy) depends on this SDK, which is not on npm either, so installed alone it fails with a 404: install both in one command, `npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-server-4.0.0.tgz`.

**Claude Code and Codex** cannot read receipts themselves. Run the local verifying proxy and point them at it. No mainnet service publishes an `ai` endpoint today, so `42.1013.tape` below is only an example name, to be replaced with an AI provider's name once there is one:

```bash
# Terminal 1 (it keeps running). 42.1013.tape is an example name: put your AI provider's TapeOut name here
npx -y --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz --package=https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-sdk-4.0.0.tgz tapeapi-verify 42.1013.tape
```

```bash
# Terminal 2, macOS or Linux
ANTHROPIC_BASE_URL=http://127.0.0.1:8790 claude
OPENAI_BASE_URL=http://127.0.0.1:8790/v1 codex             # Codex (or base_url in config.toml)
```

```powershell
# Terminal 2, Windows PowerShell
$env:ANTHROPIC_BASE_URL="http://127.0.0.1:8790"; claude
$env:OPENAI_BASE_URL="http://127.0.0.1:8790/v1"; codex
```

`tapeapi-verify` prints a `resolution:` line saying which resolution it used; `--no-conform` gives the 1.x one. Run as written, `tapeapi-verify 42.1013.tape` stops: the name is an example and no service is published under it. To watch a receipt verify end to end without any provider, run the local trial (no key, no circuit, no cost) from a checkout of this repository, after installing its dependencies once at its root:

```bash
git clone https://github.com/BruceLanLan/tapeapi.git && cd tapeapi
npm ci --no-audit --no-fund
node examples/relay-trial/trial.mjs
```

Running an AI service yourself? Start at [From zero to live](docs/guides/ai-providers.md#from-zero-to-live); the provider's check, `tapeapi-doctor` (experimental), ships in the same release package.

**MCP.** The same eight reads are tools at `https://api.tapeapi.fun/mcp`, with a signed receipt on every result:

```bash
claude mcp add --transport http tapeapi https://api.tapeapi.fun/mcp
```

No install at all: the [playground](https://tapeapi.fun/playground/) runs the SDK in your browser.

<details>
<summary>More ways to try it: resolution failures, a local chain, AI receipts in the OpenAI SDK</summary>

When a resolution fails, `e.data.status` says why, in the TAPs' own words:

```js
try {
  await api.resolve('11.1013.tape')
} catch (e) {
  if (e.data?.status === 'not-opened' || e.data?.status === 'unpaid') { /* the provider's to fix: do not retry */ }
  else if (e.data?.status === 'unavailable') { /* a node did not answer or disagreed: retry */ }
  else throw e
}
```

**A local service, a local chain or your own deployment.** Development mode needs no option beyond `dev`; a chain that is not a TapeOut chain TAP-10 lists needs `conform: false`, or `createTapeAPI()` stops with `INVALID_ARGUMENT`:

```js
const dev = createTapeAPI({ dev: true })                 // a local http:// service without an on-chain manifest
const local = createTapeAPI({                            // an anvil chain with your own TapeOut contracts
  rpcUrls: ['http://127.0.0.1:8545'], allowSingleNode: true, allowHttp: true,
  chainId: 31337, hub: HUB, factory: FACTORY, siteRegistry: SITE_REGISTRY,
  conform: false,                                        // the 1.x resolution; deprecated, kept through 3.x and 4.0
})
```

**AI receipts.** Plug `createVerifyingFetch` into the official OpenAI SDK (`npm install openai`; the Anthropic SDK takes a `fetch` too). Replace `42.1013.tape` with the provider's TapeOut name:

```js
import OpenAI from 'openai'
import { createTapeAPI, rpcUrlsFor, ai } from '@tapeapi/sdk'

const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
const service = await api.resolve('42.1013.tape')        // the AI provider's name (an example)
const { baseUrl } = service.manifest.ai.endpoints.find((e) => e.format === 'openai-chat')
const client = new OpenAI({
  baseURL: baseUrl,                                      // the address the provider published on chain
  apiKey: process.env.API_KEY,                           // your key with that provider, as before
  fetch: ai.createVerifyingFetch({ api, service }),      // checks every receipt; a bad one throws
})
const r = await client.chat.completions.create({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: 'Hello' }] })
console.log(r.choices[0].message.content)
```

No outside provider has published a price table on chain yet, so this was run against the reference sidecar in [`examples/ai-proxy`](examples/ai-proxy/) (local dev mode); with a real provider only the name changes.

</details>

## Live services and commitments

- **Live, free, no sign-up:** the public service `api.tapeapi.fun` (8 methods), its MCP endpoint, the public relay `relay.tapeapi.fun` (`relaySend`, `relayHandshake`, `relayRecv`), [ChannelBus](https://bscscan.com/address/0x486110c35d9b90a9d6D85c8063A065f9e7b6b707), and the website's [console](https://tapeapi.fun/console/), [receipt checker](https://tapeapi.fun/verify/), [playground](https://tapeapi.fun/playground/) and [status page](https://tapeapi.fun/status/).
- **Available, you run it:** the AI signing sidecar and the new-api package, the MCP signing proxy, `tapeapi-verify`, `tapeapi-mcp`, the spot-check probe, and one-call group delivery (`deliverGroupUpdate`) in the SDK.
- **Experimental, not deployed:** paid calls and the escrow ([TAPI-22](spec/TAPI-22.md), with prices in US dollars paid in BEM in §3.6), the service directory, and circuit-verified methods ([TAPI-25](spec/TAPI-25.md)).
- **Experimental, in the SDK:** container agents (`@tapeapi/sdk/agent`: phase 0 since 1.7, bounded agents since 2.0, local chains only) and reviews (`@tapeapi/sdk/review`, since 2.0), outside the compatibility promise.
- **What 4.0 promises (4.0.0, 2026-12-03):** code written to the 3.0 docs keeps working in 4.0.0 on Node.js 24 or later, with the same results; the one breaking change is the Node.js 24 floor. 4.0 removes no export; `conform: false` and `labels: 'v1'` stay (deprecated). Released on GitHub only, not on npm. Coming from 3.x: [Upgrading to 4.0](docs/guides/upgrade-4.0.md).
- **What 3.0 promises (3.0.0, 2026-11-06):** code written against the 3.0 docs keeps working in every 3.x release; everything is Stable except what is marked `@experimental` or `@internal`, and the three new packages (`@tapeapi/interop`, `@tapeapi/passport`, `@tapeapi/policy-circuit`, all 0.1.0) are outside the promise. 3.0 has five breaking changes, each but the Node.js 22 floor with an option that keeps the 2.x behaviour. No TAP tightening became the default in 3.0, and the rule stays: a loosening or a new status name in a 3.x minor release, a tightening first as an optional profile and the default in 4.0. `conform: false` stays (deprecated) through all of 3.x, removed no earlier than 4.0; `labels: 'v1'` stays (deprecated). 2.x receives security fixes for 6 months after 3.0.0, 1.x until 2027-04-12. Coming from 2.x: [Upgrading to 3.0](docs/guides/upgrade-3.0.md).
- **What we do not do:** host the sidecar for anyone (it sees your users' API keys, so you run it); issue a token; help anyone get around an upstream provider's bans or regional limits (TapeAPI is for providers working within their upstream's terms).
- **Chains:** BNB Chain (chainId 56) for everything, and the only chain the escrow design targets (not deployed). X Layer (196) and Base (8453) are read-only: identity, resolution, receipts and MCP checks. X Layer has only two independent RPC operators, and under the 2.0 default both must answer every strict read.
- **No third-party audit.** Tests: the JavaScript suite (`npm test`), the contract tests (`forge test`) and an
  independent Python implementation of every signature, hash and encoding (`python3 spec/vectors/verify.py`), all
  three run by CI on every push. Before the 4.0.0 release, on the public copy: `npm test`
  runs 2,871 JavaScript tests, 9 are skipped and the rest pass in CI (Node.js 24; on Node.js 26, 2 known failures); `verify.py` agrees on all 2,019 checks; `forge test` passes all 279.

## Specifications and TAP status

These are TapeAPI's own specifications, not TAPs. TapeOut publishes its standards as TAPs, numbered by its editors in [TapeOutProtocol/TAPs](https://github.com/TapeOutProtocol/TAPs) under TAP-01. We submitted fourteen TAP drafts for parts of them: eight on 2026-09-30 and 2026-10-01, two on the container-agent formats on 2026-10-04 and 2026-10-05, two on 2026-10-08 (payment vouchers, reviews), and two on 2026-10-13 (escrow channels, bounded agents). Nine are merged as Drafts (TAP-11, TAP-13 to TAP-19, and TAP-21; merging is not adoption) and of the other five, one is submitted (in review): #52; three are submitted, now draft PRs: #54, #59 and #60; and #49 is closed. One more draft, an Information draft, #61 (a privacy map), is closed. Editors review the format, not the merits (TAP-01 §4), so a merge into Draft is not adoption. TAPI-20 to TAPI-27 (with the version 2 of TAPI-26 and TAPI-27) remain the basis of the compatibility promise.

| Our spec | Draft (pull request) | Status, as of 2026-12-03 |
|---|---|---|
| TAPI-20 (core: §3.1 to §3.4, §3.6, §3.10) | Service identity and manifest, [#8](https://github.com/TapeOutProtocol/TAPs/pull/8) | Merged on 2026-10-01 as [TAP-11](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-11.md), Draft. The 2.0 default resolves as its §2 says |
| TAPI-21 | Signed responses, [#10](https://github.com/TapeOutProtocol/TAPs/pull/10) | Merged on 2026-10-04 as [TAP-13](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-13.md), Draft |
| TAPI-26 (v2) | Private channels, [#12](https://github.com/TapeOutProtocol/TAPs/pull/12) | Merged on 2026-11-03 as [TAP-14](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-14.md), Draft (merging is not adoption); uses the `tape-channel/` labels the editors asked for, the 2.0 default |
| TAPI-20 §3.8, TAPI-21 | MCP tool binding, [#16](https://github.com/TapeOutProtocol/TAPs/pull/16) | Merged on 2026-11-03 as [TAP-15](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-15.md), Draft (merging is not adoption); the drafts it requires (TAP-11, TAP-13) are merged as Drafts too |
| TAPI-23 | Attested reads from independent services, [#18](https://github.com/TapeOutProtocol/TAPs/pull/18) | Merged on 2026-11-03 as [TAP-16](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-16.md), Draft (merging is not adoption); the drafts it requires (TAP-11, TAP-13) are merged as Drafts too |
| TAPI-27 (v2, format 1 only) | Private groups, [#20](https://github.com/TapeOutProtocol/TAPs/pull/20) | Merged on 2026-11-10 as [TAP-19](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-19.md), Draft (merging is not adoption); uses the `tape-group/` labels the editors asked for, the 2.0 default |
| TAPI-20 §3.9, TAPI-21 §3.5 | AI usage receipts, [#26](https://github.com/TapeOutProtocol/TAPs/pull/26) | Merged on 2026-11-03 as [TAP-17](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-17.md), Draft (merging is not adoption); revised after the editors' answers in #25 |
| TAPI-20 §3.2 (proof mode, informative) | Proof-verified reads, [#28](https://github.com/TapeOutProtocol/TAPs/pull/28) | Merged on 2026-11-10 as [TAP-21](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-21.md), Draft (merging is not adoption) |
| Container agent mandates and task messages, phase 0 (no TAPI spec) | [#47](https://github.com/TapeOutProtocol/TAPs/pull/47) | Merged on 2026-11-03 as [TAP-18](https://github.com/TapeOutProtocol/TAPs/blob/main/TAPs/TAP-18.md), Draft (merging is not adoption) |
| The agent member of the service manifest (the listing part of #41) | [#49](https://github.com/TapeOutProtocol/TAPs/pull/49) | Closed |
| TAPI-22 §3.1, §3.2, §3.6 | Payment vouchers: prices in US dollars, settled in BEM, [#52](https://github.com/TapeOutProtocol/TAPs/pull/52) | Submitted (in review) |
| No TAPI spec (`@tapeapi/sdk/review`) | Evidence-backed reviews between containers, [#54](https://github.com/TapeOutProtocol/TAPs/pull/54) | Submitted, now a draft PR |
| TAPI-22 §3.3 to §3.5 (the escrow interface) | Escrow channels for paying container services (Standards), [#59](https://github.com/TapeOutProtocol/TAPs/pull/59) | Submitted, now a draft PR |
| Container agents, phase 1: bounded agents (no TAPI spec) | Container agent mandates enforced by escrow channels, phase 1, [#60](https://github.com/TapeOutProtocol/TAPs/pull/60) | Submitted, now a draft PR |
| No TAPI spec (an Information draft) | Privacy map for container sites, messages and services (Information), [#61](https://github.com/TapeOutProtocol/TAPs/pull/61) | Closed |
| Edits to TAP-11 | Security note on `verifyingContract` [#35](https://github.com/TapeOutProtocol/TAPs/pull/35) and Chinese translation [#36](https://github.com/TapeOutProtocol/TAPs/pull/36); dropping the `TAP-26/` label mention [#51](https://github.com/TapeOutProtocol/TAPs/pull/51); two sentences on `priceBEM` as a per-call upper bound and the escrow's chain [#53](https://github.com/TapeOutProtocol/TAPs/pull/53); the reference implementation brought up to date, with a mainnet vector that ends in `resolved` [#55](https://github.com/TapeOutProtocol/TAPs/pull/55) | #35 and #36 merged on 2026-10-04; #51, #53 and #55 merged on 2026-11-03 |
| Edits to TAP-13 | Wording on reserved names, [#46](https://github.com/TapeOutProtocol/TAPs/pull/46); an outdated sentence in the reference implementation section [#56](https://github.com/TapeOutProtocol/TAPs/pull/56) | #46 merged on 2026-10-05; #56 merged on 2026-11-03 |
| Further edits to TAP-11, TAP-13, TAP-14, TAP-15, TAP-16, TAP-17 and TAP-18 | Thirteen small wording and rule edits, [#89](https://github.com/TapeOutProtocol/TAPs/pull/89) to [#101](https://github.com/TapeOutProtocol/TAPs/pull/101) | Submitted, now draft PRs |

Not counted above: four later drafts related to 3.0, none merged. Agent passports, [#83](https://github.com/TapeOutProtocol/TAPs/pull/83), submitted (in review), followed by the experimental `@tapeapi/passport`; the policy circuit gate, [#84](https://github.com/TapeOutProtocol/TAPs/pull/84), submitted, now a draft PR, followed by the experimental `@tapeapi/policy-circuit`; circuit jobs, [#85](https://github.com/TapeOutProtocol/TAPs/pull/85), submitted, now a draft PR, described in a guide only; and visitor grants for container service calls, [#77](https://github.com/TapeOutProtocol/TAPs/pull/77), submitted, now a draft PR. `@tapeapi/passport` 0.2.0 follows the text of #83 at head `cbf4e03` (0.1.0, in the 3.0.0 release, followed `cae25e6`). The experimental `@tapeapi/interop` implements our own [TAPI-28](spec/TAPI-28.md), which is not a TAP, rather than #77.

TAPI-22 (other than §3.1 to §3.6), TAPI-24 and TAPI-25 have not been submitted. The drafts that got numbers on 2026-11-03 (TAP-14 to TAP-18) and on 2026-11-10 (TAP-19, TAP-21) are named by number above; the others are named by pull request until the editors number them.

| Spec | Title | Status |
|---|---|---|
| [TAPI-1](spec/TAPI-1.md) | TapeAPI's document process and statuses, with Stable (vN) | Draft |
| [TAPI-20](spec/TAPI-20.md) | Service identity and manifest, with the AI price table and multi-chain names | Stable (v1); §3.5 Experimental |
| [TAPI-21](spec/TAPI-21.md) | Signed response envelope, with AI usage receipts | Stable (v1) |
| [TAPI-22](spec/TAPI-22.md) | Metered payment: vouchers and escrow; custody assets (§3.5, BEM first) and prices in US dollars paid in BEM (§3.6) | Experimental |
| [TAPI-23](spec/TAPI-23.md) | Attested read, cross-checked by independent providers | Stable (v1) |
| [TAPI-24](spec/TAPI-24.md) | Intent RFQ | Withdrawn |
| [TAPI-25](spec/TAPI-25.md) | Circuit-verified methods | Experimental |
| [TAPI-26 v2](spec/TAPI-26-v2.md) | Private channels between containers, `tape-channel/` labels | Stable (v2), the SDK's default since 2.0 |
| [TAPI-27 v2](spec/TAPI-27-v2.md) | Private groups of up to 32 containers (up to 128 in the experimental format 2), `tape-group/` labels | Stable (v2), the SDK's default since 2.0 |
| [TAPI-26](spec/TAPI-26.md), [TAPI-27](spec/TAPI-27.md) | Version 1 of the two: the same, with the frozen `TAP-26/…` and `TAP-27/…` labels | Stable (v1); `labels: 'v1'` in 2.x (deprecated) |

The specs are bilingual; English is authoritative. **TAPI-1 and TAPI-20 to TAPI-27 are TapeAPI's own document names, not TAP numbers.** Frozen constants that contain an old name, such as the `TAP-26/…` and `TAP-27/…` labels of version 1, never change; version 1 stays Stable (v1) and is not withdrawn earlier than 12 months after version 2 became Stable (TAPI-1 §4.1).

## Older releases

What 2.0 introduced and promised, kept here in full. The 3.0 upgrade guide covers moving from 2.x.

<details>
<summary>New in 2.0: standards by default</summary>

### New in 2.0

2.0 has one theme: what we submitted to TapeOut's official TAP process, and what TapeOut itself specifies, is what the SDK does when you pass nothing, with one known exception (below). Every breaking change, with what to write instead, is in [Upgrading from 1.x to 2.0](docs/guides/upgrade-2.0.md); the wire formats and frozen constants of TAPI-20 to TAPI-27 do not change, so a 2.0 client verifies every 1.x manifest, delegation, signed response and receipt. Pass no options and `createTapeAPI()` resolves a service the way TapeOut's official TAPs say: TAP-10 v1.1 §3 to §7 and TAP-11 §2, every read at one pinned block, strict agreement of the nodes on the chain and the owner, and a named status instead of a quiet success when a name was never opened (`not-opened`), is not activated or its payment has run out (`unpaid`), or TapeOut's site store or payment contract runs an implementation the SDK does not list (`store-changed`). TAP-11 and TAP-13 are drafts we wrote and submitted; the editors merged both into the official repository as **Drafts**, and a merge into Draft is not adoption. TAP-10 and TAP-11 are Drafts, so the default follows their text by one rule: a loosening or a new status name in a 2.x minor release, a tightening first as an optional profile and the default in 3.0. The 1.x behaviour is one option away, `conform: false` (deprecated, kept through all of 3.x, removed no earlier than 4.0). One known exception: without `allChains`, a processor contract#ID is refused; see [Upgrading to 2.0](docs/guides/upgrade-2.0.md). Also in 2.0: private channels and groups use the `tape-channel/` and `tape-group/` labels the TAPs editors asked for.

#### Standards by default

```js
import { createTapeAPI, rpcUrlsFor } from '@tapeapi/sdk'

// 2.0: TAP-10 / TAP-11 §2 resolution, exactly what conform: 'tap10' did in 1.x
const api = createTapeAPI({ rpcUrls: rpcUrlsFor(56) })
// 2.0: the 1.x resolution, request for request (deprecated; kept through all of 3.x; one onWarning when the client is made)
const legacy = createTapeAPI({ rpcUrls: rpcUrlsFor(56), conform: false })
```

| | 1.x default | 2.0 default |
|---|---|---|
| Which resolution | TapeAPI's own (TAPI-20) | TAP-10 v1.1 §3 to §7 and TAP-11 §2 |
| Block the reads use | Latest, unpinned | One TAP-10 pinned block, confirmed by number and hash |
| Agreement of the nodes | The majority of the operators | All operators must answer and agree on `eth_chainId`, `ownerOf` and a contract holder's EIP-1271 calls; the majority on the rest |
| A name that was never opened | Resolves if the manifest is valid | `SITE_STATUS`, `data.status: 'not-opened'` |
| A name not activated, or whose payment has run out | Resolves | `SITE_STATUS`, `data.status: 'unpaid'` |
| TapeOut upgrades the site store or the payment contract | Resolves with a warning | `CONTRACT_UNKNOWN`, `data.status: 'store-changed'` (fails closed until a patch release lists the new implementation) |
| Your own addresses, a local chain or fork, an explicit `pin` | Allowed | `INVALID_ARGUMENT` when the client is made, naming `conform: false` |
| A processor contract#ID string | Resolved on this client's chain | `INVALID_ARGUMENT`, `data.status: 'unsupported'`, unless `allChains: true` (a known exception to TAP-11 §2.1) |
| How long a manifest is kept | 3,600 seconds | 60 seconds |

TAP-10 and TAP-11 were merged as Drafts (a merge is not an adoption), so their text can still change. When it does, a loosening or a new status name becomes the default in a 2.x minor release; a tightening is offered first as an optional new profile and becomes the default in 3.0. Status names only grow. `conform: false` does not follow the TAPs at all. [How the default follows changes](docs/guides/upgrade-2.0.md#how-the-default-follows-changes-in-the-official-taps)

- **Branch on `e.data.status`**, not on messages: the status names are the lowercase names the TAPs use (`unsupported`, `hub-changed` and `container-mismatch` are TapeAPI's own). Names only grow, and `data.status` is experimental in 2.0 (it follows a Draft); it is considered for Stable after TAP-11's review period ends with no unresolved objection. `not-opened` and `unpaid` are for the provider to fix (do not retry), `store-changed` means update the SDK (`conform: false` is the stop-gap), `unavailable` is a node problem (retry, or add an operator of your own).
- **The command lines follow.** `tapeapi-verify`, `tapeapi-mcp` and `tapeapi-doctor` use the new default, say which resolution they used, and take `--no-conform` for the 1.x one. In the default, `tapeapi-doctor` now **fails** a name that is not activated (a default client cannot resolve it); with `--no-conform` it is still a warning.
- **The agent toolkit too.** `createAgentKit` (`@tapeapi/sdk/agent`, experimental) resolves the agent and the providers as TAP-11 §2 says when you give it no `resolve`.
- **`dev: true` means `conform: false`**, without a warning: development mode never checks the chain identity.
- **What it costs.** Measured on BNB Smart Chain with the default nodes, a cold resolution of one service sends about 45 JSON-RPC calls instead of about 24 (about 2 times); a repeated one on the same client about 36 instead of about 9 (about 4 times). If a public node rate-limits you, add an operator of your own to `rpcUrls`.
- **How we checked.** A differential run over 637 cases: `conform: false` made the same requests in the same order with the same results as 1.8.1's default in all 637 (the only differences allowed: the deprecation warning, and the version-2 inbox room that `chain.channelKeys` reports). Our own services `11.1013.tape` and `12.1013.tape` resolve on mainnet with the TAP-10 resolution; both are activated, paid until 2036-08-09.
- **If you provide a service:** run `tapeapi-doctor <your name>` from a 2.0 install. If its first seven checks pass (name to delegation), a 2.0 client resolves you; the checks after them are for AI services, so a service that is not one fails at `ai-field`, as in 1.x. If the name's payment runs out, 2.0 clients see `unpaid`, and the receipt checker can no longer check receipts your service signed while it was paid.

#### Other breaking changes

- **Private channels and groups use TAPI-26 v2 and TAPI-27 v2 by default:** labels that begin with `tape-channel/` and `tape-group/` instead of `TAP-26/` and `TAP-27/`, as the TAPs editors asked while reviewing the drafts #12 (now TAP-14) and #20 (now TAP-19). `labels: 'v1'` selects version 1 (deprecated in 2.x, not removed in 2.x). The two versions do not interoperate, and nothing fails open: a mismatched pair times out or gets a named mismatch (`data.labels`, `data.peerLabels`). A group keeps its version for life, so a 1.x group resumes as a version-1 group. Channel records, relays and ChannelBus are unchanged; holders sign nothing again.
- **`TapeAPIError` loses the deprecated top-level aliases** of the fields in `e.data`: read `e.data.*`, where every detail has been since 1.0 (the list is in the upgrade guide).
- **The channel module reports a mistake in your own options or arguments as `INVALID_ARGUMENT`**, like every other module; TAPI-26 data that fails stays `CHANNEL_INVALID`.

</details>

<details>
<summary>Bounded agents (experimental, not usable on mainnet)</summary>

### Bounded agents (experimental, not usable on mainnet)

> **Experimental, first public in 2.0.** An AI agent may spend for a container, and the most it can lose is fixed by an escrow contract and checkable on chain by anyone: one escrow channel per service, a one-off session key for the agent, a limiter that never signs past the cap, and orders that resume after a restart with the keys and order records kept encrypted. **The limits, plainly:** the escrow contract is **not audited and not deployed**, so none of this works on mainnet today; it is checked on local chains and in tests only, and `@tapeapi/sdk/agent` is outside the compatibility promise.

Phase 0 (1.7) records who may act for a container and on which task, and enforces nothing. Bounded agents are phase 1: an agent may spend for a container, and the most the container can lose is fixed by an escrow contract and checkable on chain. The circuit's holder funds one escrow channel per service the agent may pay, and authorises a key made for that one mandate as a session key on those channels until the mandate expires. A leaked or misbehaving agent key can cost at most what was put in those channels, and only toward the services the mandate names.

- **The check.** `verifyMandate` and `verifyTaskThread` with `{ enforcement: 'escrow-channel' }` read every capped channel at one pinned block and report the mandate as enforced only when every reading passes; what the chain bounds is always the channel's balance (`bound: 'channel'`).
- **The holder's plan.** `holderPlan` reads its facts from the chain and returns the unsigned `approve`, `fund` and `authorizeSession` transactions, from the holder's wallet or through the container; `afterPlan` reads them back and `closeOut` withdraws what is left. A session history keeps a plan run twice from funding the same key twice.
- **The agent's own limit.** `createSpendLimiter` never signs a voucher past the channel's `claimedOf` at the start plus the cap, and by default refuses a single call above 10% of the cap.
- **Restarts.** With a key vault (`passphraseKeyVault`: scrypt and XChaCha20-Poly1305), the agent's session keys and, in `examples/agent-service`, its order records are kept sealed; `resume` continues an order after a restart and never one that was stopped, revoked or expired.
- **What a delivery says about money.** A delivery may carry the agent's signed spend statement, reconciled against the chain and the receipts.

**The limits.** The escrow contract this relies on (TAPI-22, `contracts/src/TapeAPIEscrow.sol`) is **not audited and not deployed** on any chain, and the SDK's built-in list of escrows it accepts by default is empty, so none of this works on mainnet. It is checked on the SDK's fake chain (`node --test examples/agent-service/agent-service-spend.test.mjs`) and, for the transactions and vouchers, against a local copy of the escrow (`cd contracts && forge test --match-path 'test/Phase1*'`). It is experimental and outside the compatibility promise. The phase-1 TAP draft is submitted as [TapeOutProtocol/TAPs#60](https://github.com/TapeOutProtocol/TAPs/pull/60) (submitted, now a draft PR), and the escrow interface it relies on as [#59](https://github.com/TapeOutProtocol/TAPs/pull/59) (submitted, now a draft PR).

</details>

<details>
<summary>Also experimental in 2.0, container agents and what 2.0 promised</summary>

### Also experimental in 2.0

- **Container agents** (experimental). Phase 0 (1.7): a holder-signed mandate, a task thread from offer to acceptance, and a read-only payment check, with no new contract and no enforcement. Bounded agents (2.0): a mandate that names funds, enforced by escrow channels, on local chains and in tests only. [Container agents](docs/guides/container-agents.md) · [Bounded agents](#bounded-agents-experimental-not-usable-on-mainnet)
- **Prices in US dollars, paid in BEM** ([TAPI-22](spec/TAPI-22.md) §3.6; the TAP draft [#52](https://github.com/TapeOutProtocol/TAPs/pull/52); submitted, in review). A manifest may price methods in US dollars; a provider states a BEM rate in a signed quote, the client checks it against on-chain reference pools before it signs a voucher, and every priced answer carries a signed charge record. A method's `priceBEM` stays the most one call can cost. A manifest without `usdPricing` answers and pays byte for byte as before. No escrow is deployed, so nothing is charged.
- **Reviews between containers** (`@tapeapi/sdk/review`; the TAP draft [#54](https://github.com/TapeOutProtocol/TAPs/pull/54); submitted, now a draft PR). A review is signed by the reviewer's holder or delegate and counts only with evidence: a signed answer the reviewer received, or a task thread between the two containers. Summaries count distinct reviewers and holders, never amounts. `tapeapi-verify review <name>` prints them.
- **Earlier releases, kept for the record.** Resolution as TapeOut's official TAPs say (1.4 as the opt-in `conform: 'tap10'`, the default since 2.0); MCP tools and private channels and groups (Stable since 1.0); streamed AI receipts with usage you can check (1.5 to 1.6): a streamed receipt fails when the stream was cut short or had content added, and the opt-in `requestUsage` puts the usage of a streamed OpenAI Chat answer inside the signed stream so it is checked like a whole answer's (it does not prove the upstream's own count), see [Streamed usage: three ways](docs/guides/ai-providers.md#the-usage-of-a-streamed-chat-answer-three-ways). Guides: [MCP](docs/guides/mcp.md) · [Channels](docs/guides/channels.md) · [Groups](docs/guides/groups.md).

What 2.0 promised, as it was:

- **What 2.0 promised (history):** code written against the 2.0 docs keeps working in every 2.x release; everything is
  Stable except what is marked `@experimental` or `@internal`. That includes `data.status`, `SiteStatus` and
  `svc.conform`, which follow Drafts: TAP-10 and TAP-11 are Drafts, so the default follows their text by one rule, a
  loosening or a new status name in a 2.x minor release, a tightening first as an optional profile and the default in
  3.0. `conform: false` and `labels: 'v1'` are deprecated and kept in all of 2.x. Coming from 1.x:
  [Upgrading to 2.0](docs/guides/upgrade-2.0.md).

</details>

## Privacy, plainly

- **Protected:** channel and group content (end-to-end encrypted); AI receipts carry hashes only, and requests sent through the SDK or `tapeapi-verify` get 128 random bits of whitespace, so a short prompt cannot be confirmed from its hash; MCP verification links carry hashes only by default; the SDK's `busPrivacyReader` (experimental) reads all of ChannelBus and filters locally, so nodes cannot see your rooms.
- **Not hidden:** a service sees what it processes (your request, your IP, your API key); public RPC nodes see your IP and which service you check; relays and the chain see channel rooms, timing and sizes; everything on chain is public, including future payments. `allChains` stays off by default in 2.0, because turning it on sends your queries to the public nodes of the other chains. This is why a processor contract#ID string is refused by default (a known exception to TAP-11 §2.1; see [Upgrading to 2.0](docs/guides/upgrade-2.0.md)).

## Fees

TapeAPI takes no contribution or fee of any kind, and the operator has no fee switch. The escrow contract in `contracts/src` (not audited, not deployed) still contains a contribution mechanism (`DEFAULT_CONTRIBUTION_BPS = 100`, `setContribution`, `treasuryAccrued`); it must be removed from the contract before any deployment. The paid-call escrow is not deployed, so **no call is charged today**. AI providers bill their users off chain as they do now; the prices in their manifest are published, not settled. As written, the escrow holds BEM first, with the USDT peg and WBNB on demand ([TAPI-22](spec/TAPI-22.md) §3.5). See [docs/FEES.md](docs/FEES.md).

## Repository

[`sdk/`](sdk/) `@tapeapi/sdk` (resolve, call, verify, AI receipts, channels, groups, MCP, container agents, reviews) · [`server/`](server/) `@tapeapi/server` (providers, the AI sidecar, the MCP proxy) · [`verify/`](verify/) `@tapeapi/verify` (0.1.0, experimental, in the GitHub Release from 4.0.0: the offline verification core, canonical JSON and signature recovery, that the SDK depends on and re-exports) · [`pay/`](pay/) `@tapeapi/pay` (0.1.0, experimental and frozen, in the GitHub Release from 4.0.0: the SDK's payment names re-exported; the code stays in the SDK) · [`passport/`](passport/), [`interop/`](interop/), [`policy-circuit/`](policy-circuit/) (experimental 0.x packages) · [`vectors/`](vectors/) (test vectors and `tapeapi-conform-run`; not in the Release, used from a checkout) · [`contracts/`](contracts/) (ChannelBus, and the experimental escrow and directory) · [`spec/`](spec/) (the specs, test vectors, the Python verifier) · [`examples/`](examples/) · [`conformance/`](conformance/) · [`site/`](site/) (the website) · [`docs/`](docs/README.md). Contract addresses are in the [introduction](docs/guides/introduction.md#on-chain-addresses).

Report security issues privately as described in [SECURITY.md](SECURITY.md). Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

Code is MIT ([LICENSE](LICENSE)): `contracts/`, `sdk/`, `server/`, `examples/`, `conformance/`, `scripts/`, `site/`. The specifications in `spec/` are CC0-1.0 ([LICENSE-SPEC](LICENSE-SPEC)).

## Credits

The idea of a service layer for TapeOut, "DeWEB is websites, TapeSend is messaging, TapeAPI is services", came from **[@Theairresearch](https://x.com/Theairresearch/status/2101640697426448632)**. From 2026-10-05, 10% of TapeAPI's revenue each quarter, after the direct cash costs paid to third parties, goes to them permanently (definition in BUSINESS.md).

Built on [TapeOut](https://tapeout.net) and [TapeKit](https://github.com/TapeOutProtocol/TapeKit).
