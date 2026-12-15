#!/usr/bin/env node
// Shared CPU lock for heavy commands (Playwright e2e, npm run verify, benchmarks,
// accuracy-suite runs). Agents working in parallel worktrees run these one at a time,
// so no timing is ever measured while another agent's browsers or engines are busy.
//
//   node scripts/heavy.mjs "<agent: what>" -- npm run verify
//   node scripts/heavy.mjs --status
//
// The lock file sits in the repository's shared git directory, so every worktree of
// this clone uses the same lock. Override with FCR_CPU_LOCK=/path/to/cpu.lock.
// A lock whose owner process is gone is removed automatically.
import { spawn, execFileSync } from 'node:child_process'
import { openSync, writeSync, closeSync, readFileSync, unlinkSync, appendFileSync } from 'node:fs'
import { hostname, tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const POLL_MS = 2000
const REPORT_MS = 30000

function lockPath() {
  if (process.env.FCR_CPU_LOCK) return resolve(process.env.FCR_CPU_LOCK)
  try {
    const here = dirname(fileURLToPath(import.meta.url))
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
      cwd: here,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    if (common) return join(common, 'fcr-cpu.lock')
  } catch {}
  return join(tmpdir(), 'fcr-cpu.lock')
}

const LOCK = lockPath()
const LOG = LOCK.replace(/\.lock$/, '') + '.log'

function readOwner() {
  try {
    return JSON.parse(readFileSync(LOCK, 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    return { corrupt: true }
  }
}

function alive(owner) {
  if (!owner || owner.corrupt || typeof owner.pid !== 'number') return false
  if (owner.host && owner.host !== hostname()) return true // can't check another machine; assume live
  try {
    process.kill(owner.pid, 0)
    return true
  } catch (e) {
    return e.code === 'EPERM'
  }
}

function describe(owner) {
  const mins = ((Date.now() - Date.parse(owner.started)) / 60000).toFixed(1)
  return `"${owner.label}" (pid ${owner.pid}, ${mins} min)`
}

function tryAcquire(label, retry = true) {
  const owner = { pid: process.pid, host: hostname(), label, started: new Date().toISOString() }
  try {
    const fd = openSync(LOCK, 'wx')
    writeSync(fd, JSON.stringify(owner))
    closeSync(fd)
    return true
  } catch (e) {
    if (e.code !== 'EEXIST') throw e
  }
  const current = readOwner()
  if (current && !alive(current)) {
    // Stale: the owner died without releasing. Remove it and race for it once more.
    try {
      unlinkSync(LOCK)
      console.error(`[heavy] removed stale lock ${current.corrupt ? '(unreadable)' : describe(current)}`)
    } catch {}
    return retry && tryAcquire(label, false)
  }
  return false
}

let held = false
function release() {
  if (!held) return
  held = false
  const current = readOwner()
  if (current && current.pid === process.pid) {
    try {
      unlinkSync(LOCK)
    } catch {}
  }
}

function log(entry) {
  try {
    appendFileSync(LOG, JSON.stringify(entry) + '\n')
  } catch {}
}

const args = process.argv.slice(2)
if (args[0] === '--status') {
  const owner = readOwner()
  if (!owner) console.log(`free (${LOCK})`)
  else if (!alive(owner)) console.log(`stale: ${owner.corrupt ? 'unreadable lock' : describe(owner)} (${LOCK})`)
  else console.log(`held by ${describe(owner)} (${LOCK})`)
  process.exit(0)
}

const sep = args.indexOf('--')
if (sep !== 1 || args.length < 3) {
  console.error('usage: node scripts/heavy.mjs "<agent: what>" -- <command> [args...]')
  console.error('       node scripts/heavy.mjs --status')
  process.exit(2)
}
const label = args[0]
const [cmd, ...cmdArgs] = args.slice(2)

const waitStart = Date.now()
let lastReport = 0
while (!tryAcquire(label)) {
  if (Date.now() - lastReport >= REPORT_MS) {
    const owner = readOwner()
    if (owner && !owner.corrupt) console.error(`[heavy] waiting for ${describe(owner)}`)
    lastReport = Date.now()
  }
  await new Promise((r) => setTimeout(r, POLL_MS))
}
held = true
const waited = Date.now() - waitStart
console.error(`[heavy] lock acquired for "${label}" after ${(waited / 1000).toFixed(0)} s`)

const runStart = Date.now()
const child = spawn(cmd, cmdArgs, { stdio: 'inherit', shell: process.platform === 'win32' })
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    child.kill(sig)
  })
}
process.on('exit', release)

child.on('error', (e) => {
  console.error(`[heavy] could not start ${cmd}: ${e.message}`)
  release()
  process.exit(127)
})
child.on('exit', (code, signal) => {
  const ran = Date.now() - runStart
  log({ label, cmd: [cmd, ...cmdArgs].join(' '), waitedMs: waited, ranMs: ran, code, signal, at: new Date().toISOString() })
  release()
  console.error(`[heavy] released after ${(ran / 1000).toFixed(0)} s (exit ${code ?? signal})`)
  process.exit(code ?? 1)
})
