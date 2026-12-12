// Pass the directory containing the five CC0 TSV files from lichess-org/chess-openings.
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { BOOK_PLIES } from '../src/lib/config.ts'
const positions = {}
for (const letter of 'abcde') {
  const rows = readFileSync(process.argv[2] + '/' + letter + '.tsv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
  for (const row of rows) {
    const [eco, name, moves] = row.split('\t')
    if (moves.split(' ').filter((m) => !m.endsWith('.')).length > BOOK_PLIES) continue
    const chess = new Chess()
    chess.loadPgn(moves)
    const key = chess.fen().split(' ').slice(0, 4).join(' ')
    positions[key] ??= eco + ' · ' + name
  }
}
writeFileSync('src/lib/openings.json', JSON.stringify(positions, null, 1) + '\n')
