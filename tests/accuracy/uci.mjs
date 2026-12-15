// Minimal UCI driver for the accuracy harness. It runs the same Stockfish.js
// builds the extension ships (node_modules/stockfish/bin), one Node child
// process per engine, speaking UCI over stdin and stdout.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const BUILDS = {
  lite: resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19-lite-single.js'),
  full: resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19-single.js'),
  'full-threaded': resolve(ROOT, 'node_modules/stockfish/bin/stockfish-19.js'),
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
    this.flavor = flavor
    this.child = spawn(process.execPath, [BUILDS[flavor]], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.buffer = ''
    this.waiters = []
    this.listeners = new Set()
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
    return new Promise((resolve) => this.waiters.push({ test, resolve }))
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
    try {
      this.send('quit')
    } catch {}
    setTimeout(() => this.child.kill(), 500).unref()
  }
}
