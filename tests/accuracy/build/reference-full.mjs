// Reference answers for quiet middlegame positions: what the full Stockfish 19
// build (stockfish.js 19.0.2, the large NNUE net nn-1a298aa575a0) plays at a high
// depth with two lines. A position is kept only if the best move is a quiet move (no
// capture, check or promotion), the evaluation is within +-2.5 pawns, the best move
// leads the second by at least 40 centipawns, and the best move did not change over
// the last three completed depths (rules in select.mjs quietVerdict and stableBest).
// CPU-heavy: run it through the CPU lock (scripts/heavy.mjs). Results are cached
// per position, so it can be stopped (MAX_SECONDS=n) and resumed.
// node tests/accuracy/build/reference-full.mjs <candidates.json> <cache.json> <quiet.json> <screenDepth> <deepDepth> <count> [threads] [hashMb]
// Default threads: logical cores minus 2 (6 on an 8-core Apple M3). Default hash 512 MB.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { UciEngine, parseInfo, machine } from '../uci.mjs'
import { quietVerdict, stableBest } from './select.mjs'

const [input, cachePath, output] = process.argv.slice(2)
const screenDepth = Number(process.argv[5])
const deepDepth = Number(process.argv[6])
const want = Number(process.argv[7])
if (!input || !cachePath || !output || !(screenDepth > 0) || !(deepDepth > screenDepth) || !(want > 0)) {
  console.error('usage: node tests/accuracy/build/reference-full.mjs <candidates.json> <cache.json> <quiet.json> <screenDepth> <deepDepth> <count> [threads] [hashMb]')
  process.exit(2)
}
const threads = Number(process.argv[8] || Math.max(1, availableParallelism() - 2))
const hash = Number(process.argv[9] || 512)
const { quiet } = JSON.parse(readFileSync(input, 'utf8'))
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {}
const save = () => writeFileSync(cachePath, JSON.stringify(cache))
const host = machine()
const trim = (lines, n) => lines.map(({ pv, ...l }) => ({ ...l, pv: pv.slice(0, n) }))

const engine = await new UciEngine('full-threaded').init({ hash, threads, multipv: 2 })
console.error('full engine ready:', threads, 'threads,', hash, 'MB hash, on', host)
const kept = []
const started = performance.now()
const maxMs = Number(process.env.MAX_SECONDS || Infinity) * 1000
let stopped = false
for (const c of quiet) {
  if (kept.length >= want) break
  if (performance.now() - started > maxMs) {
    stopped = true
    break
  }
  const entry = (cache[c.fen] ??= {})
  if (!entry.screen) {
    await engine.newGame()
    const r = await engine.search(c.fen, { depth: screenDepth })
    entry.screen = { depth: r.depth, bestmove: r.bestmove, lines: trim(r.lines, 6), ms: Math.round(r.ms), threads, hash, machine: host }
    save()
  }
  if (quietVerdict(c.fen, entry.screen) !== 'ok') continue
  if (!entry.deep || entry.deep.depth < deepDepth) {
    await engine.newGame()
    // Track the best move at every completed depth for the stability check.
    const byDepth = {}
    const listen = (line) => {
      const info = line.startsWith('info ') && parseInfo(line)
      if (info && info.multipv === 1) byDepth[info.depth] = info.pv[0]
    }
    engine.listeners.add(listen)
    const r = await engine.search(c.fen, { depth: deepDepth })
    engine.listeners.delete(listen)
    entry.deep = { depth: r.depth, bestmove: r.bestmove, lines: trim(r.lines, 8), byDepth, ms: Math.round(r.ms), threads, hash, machine: host }
    save()
    console.error(c.id, 'd' + r.depth, r.bestmove, quietVerdict(c.fen, entry.deep), Math.round(r.ms) + ' ms', 'elapsed', Math.round((performance.now() - started) / 1000) + ' s')
  }
  const deep = entry.deep
  if (deep.depth < deepDepth || quietVerdict(c.fen, deep) !== 'ok' || !stableBest(deep.byDepth, deepDepth, deep.bestmove)) continue
  kept.push({
    id: 'quiet-' + c.id.replace(/^game-/, ''),
    fen: c.fen,
    answers: [deep.bestmove],
    category: 'quiet',
    reference: {
      engine: `Stockfish 19 full (stockfish.js 19.0.2, nn-1a298aa575a0), ${deep.threads} threads, ${deep.hash} MB hash, MultiPV 2`,
      machine: deep.machine,
      depth: deep.depth,
      score: deep.lines[0].score,
      gap: deep.lines[0].score - deep.lines[1].score,
      second: deep.lines[1].pv[0],
    },
    prev: c.prev,
    next: c.next,
    source: 'Lichess game ' + c.source + '; answer is the full-engine reference move, not an independent ground truth',
    license: 'CC0-1.0',
  })
}
engine.quit()
console.error('kept', kept.length, 'of', want, 'from', quiet.length, 'candidates; elapsed', Math.round((performance.now() - started) / 1000), 's', stopped ? '(stopped at MAX_SECONDS; rerun to resume)' : '')
writeFileSync(output, JSON.stringify(kept, null, 1) + '\n')
if (!stopped && kept.length < want) console.error('warning: not enough quiet positions; select more candidates and rerun')
