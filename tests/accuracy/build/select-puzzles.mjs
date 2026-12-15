// Pick tactics from a decompressed prefix of the Lichess puzzle database (CC0).
// node tests/accuracy/build/select-puzzles.mjs <lichess_db_puzzle.csv prefix> > tactics.json
// A puzzle's FEN is the position before the opponent's move. The first UCI move
// in Moves is the opponent's; the answer is the second move.
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const BANDS = [800, 1050, 1300, 1550, 1800, 2050, 2300, 2550, 2800]
const PER_BAND = 10
const MAX_MATES_PER_BAND = 3

const rows = readFileSync(process.argv[2], 'utf8').split('\n').slice(1)
const picked = BANDS.slice(0, -1).map(() => [])
let mates = BANDS.map(() => 0)
for (const row of rows) {
  const [id, fen, moves, rating, deviation, popularity, plays, themes, url] = row.split(',')
  if (!url) continue
  const r = Number(rating)
  const band = BANDS.findIndex((low, i) => r >= low && r < BANDS[i + 1])
  if (band < 0 || picked[band].length >= PER_BAND) continue
  if (Number(deviation) > 90 || Number(popularity) < 80 || Number(plays) < 500) continue
  const list = moves.split(' ')
  const tags = themes.split(' ')
  const mate = tags.some((t) => t.startsWith('mate'))
  if (mate && mates[band] >= MAX_MATES_PER_BAND) continue
  const board = new Chess(fen)
  const prevFen = board.fen()
  board.move(list[0])
  const puzzleFen = board.fen()
  let answers = [list[1]]
  if (list.length === 2 && tags.includes('mateIn1')) {
    // Lichess accepts any checkmate on a puzzle's last move.
    answers = board
      .moves({ verbose: true })
      .filter((m) => {
        board.move(m)
        const mated = board.isCheckmate()
        board.undo()
        return mated
      })
      .map((m) => m.from + m.to + (m.promotion ?? ''))
    if (!answers.includes(list[1])) throw new Error('mate answer mismatch ' + id)
  }
  if (mate) mates[band]++
  picked[band].push({
    id: 'puzzle-' + id,
    fen: puzzleFen,
    answers,
    category: 'tactic',
    rating: r,
    themes: tags,
    prev: { fen: prevFen, uci: list[0] },
    source: 'Lichess puzzle ' + id + ' (https://lichess.org/training/' + id + ')',
    license: 'CC0-1.0',
  })
}
const out = picked.flat()
console.error('picked', out.length, 'per band', picked.map((b) => b.length).join(','))
console.log(JSON.stringify(out, null, 1))
