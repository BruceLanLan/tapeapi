#!/usr/bin/env node
// tapeapi-conform-run: check any program, in any language, against the vectors of @tapeapi/vectors. The program reads one
// JSON case per line on standard input ({"id","op","input"}) and writes one JSON result per line on standard output
// ({"id","output"}, or {"id","skip":"why"}, or {"id","error":"message"}). See IMPLEMENTING.md.
// tapeapi-conform-run：用 @tapeapi/vectors 的向量检查任何语言写的程序。程序从标准输入逐行读 JSON 用例，向标准输出逐行写 JSON 结果。
import { writeFileSync } from 'node:fs'
import { casesOf, caseLine, SUITES } from '../src/suites.js'
import { conform, exitCode } from '../src/run.js'

const USAGE = `usage: tapeapi-conform-run [options] -- <program> [arguments...]

  --suite <name>    run only this suite, or every suite under a prefix such as "passport" (repeatable)
  --list            print the suites with their case counts and exit
  --cases           print the case lines the program would receive and exit (no expected values)
  --allow-skip      answers {"id","skip"} do not make the run fail
  --timeout <s>     stop the program after this many seconds (default 120)
  --json <file>     also write the full result as JSON
  --max-diffs <n>   print at most n differing cases (default 50; 0 prints none)
  --quiet           print only the totals

Exit code: 0 when every selected case got exactly one answer equal to its vector; 1 otherwise; 2 on a usage error.
`

const show = (x) => (x === undefined ? '(absent)' : JSON.stringify(x)?.slice(0, 300))

async function main(argv, { out = (s) => process.stdout.write(s), err = (s) => process.stderr.write(s) } = {}) {
  const only = []
  let list = false, dump = false, allowSkip = false, timeout = 120, json = null, maxDiffs = 50, quiet = false, cmd = null
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--') { cmd = argv.slice(i + 1); break }
    else if (a === '--suite' && argv[i + 1]) only.push(argv[++i])
    else if (a === '--list') list = true
    else if (a === '--cases') dump = true
    else if (a === '--allow-skip') allowSkip = true
    else if (a === '--timeout' && /^\d+$/.test(argv[i + 1] ?? '')) timeout = Number(argv[++i])
    else if (a === '--json' && argv[i + 1]) json = argv[++i]
    else if (a === '--max-diffs' && /^\d+$/.test(argv[i + 1] ?? '')) maxDiffs = Number(argv[++i])
    else if (a === '--quiet') quiet = true
    else if (a === '--help' || a === '-h') { out(USAGE); return 0 }
    else { err(`unknown option: ${a}\n${USAGE}`); return 2 }
  }
  const sel = casesOf(only)
  if (sel.unknown.length) { err(`no such suite: ${sel.unknown.join(', ')} (see --list)\n`); return 2 }
  if (list) {
    for (const s of sel.suites) out(`${s.name.padEnd(30)} ${String(sel.cases.filter((c) => c.suite === s.name).length).padStart(4)}  ${s.text}  (${s.file})\n`)
    out(`${sel.cases.length} cases in ${sel.suites.length} suites; ${sel.notRun.length} vector entries cannot be carried as JSON and are not run\n`)
    return 0
  }
  if (dump) { for (const c of sel.cases) out(caseLine(c) + '\n'); return 0 }
  if (!cmd || cmd.length === 0) { err(`no program given\n${USAGE}`); return 2 }

  const run = await conform({ cases: sel.cases, command: cmd[0], args: cmd.slice(1), timeoutMs: timeout * 1000 })
  const textOf = new Map(SUITES.map((s) => [s.name, s.text]))
  if (!quiet) {
    const bad = run.results.filter((r) => r.status === 'fail' || r.status === 'missing')
    for (const r of bad.slice(0, maxDiffs)) {
      const head = `${r.status === 'missing' ? 'MISSING' : 'DIFF'} ${r.id}  [${textOf.get(r.suite)}]`
      if (r.status === 'missing') { out(`${head}: no answer\n`); continue }
      out(`${head}\n`)
      for (const d of r.diffs) out(`    ${d.field}: expected ${show(d.expected)}\n    ${' '.repeat(d.field.length)}  got      ${show(d.got)}\n`)
    }
    if (bad.length > maxDiffs) out(`... ${bad.length - maxDiffs} more\n`)
    for (const p of run.protocol) out(`PROTOCOL ${p}\n`)
    if ((run.protocol.length || bad.length) && run.stderr.trim()) out(`--- standard error of the program (first lines)\n${run.stderr.split('\n').slice(0, 20).join('\n')}\n`)
    const per = new Map()
    for (const r of run.results) { const t = per.get(r.suite) ?? { pass: 0, other: 0 }; r.status === 'pass' ? t.pass++ : t.other++; per.set(r.suite, t) }
    for (const [s, t] of per) out(`  ${s.padEnd(30)} ${t.pass}/${t.pass + t.other}\n`)
  }
  const c = run.counts
  out(`${c.pass} equal, ${c.fail} differ, ${c.missing} unanswered, ${c.skip} skipped, of ${c.total} cases; ${c.protocol} protocol problems; ${sel.notRun.length} vector entries not run\n`)
  if (json) writeFileSync(json, JSON.stringify({ counts: c, protocol: run.protocol, notRun: sel.notRun, results: run.results }, null, 2) + '\n')
  return exitCode(run, { allowSkip })
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code }, (e) => { process.stderr.write(`${e?.stack ?? e}\n`); process.exitCode = 2 })
