// Merge the three parts into the committed fixture tests/accuracy/suite.json.
// node tests/accuracy/build/assemble.mjs <tactics.json> <quiet.json> <endgames.json>
import { readFileSync, writeFileSync } from 'node:fs'
const parts = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')))
const suite = parts.flat().map(({ id, fen, answers, category, rating, themes, outcome, legalMoves, reference, prev, next, source, license }) => ({
  id, fen, answers, category,
  ...(rating && { rating }), ...(themes && { themes }), ...(outcome && { outcome }), ...(legalMoves && { legalMoves }),
  ...(reference && { reference }), ...(prev && { prev }), ...(next && { next }), source, license,
}))
writeFileSync('tests/accuracy/suite.json', JSON.stringify(suite, null, 1) + '\n')
console.error('suite', suite.length, Object.entries(Object.groupBy(suite, (s) => s.category)).map(([k, v]) => k + ' ' + v.length).join(', '))
