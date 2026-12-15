// Reference answers for quiet middlegame positions: what the full Stockfish 19
// build (stockfish.js 19.0.2, the large NNUE net) plays at a high depth with two
// lines. A position is kept only if the best move is a quiet move (no capture,
// check or promotion), the evaluation is within +-2.5 pawns, the best move leads the
// second by at least 40 centipawns, and the best move did not change over the
// last three completed depths.
// node tests/accuracy/build/reference-full.mjs <candidates.json> <cache.json> <out.json> <screenDepth> <deepDepth> <want> [threads]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { Chess } from 'chess.js'
import { UciEngine, parseInfo } from '../uci.mjs'

const [input, cachePath, output] = process.argv.slice(2)
const screenDepth = Number(process.argv[5])
const deepDepth = Number(process.argv[6])
const want = Number(process.argv[7])
const threads = Number(process.argv[8] || 10)
const GAP = 40
const LIMIT = 250
const { quiet } = JSON.parse(readFileSync(input, 'utf8'))
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {}
const save = () => writeFileSync(cachePath, JSON.stringify(cache))

const engine = await new UciEngine('full-threaded').init({ hash: 512, threads, multipv: 2 })
const quietMove = (fen, uci) => {
  const board = new Chess(fen)
  const move = board.move(uci)
  return !move.captured && !move.promotion && !board.inCheck()
}
function verdict(fen, result) {
  const [a, b] = result.lines
  if (!a || !b || a.scoreType !== 'cp' || b.scoreType !== 'cp') return 'mate or one line'
  if (Math.abs(a.score) > LIMIT) return 'eval ' + a.score
  if (a.score - b.score < GAP) return 'gap ' + (a.score - b.score)
  if (!quietMove(fen, result.bestmove)) return 'not quiet'
  return 'ok'
}

const kept = []
const started = performance.now()
for (const c of quiet) {
  if (kept.length >= want) break
  if (performance.now() - started > Number(process.env.MAX_SECONDS || Infinity) * 1000) break
  const key = c.fen
  cache[key] ??= {}
  if (!cache[key].screen) {
    await engine.newGame()
    const r = await engine.search(c.fen, { depth: screenDepth })
    cache[key].screen = { depth: r.depth, bestmove: r.bestmove, lines: r.lines.map(({ pv, ...l }) => ({ ...l, pv: pv.slice(0, 6) })), ms: Math.round(r.ms) }
    save()
  }
  if (verdict(c.fen, cache[key].screen) !== 'ok') continue
  if (!cache[key].deep || cache[key].deep.depth < deepDepth) {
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
    cache[key].deep = { depth: r.depth, bestmove: r.bestmove, lines: r.lines.map(({ pv, ...l }) => ({ ...l, pv: pv.slice(0, 8) })), byDepth, ms: Math.round(r.ms) }
    save()
    console.error(c.id, 'd' + r.depth, r.bestmove, verdict(c.fen, cache[key].deep), Math.round(r.ms) + ' ms', 'elapsed', Math.round((performance.now() - started) / 1000) + ' s')
  }
  const deep = cache[key].deep
  if (deep.depth < deepDepth || verdict(c.fen, deep) !== 'ok') continue
  const last = [deepDepth - 2, deepDepth - 1, deepDepth].map((d) => deep.byDepth[d])
  if (!last.every((m) => m === deep.bestmove)) continue
  kept.push({
    id: 'quiet-' + c.id.replace(/^game-/, ''),
    fen: c.fen,
    answers: [deep.bestmove],
    category: 'quiet',
    reference: {
      engine: 'Stockfish 19 full (stockfish.js 19.0.2, nn-1a298aa575a0), ' + threads + ' threads, 512 MB hash, MultiPV 2',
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
console.error('kept', kept.length, 'of', quiet.length, 'candidates; elapsed', Math.round((performance.now() - started) / 1000), 's')
writeFileSync(output, JSON.stringify(kept, null, 1))
