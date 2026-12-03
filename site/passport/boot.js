// Theme and language before the first paint (a file, not an inline script: the page's policy allows scripts from this
// site only). A remembered choice wins; otherwise the page's data-default-lang (Chinese first), as on the home page.
// Storage may throw in a private window. / 首次绘制前应用主题与语言（页面策略只允许本站脚本文件）。记住的选择优先；
// 否则用页面的 data-default-lang（中文优先），与首页相同。隐私窗口里存储可能抛错。
;(function (r) {
  var get = function (k) { try { return localStorage.getItem(k) } catch (e) { return null } }
  var t = get('tapeapi.theme'); if (t === 'dark' || t === 'light') r.setAttribute('data-theme', t)
  var l = get('tapeapi.lang'); if (l !== 'zh' && l !== 'en') l = r.getAttribute('data-default-lang') === 'en' ? 'en' : 'zh'
  r.setAttribute('data-lang', l); r.setAttribute('lang', l === 'zh' ? 'zh-CN' : 'en')
})(document.documentElement)
