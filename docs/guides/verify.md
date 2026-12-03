# Offline verification with @tapeapi/verify (experimental)

`@tapeapi/verify` checks TapeAPI signatures and nothing else. Given a signature and the fields it signs, it recomputes
the digest and tells you which address signed: delegations and manifest content signatures (TAPI-20), response envelopes (TAPI-21) and
vouchers (TAPI-22), plus the canonical JSON and the hex and ABI helpers a digest needs. Every function works from its
arguments alone: no network request, no chain read, no `node:` module, `Buffer` or `process`. The same files run in
Node and in a browser with no build step.

> **Experimental, version 0.1.0.** The package is outside the compatibility promise: it may change or go away in any
> release. 4.0.0 is its first release; it is not on npm. Install it from the GitHub Release (with the SDK's tarball
> when you use the SDK too): `npm install https://github.com/BruceLanLan/tapeapi/releases/download/v4.0.0/tapeapi-verify-0.1.0.tgz`. In this repository it is a workspace (`npm ci` at the root links it).

## What it does, and what it does not

- It **verifies**. It does not sign: signing, the wallet payloads (`*TypedData`), the ABI decoder and the TapeOut
  function table stay in `@tapeapi/sdk`.
- It **reads nothing**. A recovered address says only who signed. Whether that address holds the circuit today, and
  whether a delegation is still current, are chain reads; `@tapeapi/sdk`'s `resolve` does them, this package does not.
- A signed answer or receipt proves only what its signer said, not that it is true.
- The voucher functions follow the payment-voucher draft (TAPI-22, experimental); the escrow contract is not audited
  and not deployed.

## A complete offline check

The values below are `cases[0]` of [`spec/vectors/tapi-20-delegation.json`](../../spec/vectors/tapi-20-delegation.json):
a circuit's holder delegating a hot signer for 30 days. The signature was made with a test key; nothing here signs.

```js
import { delegationDigest, recoverAddress, eqAddr, TapeAPIError } from '@tapeapi/verify'

const chainId = 56
const hub = '0xe61A9C7213a6Aa616C246a2B569e555B417b25ee'      // the DeWebHub: the delegation domain's verifyingContract
const holder = '0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A'   // in real use, the circuit's holder as read from the chain
const delegation = {
  container: '0x86DDaEF00401E3F10418398D67D7189fc458eA95',
  signer: '0x1563915e194D8CfBA1943570603F7606A3115508',
  expires: 1791592000,
}
const sig = '0x994dcf9eb17d5a15516f6950754a02396ea980d5cda5d234218421432af87f4b3046e4061758dc5d04a31224c2bd152e45429d9c119a21a20659a3e84092567c1c'

const who = recoverAddress(delegationDigest(chainId, hub, delegation), sig)
console.log(who, eqAddr(who, holder))

const moved = recoverAddress(delegationDigest(chainId, hub, { ...delegation, expires: delegation.expires + 1 }), sig)
console.log(eqAddr(moved, holder))

try {
  recoverAddress(delegationDigest(chainId, hub, delegation), sig.slice(0, -2))
} catch (e) {
  console.log(e instanceof TapeAPIError, e.code, e.message)
}
```

Saved as a `.mjs` file in a checkout and run with `node`, it prints:

```text
0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A true
false
true BAD_SIGNATURE signature must be 65 bytes
```

The first line is the holder: the signature is the holder's over exactly these fields. Moving the expiry by one second
changes the digest, so the same signature recovers some other address. A signature of the wrong length is refused with
a `TapeAPIError`, never answered with an address.

The other signatures work the same way: `recoverResponseSigner(envelopeFields, sig)` for a signed answer (TAPI-21 §3.2),
`recoverVoucherSigner` for a voucher, `manifestContentDigest` with `recoverAddress` for a manifest's content signature (TAPI-20 §3.10).
[`verify/README.md`](../../verify/README.md) lists every export.

## In a browser

[`examples/verify-browser/`](../../examples/verify-browser/) is one HTML file with no build step. Its import map points
`@tapeapi/verify` at `verify/src/index.js` and each `@noble/*` specifier at the ESM file a browser loads; the page runs
the check above on the same vector. Serve the repository root over http (module scripts do not load from `file://`):

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# open http://127.0.0.1:8000/examples/verify-browser/
```

`node --test examples/verify-browser/verify-browser.test.mjs` runs the same `check.mjs` in Node through the page's own
import map. Two tests keep the package fit for a browser:

- `verify/test/closure.test.mjs` reads the whole import closure (verify's 5 files and the 14 `@noble` files they reach,
  resolved with the browser conditions) and finds no `node:` import, no dynamic `import(` or `require(`, and no free
  `Buffer` or `process`;
- `verify/test/budget.test.mjs` holds the published size and the closure's size to the 3.2 measurement plus 10%.

## Its relation to @tapeapi/sdk

The code was moved out of `@tapeapi/sdk` without change (first released in 4.0.0). The SDK depends on `@tapeapi/verify` at an
exact version, and its `canon`, `abi` and `sig` entries re-export these functions: each name is the very same value in
both packages. `TapeAPIError` is one class, re-exported by the SDK, so `instanceof TapeAPIError` holds whichever package
threw and whichever package you imported it from (`sdk/test/verify-reexport.test.mjs` checks both).

Use `@tapeapi/verify` alone when all you need is to check signatures you already have, for example in a page or a
small worker. Use `@tapeapi/sdk` when you need to resolve a service, read the chain, call or sign; it already includes
everything here.
