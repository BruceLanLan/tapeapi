// The check the page runs, and the same file verify-browser.test.mjs runs in Node through the page's own import map.
// Offline: it uses only @tapeapi/verify and the vector next to it; no network, no chain read, no signing.
// It recomputes the TAPI-20 delegation digest, recovers who signed it, then does the same with the expiry moved by one
// second (the signature no longer recovers to the holder) and with a cut signature (a TapeAPIError, BAD_SIGNATURE).
// A recovered address says only who signed. Whether that address holds the circuit today is a chain read, which this
// example does not do (the SDK's resolve does).
// 页面运行的核对，verify-browser.test.mjs 在 Node 里经由页面自己的 import map 运行的也是这个文件。离线：只用 @tapeapi/verify 和旁边的
// 向量；不联网、不读链、不签名。它重算 TAPI-20 委托摘要并恢复签名者，再把到期时间改动一秒（签名不再恢复出持有人）、把签名截短（抛出
// TapeAPIError，BAD_SIGNATURE）各做一次。恢复出的地址只说明谁签了名；这个地址今天是否持有电路要读链，本例不做（SDK 的 resolve 做）。
import { delegationDigest, recoverAddress, eqAddr, toHex, TapeAPIError } from '@tapeapi/verify'
import { VECTOR } from './vector.mjs'

export const checkDelegation = (v = VECTOR) => {
  const { chainId, verifyingContract } = v.domain
  const { container, signer, expires, sig } = v.case
  const digest = toHex(delegationDigest(chainId, verifyingContract, { container, signer, expires }))
  const recovered = recoverAddress(digest, sig)

  const tamperedDigest = toHex(delegationDigest(chainId, verifyingContract, { container, signer, expires: expires + 1 }))
  const tamperedRecovered = recoverAddress(tamperedDigest, sig)

  let cut
  try { recoverAddress(digest, sig.slice(0, -2)); cut = { thrown: false } } catch (e) { cut = { thrown: true, isTapeAPIError: e instanceof TapeAPIError, code: e.code } }

  return {
    digest,
    digestMatchesVector: digest === v.case.digest,
    recovered,
    signedByHolder: eqAddr(recovered, v.holderAddress),
    tampered: { expires: expires + 1, digest: tamperedDigest, recovered: tamperedRecovered, signedByHolder: eqAddr(tamperedRecovered, v.holderAddress) },
    cutSignature: cut,
  }
}
