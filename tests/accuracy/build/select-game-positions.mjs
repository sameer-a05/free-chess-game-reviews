// Candidate quiet middlegame and endgame positions from a decompressed prefix of a
// Lichess standard game database file (CC0). Answers are added later by
// reference-full.mjs (middlegame) and tablebase.mjs (endgames).
// node tests/accuracy/build/select-game-positions.mjs <games.pgn> <out.json>
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const text = readFileSync(process.argv[2], 'utf8')
const games = text.split(/\n(?=\[Event )/)
const ENDGAMES = Number(process.argv[4] || 250)
const quiet = []
const endgames = []
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
const pieces = (fen) => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length

for (const game of games) {
  if (quiet.length >= 300 && endgames.length >= ENDGAMES) break
  const tag = (name) => new RegExp('\\[' + name + ' "([^"]*)"\\]').exec(game)?.[1]
  const site = tag('Site')
  const id = site?.split('/').pop()
  const elo = Math.min(Number(tag('WhiteElo')), Number(tag('BlackElo')))
  const base = Number(tag('TimeControl')?.split('+')[0])
  if (!id || !Number.isFinite(elo) || !(base >= 180)) continue
  const movetext = game
    .slice(game.indexOf('\n\n'))
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/[?!]+/g, '')
    .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, '')
    .trim()
  const sans = movetext.split(/\s+/).filter(Boolean)
  const board = new Chess()
  const history = []
  try {
    for (const san of sans) {
      const fenBefore = board.fen()
      const move = board.move(san)
      history.push({ fenBefore, uci: move.from + move.to + (move.promotion ?? ''), fenAfter: board.fen(), capture: Boolean(move.captured) })
    }
  } catch {
    continue
  }
  const context = (i) => ({
    prev: { fen: history[i].fenBefore, uci: history[i].uci },
    next: history[i + 1]?.uci,
    fen: history[i].fenAfter,
  })
  // Quiet middlegame: one position per game, both players at least 1800.
  if (quiet.length < 300 && elo >= 1800 && history.length >= 70) {
    const i = 26 + (hash(id) % 30)
    const { fen } = context(i)
    const b = new Chess(fen)
    if (!history[i].capture && !b.inCheck() && pieces(fen) >= 16 && b.moves().length >= 15 && !b.isGameOver())
      quiet.push({ id: 'game-' + id + '-' + (i + 1), elo, ...context(i), source: site + '#' + (i + 1) })
  }
  // Endgame: a position shortly after the game first reaches seven or fewer pieces.
  if (endgames.length < ENDGAMES && elo >= 1200) {
    const first = history.findIndex((h) => pieces(h.fenAfter) <= 7)
    if (first < 0) continue
    const i = first + (hash(id) % 4)
    if (!history[i] || history.length <= i + 1) continue
    const { fen } = context(i)
    const b = new Chess(fen)
    if (fen.split(' ')[2] === '-' && !b.isGameOver() && b.moves().length >= 4)
      endgames.push({ id: 'game-' + id + '-' + (i + 1), elo, ...context(i), source: site + '#' + (i + 1) })
  }
}
console.error('quiet', quiet.length, 'endgames', endgames.length)
writeFileSync(process.argv[3], JSON.stringify({ quiet, endgames }, null, 1))
