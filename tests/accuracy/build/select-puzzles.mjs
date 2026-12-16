// Pick tactics from a decompressed prefix of the Lichess puzzle database (CC0).
// node tests/accuracy/build/select-puzzles.mjs <lichess_db_puzzle.csv prefix> <tactics.json>
// Rules (rating bands, filters, mate cap) are in select.mjs pickPuzzles.
import { readFileSync, writeFileSync } from 'node:fs'
import { pickPuzzles, PUZZLE_RULES } from './select.mjs'

const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('usage: node tests/accuracy/build/select-puzzles.mjs <puzzles.csv> <tactics.json>')
  process.exit(2)
}
const { items, perBand, skipped } = pickPuzzles(readFileSync(input, 'utf8'))
const want = PUZZLE_RULES.perBand * (PUZZLE_RULES.bands.length - 1)
console.error('tactics', items.length, 'of', want, '; per band', perBand.join(','), '; skipped', JSON.stringify(skipped))
if (items.length < want) console.error('warning: some rating bands are short; download a longer prefix of the puzzle file')
writeFileSync(output, JSON.stringify(items, null, 1) + '\n')
