// Time-to-depth profile for the benchmark games, used to choose the per-position
// budget (C2). Runs Stockfish 19 Lite (single-threaded WASM, same build as the
// extension) in Node, one process per lane, each lane taking adjacent positions
// like the extension's pool. Hash and MultiPV match the primary search.
//
// node scripts/depth-profile.mjs [lanes=6] [depth=18] [games=40,80,110]
//
// Output: one JSON line per position with the elapsed ms (`at[d]`) and the node
// count (`nodes[d]`) at which each depth completed, plus the best move and score
// at each depth, so time or node budgets can be simulated offline. CPU-heavy: run it through the CPU lock.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const lanes = Number(process.argv[2] || 6)
const depth = Number(process.argv[3] || 18)
const games = (process.argv[4] || '40,80,110').split(',')
const engineFile = process.env.ENGINE || 'node_modules/stockfish/bin/stockfish-19-lite-single.js'
const hash = Number(process.env.HASH || 32)

function positions(plies) {
  const pgn = readFileSync('tests/fixtures/benchmark/' + plies + '.pgn', 'utf8')
  const chess = new Chess()
  chess.loadPgn(pgn)
  const moves = chess.history()
  const replay = new Chess()
  const fens = [replay.fen()]
  for (const m of moves) {
    replay.move(m)
    if (replay.isGameOver()) break
    fens.push(replay.fen())
  }
  return fens.map((fen, index) => ({ game: plies, index, fen }))
}

class Uci {
  constructor() {
    this.proc = spawn(process.execPath, [engineFile], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.buffer = ''
    this.listeners = []
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk
      let n
      while ((n = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, n).trim()
        this.buffer = this.buffer.slice(n + 1)
        for (const l of [...this.listeners]) l(line)
      }
    })
  }
  send(cmd) {
    this.proc.stdin.write(cmd + '\n')
  }
  until(test) {
    return new Promise((resolve) => {
      const l = (line) => {
        if (test(line)) {
          this.listeners.splice(this.listeners.indexOf(l), 1)
          resolve(line)
        }
      }
      this.listeners.push(l)
    })
  }
  async init() {
    this.send('uci')
    await this.until((l) => l === 'uciok')
    this.send('setoption name Hash value ' + hash)
    this.send('setoption name MultiPV value 1')
    this.send('isready')
    await this.until((l) => l === 'readyok')
    this.send('ucinewgame')
  }
  async search(fen) {
    const at = {}
    const nodes = {}
    const best = {}
    const score = {}
    const start = performance.now()
    const l = (line) => {
      if (!line.startsWith('info ') || /\b(upperbound|lowerbound)\b/.test(line)) return
      const d = /\bdepth (\d+)/.exec(line)
      const s = /\bscore (cp|mate) (-?\d+)/.exec(line)
      const pv = /\bpv (\S+)/.exec(line)
      if (!d || !s || !pv) return
      at[d[1]] = Math.round(performance.now() - start)
      const n = /\bnodes (\d+)/.exec(line)
      if (n) nodes[d[1]] = Number(n[1])
      best[d[1]] = pv[1]
      score[d[1]] = (s[1] === 'mate' ? '#' : '') + s[2]
    }
    this.listeners.push(l)
    this.send('position fen ' + fen)
    this.send('go depth ' + depth)
    await this.until((line) => line.startsWith('bestmove'))
    this.listeners.splice(this.listeners.indexOf(l), 1)
    return { ms: Math.round(performance.now() - start), at, nodes, best, score }
  }
}

const jobs = games.flatMap(positions)
let next = 0
async function lane(id) {
  const engine = new Uci()
  await engine.init()
  while (next < jobs.length) {
    const chunk = jobs.slice(next, next + 3)
    next += 3
    for (const job of chunk) {
      const result = await engine.search(job.fen)
      console.log(JSON.stringify({ lane: id, game: job.game, index: job.index, ...result }))
    }
  }
  engine.proc.kill()
}
await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)))
