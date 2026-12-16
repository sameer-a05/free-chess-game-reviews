// A small fixed-time engine match: Stockfish.js 19 Lite vs full, both single-threaded,
// same move time, same hash. Openings are the positions after 8 plies of rated Lichess
// games (CC0 database sample) where both players were rated at least 2000; each opening
// is played twice with colors swapped. Run it through the CPU lock.
// node tests/accuracy/match.mjs <games.pgn> <pairs> <movetimeMs> <parallel> <out.jsonl>
import { readFileSync, appendFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { UciEngine, machine } from './uci.mjs'

const [pgnPath, pairsArg, movetimeArg, parallelArg, out] = process.argv.slice(2)
if (!pgnPath || !(Number(pairsArg) > 0) || !(Number(movetimeArg) > 0) || !(Number(parallelArg) > 0) || !out) {
  console.error('usage: node tests/accuracy/match.mjs <games.pgn> <pairs> <movetimeMs> <parallel> <out.jsonl>')
  process.exit(2)
}
const host = machine()
const pairs = Number(pairsArg)
const movetime = Number(movetimeArg)
const parallel = Number(parallelArg)
const MAX_PLIES = 400

// Openings
const openings = []
const seen = new Set()
for (const game of readFileSync(pgnPath, 'utf8').split(/\n(?=\[Event )/)) {
  if (openings.length >= pairs) break
  const elo = (c) => Number(new RegExp('\\[' + c + 'Elo "(\\d+)"').exec(game)?.[1])
  if (!(Math.min(elo('White'), elo('Black')) >= 2000)) continue
  const sans = game.slice(game.indexOf('\n\n')).replace(/\{[^}]*\}/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/[?!]+/g, '').trim().split(/\s+/)
  if (sans.length < 20) continue
  const board = new Chess()
  try {
    for (const san of sans.slice(0, 8)) board.move(san)
  } catch {
    continue
  }
  const key = board.fen().split(' ').slice(0, 4).join(' ')
  if (seen.has(key)) continue
  seen.add(key)
  openings.push(board.fen())
}
console.error('openings', openings.length, 'movetime', movetime, 'parallel', parallel)

async function play(fen, white, black) {
  const board = new Chess(fen)
  const engines = { w: white, b: black }
  const scores = [] // mover's score in centipawns (mate = +-100000), per ply
  await white.newGame()
  await black.newGame()
  let result, reason
  while (!result) {
    if (board.isCheckmate()) (result = board.turn() === 'w' ? '0-1' : '1-0'), (reason = 'mate')
    else if (board.isDraw() || board.isStalemate()) (result = '1/2-1/2'), (reason = 'rules')
    else if (board.history().length >= MAX_PLIES) (result = '1/2-1/2'), (reason = 'length')
    if (result) break
    const engine = engines[board.turn()]
    const r = await engine.search(board.fen(), { movetime })
    const line = r.lines[0]
    const score = line ? (line.scoreType === 'mate' ? Math.sign(line.score || -1) * 100000 : line.score) : 0
    scores.push(score)
    board.move(r.bestmove)
    // Adjudicate a win when both engines agreed for 3 moves each: the last mover's
    // scores all >= +10 pawns and the other side's all <= -10 pawns, or the reverse.
    const last = scores.slice(-6)
    const lastMover = board.turn() === 'w' ? 'b' : 'w'
    const decided = (sign) => last.length === 6 && last.every((v, i) => (i % 2 === 1 ? v : -v) * sign >= 1000)
    if (decided(1) || decided(-1)) {
      const winner = decided(1) ? lastMover : lastMover === 'w' ? 'b' : 'w'
      ;(result = winner === 'w' ? '1-0' : '0-1'), (reason = 'adjudicated win')
    } else if (board.history().length >= 80 && scores.slice(-8).length === 8 && scores.slice(-8).every((s) => Math.abs(s) <= 10)) {
      ;(result = '1/2-1/2'), (reason = 'adjudicated draw')
    }
  }
  return { result, reason, plies: board.history().length }
}

const jobs = openings.flatMap((fen, i) => [
  { pair: i, fen, liteColor: 'w' },
  { pair: i, fen, liteColor: 'b' },
])
let next = 0
const started = performance.now()
async function lane() {
  const lite = await new UciEngine('lite').init({ hash: 16 })
  const full = await new UciEngine('full').init({ hash: 16 })
  while (next < jobs.length) {
    const job = jobs[next++]
    const [white, black] = job.liteColor === 'w' ? [lite, full] : [full, lite]
    const game = await play(job.fen, white, black)
    const liteScore = game.result === '1/2-1/2' ? 0.5 : (game.result === '1-0') === (job.liteColor === 'w') ? 1 : 0
    appendFileSync(out, JSON.stringify({ ...job, movetime, ...game, liteScore, machine: host }) + '\n')
  }
  lite.quit()
  full.quit()
}
await Promise.all(Array.from({ length: parallel }, lane))
console.error('done in', Math.round((performance.now() - started) / 1000), 's')
process.exit(0)
