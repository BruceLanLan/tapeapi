// Run a program under test against the cases: one JSON case per line on its standard input, one JSON result per line on
// its standard output, matched by id. Every case must get exactly one answer; anything else is counted, never passed.
// 让被测程序跑这些用例：标准输入每行一个 JSON 用例，标准输出每行一个 JSON 结果，按 id 对应。每个用例必须恰好得到一个回答；
// 其他情况都计数，绝不算对。
import { spawn } from 'node:child_process'
import { caseLine, diff } from './suites.js'

const MAX_STDERR = 64 * 1024

/**
 * @param {object} o
 * @param {Array} o.cases from casesOf()
 * @param {string} o.command the program; o.args its arguments (never through a shell)
 * @param {number} [o.timeoutMs] the whole run; the program is killed after it
 * @returns {Promise<{results: Array, protocol: string[], counts: object, exit: object, stderr: string}>}
 */
export function conform({ cases, command, args = [], timeoutMs = 120_000, cwd, env }) {
  return new Promise((resolve) => {
    const byId = new Map(cases.map((c) => [c.id, c]))
    const answers = new Map()
    const protocol = []
    let stderr = '', buf = '', timedOut = false, spawnError = null
    const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] })
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL') }, timeoutMs)
    const onLine = (line) => {
      if (line.trim() === '') return
      let r
      try { r = JSON.parse(line) } catch { protocol.push(`not JSON: ${line.slice(0, 200)}`); return }
      if (!r || typeof r !== 'object' || Array.isArray(r) || typeof r.id !== 'string') { protocol.push(`no string id: ${line.slice(0, 200)}`); return }
      if (!byId.has(r.id)) { protocol.push(`answer for an unknown case: ${r.id}`); return }
      if (answers.has(r.id)) { protocol.push(`second answer for ${r.id}`); answers.set(r.id, { duplicate: true }); return }
      answers.set(r.id, r)
    }
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1) } })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (d) => { if (stderr.length < MAX_STDERR) stderr += d.slice(0, MAX_STDERR - stderr.length) })
    child.on('error', (e) => { spawnError = e })
    // A program that stops reading early closes the pipe: what it did answer still counts. / 提前关闭输入的程序，已答的仍算。
    child.stdin.on('error', () => {})
    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (buf.trim() !== '') onLine(buf)
      if (spawnError) protocol.push(`could not start ${command}: ${spawnError.message}`)
      if (timedOut) protocol.push(`stopped after ${timeoutMs} ms`)
      else if (!spawnError && (code !== 0 || signal)) protocol.push(`the program exited with ${signal ? `signal ${signal}` : `code ${code}`}`)
      const results = cases.map((c) => {
        const a = answers.get(c.id)
        if (!a) return { id: c.id, suite: c.suite, status: 'missing' }
        if (a.duplicate) return { id: c.id, suite: c.suite, status: 'fail', diffs: [{ field: '(answer)', expected: 'one answer', got: 'two answers' }] }
        if (typeof a.skip === 'string' || a.skip === true) return { id: c.id, suite: c.suite, status: 'skip', why: typeof a.skip === 'string' ? a.skip : '' }
        if (typeof a.error === 'string') return { id: c.id, suite: c.suite, status: 'fail', diffs: [{ field: '(error)', expected: c.expected, got: a.error }] }
        const d = diff(c.expected, a.output)
        return d.length ? { id: c.id, suite: c.suite, status: 'fail', diffs: d } : { id: c.id, suite: c.suite, status: 'pass' }
      })
      const counts = { total: cases.length, pass: 0, fail: 0, skip: 0, missing: 0, protocol: protocol.length }
      for (const r of results) counts[r.status]++
      resolve({ results, protocol, counts, exit: { code, signal, timedOut }, stderr })
    })
    if (child.stdin.writable) {
      let i = 0
      const pump = () => {
        while (i < cases.length) { if (!child.stdin.write(caseLine(cases[i++]) + '\n')) { child.stdin.once('drain', pump); return } }
        child.stdin.end()
      }
      pump()
    }
  })
}

/**
 * Exit status of a run: 0 only when every case got an answer equal to its vector. Skips are allowed only on request, and
 * a run in which no case is equal is never 0. / 每个用例都得到与向量相同的回答才为 0；跳过须明确允许；没有一个相同的运行绝不为 0。
 */
export function exitCode(run, { allowSkip = false } = {}) {
  const c = run.counts
  return c.fail === 0 && c.missing === 0 && c.protocol === 0 && (allowSkip || c.skip === 0) && c.pass > 0 ? 0 : 1
}
