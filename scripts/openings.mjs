// Use a checkout of the CC0 dataset pinned in THIRD_PARTY.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

const positions = {}
let lines = 0
for (const letter of 'abcde') {
  const rows = readFileSync(process.argv[2] + '/' + letter + '.tsv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
  for (const row of rows) {
    const [eco, name, moves] = row.split('\t')
    const chess = new Chess()
    chess.loadPgn(moves)
    lines++
    // Empty entries are valid continuation positions with no name of their own.
    // An exact ECO name always takes precedence over a prefix or transposition.
    let move = chess.undo()
    if (!move) throw new Error('Empty opening: ' + name)
    positions[move.after.split(' ').slice(0, 4).join(' ')] ||= eco + ' · ' + name
    while ((move = chess.undo())) {
      positions[move.after.split(' ').slice(0, 4).join(' ')] ??= ''
    }
  }
}
console.log(lines, 'lines,', Object.values(positions).filter(Boolean).length, 'named positions,',
  Object.keys(positions).length, 'positions including prefixes')
writeFileSync('src/lib/openings.json', JSON.stringify(positions, null, 1) + '\n')
