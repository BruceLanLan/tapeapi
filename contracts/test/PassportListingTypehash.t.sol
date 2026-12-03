// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Agent Passport (EXPERIMENTAL; @tapeapi/passport 0.2.0, after TAPs pull request #83 at head cbf4e03, submitted (in
// review), not merged): the EIP-712 PassportListing a holder signs (P-8), in TAP-11's domain "TapeAPI" on the hub,
// computed a third time in Solidity from passport/test/fixtures/vectors.json (the package's pinned copy of the draft's
// vectors, SHA-256 a03e690d...6066; the constants below are that file's listingSignatures). passport-core.js and
// spec/vectors/verify.py compute them too; all three must agree. Pure computation: no contract reads this type and none
// is changed.
// Agent 护照（实验性；TAPs #83 草案，头 cbf4e03，已提交、评审中，未合并）：持有人签的 EIP-712 PassportListing 在 Solidity 里第三次计算
// （常量取自本包钉住的草案向量副本），与 JS、Python 三方一致。纯计算，不改任何合约。

import "forge-std/Test.sol";

contract PassportListingTypehashTest is Test {
    bytes32 constant DOMAIN_TYPEHASH = keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 constant LISTING_TYPEHASH = keccak256("PassportListing(uint256 agentId,address registry,address container,uint64 issued)");
    address constant HUB = 0xe61A9C7213a6Aa616C246a2B569e555B417b25ee;
    address constant REGISTRY = 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432;
    address constant CONTAINER = 0x2737BA45DF033DA7Be7d329e13E0898ebEB1c97C;
    // the address of the draft's published throwaway test key (the key itself is not repeated here) / 草案公开测试钥匙的地址
    address constant HOLDER = 0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A;
    bytes32 constant R = 0xae868cc2a715fddd17cd0bef931c9e31b868db8845a4ebffda2dbf1d3ea1c557;
    bytes32 constant S = 0x0ba0fdca9450f6c00e758736db6cb2abe1d4ccaa40a95163440e76fb08a7fbc9;

    function domain(uint256 chainId) internal pure returns (bytes32) {
        return keccak256(abi.encode(DOMAIN_TYPEHASH, keccak256("TapeAPI"), keccak256("1"), chainId, HUB));
    }

    function listingStruct() internal pure returns (bytes32) {
        return keccak256(abi.encode(LISTING_TYPEHASH, uint256(1001), REGISTRY, CONTAINER, uint64(1799999000)));
    }

    function test_typehashAndDomainMatchTheVector() public pure {
        assertEq(LISTING_TYPEHASH, bytes32(0x957f9fc36c0b4ad63b2acb914eb16de50ad4623d8a0ff778528d3cc2a6a42ecb));
        assertEq(domain(56), bytes32(0xa73ee348b5672f12dbc174f66a7d162c69e0d64befdba88475d9d7e3c0fd3ac7));
    }

    function test_workedExample() public pure {
        bytes32 sh = listingStruct();
        assertEq(sh, bytes32(0x46ea821c759f56ce656fd7535ff92fd312b236d2107a3340adfca8d196678cc6));
        bytes32 d = keccak256(abi.encodePacked("\x19\x01", domain(56), sh));
        assertEq(d, bytes32(0xae338f65c18b15912fffd3e4a79d86158bf69795c7e77ab96319c1fa7dd1af49));
        assertEq(ecrecover(d, 28, R, S), HOLDER);
    }

    // listing-signature-on-other-chain: the same signature over chain 8453's digest recovers to another address.
    // 另一条链的摘要：同一个签名恢复为另一个地址。
    function test_otherChainRecoversToAnotherAddress() public pure {
        bytes32 d = keccak256(abi.encodePacked("\x19\x01", domain(8453), listingStruct()));
        assertEq(d, bytes32(0x8b8444f37fd6c87da5c178de8d9414eb35a01188d6bbe97ddc94c9601e90c3d2));
        assertEq(ecrecover(d, 28, R, S), 0x2068016B3340A42BE59ef94D968CEBC4fab761dB);
    }

    // listing-signature-high-s: the draft rejects s > N/2 before any recovery (expected recoversTo null). The precompile
    // does not: it returns the holder for the mirrored signature, which is why a verifier must range-check first.
    // 高 s：草案在恢复之前就拒绝；预编译不检查、仍恢复为持有人，所以核验方必须先做范围检查。
    function test_highSIsAcceptedByThePrecompileButNotByTheDraft() public pure {
        bytes32 d = keccak256(abi.encodePacked("\x19\x01", domain(56), listingStruct()));
        bytes32 highS = 0xf45f02356baf093ff18a78c924934d52d8da103c6e9f4ed87bc3e791c78e4578;
        uint256 n = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141;
        assertEq(uint256(highS), n - uint256(S));
        assertGt(uint256(highS), n / 2);
        assertEq(ecrecover(d, 27, R, highS), HOLDER);
    }
}
