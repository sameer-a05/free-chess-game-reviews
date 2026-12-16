// Minimal UCI driver for the accuracy harness. It runs the same Stockfish.js
// builds the extension ships (node_modules/stockfish/bin), one Node child
// process per engine, speaking UCI over stdin and stdout.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cpus, totalmem, platform, arch } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/** The repository (or worktree) root. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const BUILDS = {
  lite: resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19-lite-single.js'),
  full: resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19-single.js'),
  'full-threaded': resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19.js'),
}

/** Machine label for every timing (contracts section 8): Mac and Ryzen numbers are
 * never compared. Override with FCR_MACHINE. */
export function machine() {
  if (process.env.FCR_MACHINE) return process.env.FCR_MACHINE
  const model = cpus()[0]?.model.trim() ?? 'unknown CPU'
  return `${model}, ${cpus().length} logical cores, ${Math.round(totalmem() / 2 ** 30)} GB, ${platform()}-${arch()}, Node ${process.version}`
}

/** Same filter as src/lib/engine.ts: ignore bound-only lines. */
export function parseInfo(message) {
  const depth = /\bdepth (\d+)/.exec(message)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(message)
  const pv = /\bpv (.+)$/.exec(message)
  if (!depth || !score || !pv || /\b(upperbound|lowerbound)\b/.test(message)) return
  return {
    depth: Number(depth[1]),
    scoreType: score[1],
    score: Number(score[2]),
    pv: pv[1].split(/\s+/),
    multipv: Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1),
    nodes: Number(/\bnodes (\d+)/.exec(message)?.[1] ?? 0),
  }
}

export class UciEngine {
  constructor(flavor = 'lite') {
    const file = BUILDS[flavor]
    if (!file) throw new Error('unknown engine ' + flavor + '; use ' + Object.keys(BUILDS).join(', '))
    if (!existsSync(file)) throw new Error(file + ' is missing; run npm ci')
    this.flavor = flavor
    this.child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.buffer = ''
    this.waiters = []
    this.listeners = new Set()
    this.exited = undefined
    // If the engine dies, fail every pending wait instead of hanging forever.
    const fail = (why) => {
      this.exited = why
      for (const waiter of this.waiters.splice(0)) waiter.reject(new Error(this.flavor + ' engine ' + why))
    }
    this.child.on('error', (e) => fail('failed: ' + e.message))
    this.child.on('exit', (code, signal) => fail('exited (' + (signal ?? code) + ')'))
    this.child.stdin.on('error', () => {}) // EPIPE after a crash; the exit handler reports it
    this.child.stdout.setEncoding('utf8')
    this.child.stdout.on('data', (chunk) => {
      this.buffer += chunk
      let at
      while ((at = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, at).trim()
        this.buffer = this.buffer.slice(at + 1)
        if (!line) continue
        for (const listener of this.listeners) listener(line)
        const waiter = this.waiters[0]
        if (waiter && waiter.test(line)) {
          this.waiters.shift()
          waiter.resolve(line)
        }
      }
    })
  }
  send(command) {
    this.child.stdin.write(command + '\n')
  }
  waitFor(test) {
    if (this.exited) return Promise.reject(new Error(this.flavor + ' engine ' + this.exited))
    return new Promise((resolve, reject) => this.waiters.push({ test, resolve, reject }))
  }
  async init({ hash = 32, threads = 1, multipv = 1 } = {}) {
    const started = performance.now()
    this.send('uci')
    await this.waitFor((l) => l === 'uciok')
    if (threads > 1) this.send('setoption name Threads value ' + threads)
    this.send('setoption name Hash value ' + hash)
    this.send('setoption name MultiPV value ' + multipv)
    this.multipv = multipv
    this.send('isready')
    await this.waitFor((l) => l === 'readyok')
    this.readyMs = performance.now() - started
    return this
  }
  async setMultiPV(multipv) {
    if (multipv === this.multipv) return
    this.send('setoption name MultiPV value ' + multipv)
    this.multipv = multipv
    this.send('isready')
    await this.waitFor((l) => l === 'readyok')
  }
  async newGame() {
    this.send('ucinewgame')
    this.send('isready')
    await this.waitFor((l) => l === 'readyok')
  }
  /** limit: { depth } | { movetime } | { nodes }. Returns the deepest complete line per multipv. */
  async search(fen, limit) {
    const lines = []
    const listen = (line) => {
      if (!line.startsWith('info ')) return
      const info = parseInfo(line)
      if (!info) return
      const prev = lines[info.multipv - 1]
      if (!prev || info.depth >= prev.depth) lines[info.multipv - 1] = info
    }
    this.listeners.add(listen)
    const go = Object.entries(limit).map(([k, v]) => k + ' ' + v).join(' ')
    const started = performance.now()
    this.send('position fen ' + fen)
    this.send('go ' + go)
    const done = await this.waitFor((l) => l.startsWith('bestmove '))
    const ms = performance.now() - started
    this.listeners.delete(listen)
    const bestmove = done.split(/\s+/)[1]
    return { bestmove, lines, ms, depth: lines[0]?.depth ?? 0 }
  }
  quit() {
    this.exited ??= 'quit'
    try {
      this.send('quit')
    } catch {}
    setTimeout(() => this.child.kill(), 500).unref()
  }
}
