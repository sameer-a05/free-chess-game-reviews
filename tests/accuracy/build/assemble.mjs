// Merge the three parts into the committed fixture, checking every item first
// (legal answers, previous move replays, source and license).
// node tests/accuracy/build/assemble.mjs <tactics.json> <quiet.json> <endgames.json> [out=tests/accuracy/suite.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { assemble, counts } from './select.mjs'
import { ROOT } from '../uci.mjs'

const files = process.argv.slice(2, 5)
if (files.length < 3) {
  console.error('usage: node tests/accuracy/build/assemble.mjs <tactics.json> <quiet.json> <endgames.json> [out]')
  process.exit(2)
}
const out = process.argv[5] ?? resolve(ROOT, 'tests/accuracy/suite.json')
const suite = assemble(files.map((f) => JSON.parse(readFileSync(f, 'utf8'))))
writeFileSync(out, JSON.stringify(suite, null, 1) + '\n')
console.error('wrote', out, ':', suite.length, 'positions', JSON.stringify(counts(suite)))
