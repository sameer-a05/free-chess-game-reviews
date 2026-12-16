// Candidate quiet middlegame and endgame positions from a decompressed prefix of a
// Lichess standard game database file (CC0). Answers are added later by
// reference-full.mjs (middlegame) and tablebase.mjs (endgames).
// node tests/accuracy/build/select-game-positions.mjs <games.pgn> <candidates.json> [endgames=650] [quiet=300]
// Rules are in select.mjs gamePositions.
import { readFileSync, writeFileSync } from 'node:fs'
import { gamePositions } from './select.mjs'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('usage: node tests/accuracy/build/select-game-positions.mjs <games.pgn> <candidates.json> [endgames] [quiet]')
  process.exit(2)
}
const endgames = Number(process.argv[4] || 650)
const quiet = Number(process.argv[5] || 300)
const result = gamePositions(readFileSync(input, 'utf8'), { endgames, quiet })
console.error('quiet', result.quiet.length, 'of', quiet, '; endgames', result.endgames.length, 'of', endgames, '; skipped games', JSON.stringify(result.skipped))
if (result.quiet.length < quiet || result.endgames.length < endgames)
  console.error('warning: fewer candidates than asked; download a longer prefix of the games file')
writeFileSync(output, JSON.stringify({ quiet: result.quiet, endgames: result.endgames }, null, 1) + '\n')
