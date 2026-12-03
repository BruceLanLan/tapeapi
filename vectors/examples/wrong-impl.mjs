#!/usr/bin/env node
// A deliberately wrong program under test, to show what a difference looks like. It is sdk-impl.mjs with ONE fault: before
// recovering a signature it turns a high-s signature (s > n/2) into its low-s twin, so it accepts what TAP-11 §4.4 and
// TAP-13 §5 refuse. The fault is in the operations recover, delegation and passport-listing; nothing else changes.
// tapeapi-conform-run must report the high-s cases and exit 1:
//   tapeapi-conform-run -- node examples/wrong-impl.mjs
// 故意写错的被测程序，用来展示差异的样子。它是 sdk-impl.mjs 加上一处错误：恢复签名之前把高 s 签名（s > n/2）换成对应的
// 低 s 签名，于是接受了 TAP-11 §4.4 与 TAP-13 §5 要求拒绝的签名（recover、delegation、passport-listing 三种操作），其余不变。
// 对照工具必须报出高 s 的用例并以 1 退出。
import { fileURLToPath } from 'node:url'
import { recoverAddress, signDigest } from '@tapeapi/sdk/sig'
import { OPS, serve } from './sdk-impl.mjs'

const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n
// THE FAULT: malleability is "repaired" instead of refused. / 错误所在：把可塑签名"修好"而不是拒绝。
function lenientRecover(digest, sig) {
  try {
    const h = sig.replace(/^0x/, '')
    if (h.length !== 130) return null
    let s = BigInt('0x' + h.slice(64, 128)), v = parseInt(h.slice(128), 16)
    if (s > N / 2n) { s = N - s; v = v === 27 ? 28 : v === 28 ? 27 : v ^ 1 }
    return recoverAddress(digest, '0x' + h.slice(0, 64) + s.toString(16).padStart(64, '0') + v.toString(16).padStart(2, '0'))
  } catch { return null }
}

const WRONG = {
  ...OPS,
  recover: ({ digest, sig }) => ({ recoversTo: lenientRecover(digest, sig) }),
  delegation: (i) => { const o = OPS.delegation(i); if (i.sig !== undefined) o.recoversTo = lenientRecover(o.digest, i.sig); return o },
  'passport-listing': (i) => { const o = OPS['passport-listing'](i); o.recoversTo = lenientRecover(o.digest, i.sig)?.toLowerCase() ?? null; if (i.signerKey !== undefined) o.signature = signDigest(o.digest, i.signerKey); return o },
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await serve(WRONG)
