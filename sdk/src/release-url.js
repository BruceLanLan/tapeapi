// The addresses of a release's tarballs on GitHub. No imports, so any module (and the bins) can use it.
// 发布包在 GitHub 上的下载地址。不引用其他模块，任何模块和命令行入口都能用。

/** The release package of the SDK. / SDK 的发布包。 */
export const releaseTgz = (version) => `https://github.com/BruceLanLan/tapeapi/releases/download/v${version}/tapeapi-sdk-${version}.tgz`
/** The version of @tapeapi/verify the SDK depends on (a test keeps it equal to sdk/package.json). / SDK 依赖的 @tapeapi/verify 版本（有测试保证与 sdk/package.json 一致）。 */
export const VERIFY_VERSION = '0.1.0'
/**
 * From 4.0.0 the SDK depends on @tapeapi/verify, which is not on npm: its tarball sits in the same Release and is
 * installed with the SDK's. Releases before 4.0.0 have none (null), and so does a placeholder such as '<version>'.
 * 4.0.0 起 SDK 依赖 @tapeapi/verify，它不在 npm 上：安装包在同一个 Release 里，要和 SDK 的一起装。4.0.0 之前的发布没有它（null），
 * '<version>' 这类占位也是 null。
 */
export const releaseVerifyTgz = (version) => (Number(String(version).split('.')[0]) >= 4
  ? `https://github.com/BruceLanLan/tapeapi/releases/download/v${version}/tapeapi-verify-${VERIFY_VERSION}.tgz` : null)
/** npx's --package arguments for the SDK of a release: verify's first when there is one. / 某个发布的 SDK 的 npx --package 参数：有 verify 时先写它。 */
export const releasePackageArgs = (version) => [releaseVerifyTgz(version), releaseTgz(version)].filter(Boolean).map((u) => `--package=${u}`)
