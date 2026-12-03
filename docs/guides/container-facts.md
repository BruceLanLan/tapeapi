# What a TapeOut container can and cannot do today

Every TapeOut circuit has a container: an ERC-6551 account that TapeAPI uses as the circuit's address, its inbox and
its site. Several TapeAPI features depend on what that container does, and what it does is decided by deployed code,
not by any specification. This page lists what that code answered on 2026-11-09, how anyone can ask it again, and
what TapeAPI concludes from it. It reports reads only: it says nothing about why the contracts are built this way or
what TapeOut plans to do with them.

Every value below was read with free, read-only calls (`eth_getCode`, `eth_getStorageAt`, `eth_call`, `eth_getLogs`)
on public nodes, with no key and no transaction. Each chain was read at one block, on every default operator of the
SDK for that chain, and the operators agreed on every value:

| Chain | Block | Block time (UTC) | Operators that answered |
|---|---|---|---|
| BNB Smart Chain (56) | 132,553,371 | 2026-11-09 08:34:28 | NodeReal (`bsc-dataseed.bnbchain.org`), Alchemy (`bsc-mainnet.public.blastapi.io`), 48 Club (`rpc-bsc.48.club`) |
| X Layer (196) | 75,444,244 | 2026-11-09 08:34:40 | OKX (`rpc.xlayer.tech`), dRPC (`xlayer.drpc.org`) |
| Base (8453) | 55,114,594 | 2026-11-09 08:34:54 | Coinbase (`mainnet.base.org`), Allnodes (`base-rpc.publicnode.com`), Tenderly (`base.gateway.tenderly.co`); dRPC (`base.drpc.org`) agreed on every value it answered and rate-limited the rest |

The sample containers are those of #4246 on processor 0 of BNB Smart Chain (`4246.0.tape`,
`0x86DDaEF00401E3F10418398D67D7189fc458eA95`), of #196 on processor `0x839bdD6fa7A66416A609A735e11DE5411B98574e` of
X Layer (`0xE2E5FfD861C8a0b50Ce21A7bcbDD6Bb5aaC250aB`) and of #1 on processor `0x0565EA48CA41Ae559d8d491dbb0a9ec945DB551b`
of Base (`0x4591b393399452eA24ECB10424CdBA194F1c4E64`). All three circuits were held by
`0x571d447f4f24688eC35Ccf07f1D6993655F6aF15` at those blocks. The logic is shared by every container of a chain, so
any opened container gives the same answers.

**Everything here can change.** The container logic is upgradeable (fact 2). Read it again before you rely on it.

## The facts

### 1. A container's logic sits behind a beacon

A container is an ERC-6551 minimal proxy to the container implementation that TAP-10 lists under Deployments
(`0xAf4E78a2257C9c5480c2F8310E3b00437260751d` on BNB Smart Chain, `0xAC4F791353eE9F06e2C50Ae4C34680D28Ea52a57` on X Layer
and Base). That implementation is itself a beacon proxy: it has the beacon's address in its bytecode and, on every
call, asks the beacon for `implementation()` and runs that code.

| | BNB Smart Chain | X Layer | Base |
|---|---|---|---|
| Container beacon | `0xE88f14464eFe088267bBb8C5A7e6012F9CB75013` | `0x9b135f586F7850A3Fa92210c298F732b20bC8f44` | `0x9b135f586F7850A3Fa92210c298F732b20bC8f44` |
| `beacon.implementation()` | `0xD4D2262d70015246Bb08812e748F3260A2650308` | `0x6B6fDa1483367e939314070a4f233c1DFD35996B` | `0x6B6fDa1483367e939314070a4f233c1DFD35996B` |
| Size and keccak256 of that code | 4,720 bytes, `8d2394b2…29e8fdf9` | 4,723 bytes, `35c87844…2d38aa04` | 4,717 bytes, `37619833…93a2e7e3` |

The X Layer and Base logic has the same address and different bytes.
TAP-10's Deployments table lists the container implementation; it does not list the beacon behind it.

What it means for TapeAPI: the SDK pins the container implementation (it is part of every container address the SDK
derives), but that pin does not cover the code a container runs. The facts below hold for the implementation shown
here and for no other.

### 2. The container beacon has an owner, and that owner is a Safe

`beacon.owner()` is `0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138` on all three chains, and `pendingOwner()` is 0. The
beacon's code contains the selectors of `upgradeTo(address)`, `transferOwnership(address)`, `renounceOwnership()` and
`acceptOwnership()` (a two-step ownership transfer), so its owner can point every container of the chain at different
logic.

The owner has code. It is a Safe proxy: `masterCopy()` is `0x29fcB43b46531BcA003ddC8FCB67FFE91900C762`,
`VERSION()` is `"1.4.1"`, `getThreshold()` is 3 and `getOwners()` lists five addresses:
`0x571d447f4f24688eC35Ccf07f1D6993655F6aF15`, `0x1183a1a0f98Dd2eF8f66895C6811bbf43032843e`,
`0x10234c956Afb92e72981395Bd2D7bFB93BE83eFa`, `0x9e511687c9cb754C9879E94409C8C68e33968789`,
`0x847FD73F075130B5913B72d846fDB8B947091bc5`. It has no module (`getModulesPaginated` returns an empty list) and no
guard (the guard slot is 0); the fallback handler is `0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99`. The same Safe, with
the same owners and threshold, is at the same address on all three chains; its `nonce()` was 4 on BNB Smart Chain,
5 on X Layer and 2 on Base. The first owner is also the DeWebHub's `owner()` on all three chains (read the same day) and the holder of the
three sample circuits. Who holds the five keys, and how they decide, cannot be read from the chain.

On Base, the beacon's whole log history was read (blocks 51,400,000 to 55,117,001): it was created at block 51,487,991
(2026-09-18) owned by `0x571d…aF15` and pointing at `0x6B6f…996B`; the ownership transfer to the Safe started at block
51,771,492 (2026-09-25) and was accepted at block 51,860,168 (2026-09-27); there was no other `Upgraded` event. The
history on BNB Smart Chain and X Layer was not read for this page.

The processors are different: the circuit beacon's `owner()` is 0 on all three chains (`0xf8D6d8EB894d6971c8976Ad8b4971cbEFE028156`
on BNB Smart Chain, `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` on X Layer and Base), and its `implementation()` is the
`circuitImplementation` TAP-10 lists. The draft TAP-10 v1.2 (TAPs #88, open) calls this "frozen processors" and dates
it 2026-10-22. Nothing equivalent holds for the container beacon.

What it means for TapeAPI: whatever we say about container behaviour is "as read at the block shown". The read-only
monitor (`scripts/monitor.mjs`) reads the BNB Smart Chain beacon's `implementation()` and `owner()` on each run and
notes, with a named reason, when either differs from the values pinned in the script
(`container-beacon-implementation-changed`, `container-beacon-owner-changed`) or cannot be read
(`container-beacon-unreadable`, which means "undetermined"). A note asks a person to read the new code; it does not
stop any service, and the SDK does not refuse anything because of it.

### 3. A container cannot sign: the holder signs, the container is pointed at

`container.isValidSignature(hash, signature)` (EIP-1271) answered a 32-byte zero word on every chain, for a 65-byte
signature and for an empty one. A contract that accepts a signature answers `0x1626ba7e`; zero means "not valid", so no
signature, by any key, is valid for a TapeOut container today. An earlier read on a fork of BNB Smart Chain (block
129,111,153, see [Container agents](container-agents.md)) found the same.

The container does know its holder: `isValidSigner(holder, "")` (ERC-6551) answered `0x523e3260` for the holder of each
sample circuit and 0 for any other address.

What it means for TapeAPI: **we never say a container signed anything.** Where TapeAPI checks a signature for a
circuit (delegations, mandates, passport listings), it checks the signature of the circuit's **holder**, read from the
processor at the block of the check: an ECDSA key, or a holder that is itself a contract (a Safe, say) answering
EIP-1271. A container can be named, paid and written to; it cannot be the payer of anything that asks for a signature
from the paying account (Permit2, x402 deposits), and it cannot be a delegator.

### 4. `execute` asks for a fee

A container's `execute(to, value, data, operation)` called by its holder with no native coin reverts with
`0xafd49700(paid, required)`. Simulated with `eth_call` (nothing sent), with `from` the holder and a call to the holder
itself:

| Chain | `required` (wei) | In the native coin |
|---|---|---|
| BNB Smart Chain | 200000000000000 | 0.0002 BNB |
| X Layer | 1300000000000000 | 0.0013 OKB |
| Base | 60000000000000 | 0.00006 ETH |

With `value` equal to the BNB Smart Chain amount the same simulation returned without error. There is no public
getter for the amount that we know of; the revert data is the only place we read it from.

What it means for TapeAPI: anything a container does through `execute` (an ERC-20 transfer, an approval) costs this
fee on top of gas. The SDK neither reads nor hard-codes it ([Container agents](container-agents.md), `viaContainer`):
simulate the transaction and pass the amount as `value`.

### 5. Writes to the hub come from the holder's address

TAP-10 §13.4 lists the checks the DeWebHub makes on every write; step 4 is that the processor's `ownerOf(#ID)` returns
`msg.sender`, otherwise `NotHolder`. So a TapeSend message or key record for a container is written by the circuit's
holder address itself: not by a key the holder delegated to, and not by the container through `execute` (its address
is not the holder).

What it means for TapeAPI: an agent's own key cannot write TapeSend messages for the agent's container; only the
holder's address can. (TAP-18 §9 carries task messages as TAP-13 calls instead, which need a live endpoint.)

## By chain

| | BNB Smart Chain (56) | X Layer (196) | Base (8453) |
|---|---|---|---|
| TapeOut names | `<#ID>.<processor>.tape`, no area code | `<#ID>.2.<processor>.tape` (area 2) | `<#ID>.3.<processor>.tape` (area 3) |
| TapeOut contracts (factory, opener, site store, payment contract, ERC-6551 registry) | code present | code present | code present |
| DeWebHub `0xe61A9C7213a6Aa616C246a2B569e555B417b25ee` | code; implementation `0x80aFE7B7…7EE85` | code; implementation `0xdCC57797…3F9C6` | code; implementation `0x38A2d320…23867` |
| Container beacon and logic | `0xE88f…5013` → `0xD4D2…0308` | `0x9b13…8f44` → `0x6B6f…996B` | `0x9b13…8f44` → `0x6B6f…996B` |
| Container beacon owner | Safe `0xB3D8…3138`, 3 of 5 | the same | the same |
| Circuit beacon owner | 0 | 0 | 0 |
| Container `isValidSignature` | zero word | zero word | zero word |
| `execute` fee | 0.0002 BNB | 0.0013 OKB | 0.00006 ETH |
| ERC-8004 Identity Registry `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` | code (130 bytes) | code (130 bytes) | code (130 bytes) |
| ERC-8004 Reputation Registry `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` | code (130 bytes) | code (130 bytes) | code (130 bytes) |
| MetaMask Delegation Framework (an ERC-7710 implementation), v1.3.0: DelegationManager `0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3`, EIP7702StatelessDeleGator `0x63c0c19a282a1B52b07dD5a65b58948A07DAE32B` | code at both | **no code at either** | code at both |
| EIP-7702 accounts | not read (see below) | not read | not read |
| ChannelBus `0x486110c35d9b90a9d6D85c8063A065f9e7b6b707` | code (977 bytes) | no code | no code |
| Payments in TapeAPI (escrow, BEM) | this chain only | no | no |
| Default nodes (SDK) | 3 operators, quorum 2 | 2 operators, quorum 2: **no spare**, either one down stops every read | 4 operators, quorum 2 |
| Node reality on 2026-11-09 | 48 Club answered `not supported` and NodeReal `missing trie node` for a block a few minutes old: pin a recent block, or use an archive node | both answered | dRPC rate-limited part of the reads; Allnodes answered `eth_getLogs` in ranges of up to 50,000 blocks |

The ERC-8004 and delegation framework addresses are the ones their projects publish; this page checked only that
code is there, not what the code is. Whether EIP-7702 is active on a chain cannot be seen from a contract read without
an account that already uses it, and none was read here; this page makes no claim about it. Nothing here means any of
these projects works with TapeAPI or TapeOut.

## Read it again yourself

Any node of the chain will do. Every command is a free read; none needs a key. Add `--block <number>` to read at the
block shown above (BNB Smart Chain's public nodes keep only recent state: use an archive node for an old block).

```sh
RPC=https://bsc-mainnet.public.blastapi.io     # X Layer: https://rpc.xlayer.tech   Base: https://base-rpc.publicnode.com
CONTAINER=0x86DDaEF00401E3F10418398D67D7189fc458eA95   # any opened container of that chain

# 1. the container is a proxy to the container implementation; that implementation names the beacon in its code
cast code $CONTAINER --rpc-url $RPC
cast code 0xAf4E78a2257C9c5480c2F8310E3b00437260751d --rpc-url $RPC    # look for 7f000000000000000000000000<beacon>
BEACON=0xE88f14464eFe088267bBb8C5A7e6012F9CB75013                     # X Layer and Base: 0x9b135f586F7850A3Fa92210c298F732b20bC8f44

# 2. the beacon's logic and owner; the owner is a Safe
cast call $BEACON "implementation()(address)" --rpc-url $RPC
cast call $BEACON "owner()(address)" --rpc-url $RPC
cast call $BEACON "pendingOwner()(address)" --rpc-url $RPC
OWNER=0xB3D85b42A045c1A88D800CAD0F55d2566a4D3138
cast call $OWNER "VERSION()(string)" --rpc-url $RPC
cast call $OWNER "getThreshold()(uint256)" --rpc-url $RPC
cast call $OWNER "getOwners()(address[])" --rpc-url $RPC
cast call $OWNER "getModulesPaginated(address,uint256)(address[],address)" 0x0000000000000000000000000000000000000001 10 --rpc-url $RPC

# 3. no signature is valid for the container; the holder is a valid signer
cast call $CONTAINER "isValidSignature(bytes32,bytes)(bytes4)" 0x$(printf '11%.0s' {1..32}) 0x$(printf 'ab%.0s' {1..65}) --rpc-url $RPC
HOLDER=$(cast call $CONTAINER "owner()(address)" --rpc-url $RPC)
cast call $CONTAINER "isValidSigner(address,bytes)(bytes4)" $HOLDER 0x --rpc-url $RPC

# 4. the execute fee: a simulation from the holder, with no value; the second word of the revert data is the fee in wei
cast call $CONTAINER "execute(address,uint256,bytes,uint8)" $HOLDER 0 0x 0 --from $HOLDER --rpc-url $RPC

# 5. the circuit beacon has no owner (X Layer and Base: 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C)
cast call 0xf8D6d8EB894d6971c8976Ad8b4971cbEFE028156 "owner()(address)" --rpc-url $RPC

# presence of a contract: an empty answer (0x) means no code
cast code 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432 --rpc-url $RPC
cast code 0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3 --rpc-url $RPC
```

On BNB Smart Chain the monitor does steps 2's first two reads for you: `node scripts/monitor.mjs --json` prints them
under `containerBeacon`, with the block it read them at.

## What this page does not say

- Who holds the keys of the Safe, under what process it would upgrade the containers, and whether it will. None of that
  is on chain.
- Whether the `execute` fee is fixed. The three chains ask for different amounts today; nothing read here says whether
  or how they change.
- Whether containers will answer EIP-1271 in the future, or be frozen like the processors.
- Anything about the beacon's history on BNB Smart Chain and X Layer.
