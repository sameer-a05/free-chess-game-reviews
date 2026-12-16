// Summarize accuracy-suite results: share of positions where the engine's move is
// one of the known answers, overall and per category, plus timing.
// node tests/accuracy/summarize.mjs docs/benchmarks/accuracy-*.jsonl
import { readFileSync } from 'node:fs'
if (process.argv.length < 3) {
  console.error('usage: node tests/accuracy/summarize.mjs <results.jsonl>...')
  process.exit(2)
}
const rows = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))).filter((r) => r.role === 'position')
const setups = [...new Set(rows.map((r) => r.setup))]
// Timings are only comparable on one machine (contracts section 8).
const machines = [...new Set(rows.map((r) => r.machine ?? r.cpu))]
console.log('Machine' + (machines.length > 1 ? 's (timings are NOT comparable across them)' : '') + ': ' + machines.join('; ') + '\n')
const pct = (list) => list.length ? `${list.filter((r) => r.correct).length}/${list.length} (${((100 * list.filter((r) => r.correct).length) / list.length).toFixed(1)}%)` : '-'
const cats = ['tactic', 'quiet', 'endgame']
console.log('| Setup | All | Tactics | Quiet (full-engine reference) | Endgames (tablebase) | Avg time | Median | Slowest | Avg depth |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const setup of setups) {
  const list = rows.filter((r) => r.setup === setup)
  const ms = list.map((r) => r.ms).sort((a, b) => a - b)
  const avg = ms.reduce((a, b) => a + b, 0) / ms.length
  const depth = list.reduce((a, r) => a + r.depth, 0) / list.length
  console.log(`| ${setup} | ${pct(list)} | ${cats.map((c) => pct(list.filter((r) => r.category === c))).join(' | ')} | ${Math.round(avg)} ms | ${ms[ms.length >> 1]} ms | ${ms.at(-1)} ms | ${depth.toFixed(1)} |`)
}
const bands = [[800, 1300], [1300, 1800], [1800, 2300], [2300, 2800]]
console.log('\n| Setup | ' + bands.map(([a, b]) => `Tactics ${a}-${b - 1}`).join(' | ') + ' |')
console.log('| --- |' + bands.map(() => ' ---: |').join(''))
for (const setup of setups) {
  const list = rows.filter((r) => r.setup === setup && r.category === 'tactic')
  console.log(`| ${setup} | ` + bands.map(([a, b]) => pct(list.filter((r) => r.rating >= a && r.rating < b))).join(' | ') + ' |')
}
