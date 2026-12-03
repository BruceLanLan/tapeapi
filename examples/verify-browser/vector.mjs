// One ready-made signature vector, copied from spec/vectors/tapi-20-delegation.json (its domain, holderAddress and
// cases[0]; the test key is left out, nothing here signs). verify-browser.test.mjs checks that it still equals the source.
// 一条现成的签名向量，抄自 spec/vectors/tapi-20-delegation.json（domain、holderAddress 和 cases[0]；测试私钥没有抄，这里不签名）。
// verify-browser.test.mjs 核对它与原文件仍然相同。
export const VECTOR = {
  source: 'spec/vectors/tapi-20-delegation.json cases[0] (TAPI-20 §3.4)',
  domain: { name: 'TapeAPI', version: '1', chainId: 56, verifyingContract: '0xe61A9C7213a6Aa616C246a2B569e555B417b25ee' },
  holderAddress: '0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A',
  case: {
    name: 'holder authorises a hot signer for 30 days',
    container: '0x86DDaEF00401E3F10418398D67D7189fc458eA95',
    signer: '0x1563915e194D8CfBA1943570603F7606A3115508',
    expires: 1791592000,
    digest: '0xb6c9879471c2f82db4bb634a7ede3637872c77f75cf2746e30032e00a6b1be41',
    sig: '0x994dcf9eb17d5a15516f6950754a02396ea980d5cda5d234218421432af87f4b3046e4061758dc5d04a31224c2bd152e45429d9c119a21a20659a3e84092567c1c',
    recoversTo: '0x19E7E376E7C213B7E7e7e46cc70A5dD086DAff2A',
  },
}
