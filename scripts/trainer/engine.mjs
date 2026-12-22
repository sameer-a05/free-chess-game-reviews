#!/usr/bin/env node
// Full-strength Stockfish checks for Opening Trainer owner moves (contract: Build records).
//
// Library:
//   import { check, readCache, cacheKey } from './engine.mjs'
//   await check([{ key, uci }], { depth: 20 })  // fills src/trainer/repertoires/engine.json
//
// CLI (always through the shared lock):
//   node scripts/heavy.mjs "content: engine" -- node scripts/trainer/engine.mjs items.json [--depth 20] [--workers 8] [--file src/trainer/repertoires/<id>.engine.json]
//   items.json is an array of { key, uci }; key is the 4-field FEN. Every move must be legal
//   in its position: an illegal one throws before any search (Stockfish would ignore it).
//
// For each item the engine searches the position openly (best move and score) and, if
// the owner move is different, searches again with `searchmoves <uci>`. Scores are in
// centipawns for the side to move; mate is +/-(100000 - distance). Each search starts
// with ucinewgame on one thread and a fixed hash, so results do not depend on order.
// The cache is written every few results, so an interrupted run resumes where it stopped.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync, realpathSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const CACHE = join(ROOT, 'src/trainer/repertoires/engine.json')
const ENGINE = join(ROOT, 'node_modules/stockfish/bin/stockfish-19-single.js')
export const ENGINE_NAME = 'Stockfish 19 WASM (single, NNUE)'
const HASH_MB = 64
const MATE = 100000

export const cacheKey = (key, uci) => `${key}|${uci}`

export function readCache(file = CACHE) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
}

export function writeCache(cache, file = CACHE) {
  const sorted = {}
  for (const k of Object.keys(cache).sort()) sorted[k] = cache[k]
  writeFileSync(file + '.tmp', JSON.stringify(sorted, null, 1) + '\n')
  renameSync(file + '.tmp', file)
}

export class Uci {
  constructor() {
    this.proc = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'inherit'] })
    this.buf = ''
    this.waiters = []
    this.proc.stdout.on('data', (d) => {
      this.buf += d
      let i
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim()
        this.buf = this.buf.slice(i + 1)
        for (const w of [...this.waiters]) w(line)
      }
    })
  }
  send(cmd) {
    this.proc.stdin.write(cmd + '\n')
  }
  until(pred, onLine) {
    return new Promise((res) => {
      const w = (line) => {
        onLine?.(line)
        if (pred(line)) {
          this.waiters = this.waiters.filter((x) => x !== w)
          res(line)
        }
      }
      this.waiters.push(w)
    })
  }
  async init() {
    this.send('uci')
    await this.until((l) => l === 'uciok')
    this.send('setoption name Threads value 1')
    this.send(`setoption name Hash value ${HASH_MB}`)
    this.send('isready')
    await this.until((l) => l === 'readyok')
  }
  async search(fen, depth, uci) {
    this.send('ucinewgame')
    this.send('isready')
    await this.until((l) => l === 'readyok')
    this.send(`position fen ${fen}`)
    let score = null
    let reached = 0
    let pv = null
    const done = this.until(
      (l) => l.startsWith('bestmove'),
      (l) => {
        if (!l.startsWith('info ') || !l.includes(' score ') || l.includes(' upperbound') || l.includes(' lowerbound')) return
        const m = /\bdepth (\d+)\b.*\bscore (cp|mate) (-?\d+)/.exec(l)
        if (!m || / multipv (?!1\b)/.test(l)) return
        reached = Number(m[1])
        const v = Number(m[3])
        score = m[2] === 'cp' ? v : v > 0 ? MATE - v : -MATE - v
        const p = / pv (\S+)/.exec(l)
        if (p) pv = p[1]
      },
    )
    this.send(`go depth ${depth}${uci ? ` searchmoves ${uci}` : ''}`)
    const line = await done
    const best = line.split(' ')[1]
    if (score === null || reached < depth) throw new Error(`search of ${fen} ended at depth ${reached}`)
    return { best: best && best !== '(none)' ? best : pv, cp: score, depth: reached }
  }
  quit() {
    try {
      this.send('quit')
      this.proc.stdin.end()
    } catch {}
  }
}

/** Throws unless `uci` is a legal move in the position `key` (4-field FEN). */
export function assertLegal(key, uci) {
  let ok = false
  try {
    const board = new Chess(`${key} 0 1`)
    ok = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })?.lan === uci
  } catch {}
  if (!ok) throw new Error(`illegal move ${uci} in ${key}`)
}

/** Fills the cache for every { key, uci } missing at the requested depth. Returns the cache. */
export async function check(items, { depth = 20, workers, file = CACHE, log = console.error } = {}) {
  const cache = readCache(file)
  const todo = []
  const seen = new Set()
  for (const { key, uci } of items) {
    const k = cacheKey(key, uci)
    if (seen.has(k)) continue
    seen.add(k)
    assertLegal(key, uci)
    const hit = cache[k]
    if (hit && hit.depth >= depth && hit.engine === ENGINE_NAME) continue
    todo.push({ key, uci, k })
  }
  if (!todo.length) return cache
  const n = Math.max(1, Math.min(workers ?? Math.max(1, availableParallelism() - 2), todo.length, 10))
  log(`[engine] ${todo.length} owner moves to check at depth ${depth} with ${n} engines`)
  let next = 0
  let done = 0
  let dirty = 0
  const t0 = Date.now()
  let failed = false
  const run = async () => {
    const e = new Uci()
    try {
      await e.init()
      while (!failed && next < todo.length) {
        const item = todo[next++]
        const fen = `${item.key} 0 1`
        const open = await e.search(fen, depth)
        const forced = open.best === item.uci ? open : await e.search(fen, depth, item.uci)
        if (failed) break
        cache[item.k] = { engine: ENGINE_NAME, depth, best: open.best, bestCp: open.cp, moveCp: forced.cp }
        done++
        if (++dirty >= 10) {
          writeCache(cache, file)
          dirty = 0
        }
        if (done % 25 === 0 || done === todo.length) {
          const rate = (Date.now() - t0) / done / 1000
          log(`[engine] ${done}/${todo.length} (${rate.toFixed(1)} s each across engines, ~${(((todo.length - done) * rate) / 60).toFixed(1)} min left)`)
        }
      }
    } catch (err) {
      failed = true
      throw err
    } finally {
      e.quit()
    }
  }
  try {
    await Promise.all(Array.from({ length: n }, run))
  } finally {
    writeCache(cache, file)
  }
  return cache
}

const isMain = () => {
  try {
    return !!process.argv[1] && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMain()) {
  const args = process.argv.slice(2)
  const opt = (name, d) => {
    const i = args.indexOf(name)
    return i >= 0 ? Number(args[i + 1]) : d
  }
  const fi = args.indexOf('--file')
  const out = fi >= 0 ? resolve(args[fi + 1]) : CACHE
  const file = args.find((a, i) => !a.startsWith('--') && !/^\d+$/.test(a) && args[i - 1] !== '--file')
  if (!file) {
    console.error('usage: node scripts/trainer/engine.mjs items.json [--depth 20] [--workers 8] [--file <cache.json>]')
    process.exit(2)
  }
  const items = JSON.parse(readFileSync(file, 'utf8'))
  await check(items, { depth: opt('--depth', 20), workers: opt('--workers', undefined), file: out })
}
