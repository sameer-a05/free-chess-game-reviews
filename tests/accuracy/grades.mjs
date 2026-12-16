// Analyze the benchmark games with the extension's real analyze() (src/lib/analysis.ts)
// at one depth and save every position, for the grade-stability comparison.
// node tests/accuracy/grades.mjs <depth> <out.jsonl> [40,80,110] [workers=1]
import { readFileSync, appendFileSync } from 'node:fs'
import { PerformanceObserver } from 'node:perf_hooks'
import { resolve } from 'node:path'
import { load, counters } from './shim.mjs'
import { ROOT, machine } from './uci.mjs'

// analysis.ts times every search with performance.measure; keep them per position.
let timings = []
new PerformanceObserver((list) => {
  for (const entry of list.getEntries())
    if (entry.name.startsWith('stockfish-'))
      timings.push({ kind: entry.name.slice(10), index: entry.detail?.index, depth: entry.detail?.depth, ms: Math.round(entry.duration) })
}).observe({ entryTypes: ['measure'] })

const depth = Number(process.argv[2])
const out = process.argv[3]
if (!(depth > 0) || !out) {
  console.error('usage: node tests/accuracy/grades.mjs <depth> <out.jsonl> [40,80,110] [workers=1]')
  process.exit(2)
}
const games = (process.argv[4] || '40,80,110').split(',')
const workers = Number(process.argv[5] || 1)
const { analyze } = await load('src/lib/analysis.ts')
const { parsePgn } = await load('src/lib/pgn.ts')

for (const name of games) {
  const game = parsePgn(readFileSync(resolve(ROOT, 'tests/fixtures/benchmark', name + '.pgn'), 'utf8'))
  Object.assign(counters, { engines: 0, searches: 0, comparisons: 0 })
  timings = []
  const started = performance.now()
  const positions = await analyze(game, depth, () => {}, undefined, false, { workers })
  const ms = Math.round(performance.now() - started)
  await new Promise((r) => setTimeout(r, 50))
  const time = (i, kind) => timings.filter((t) => t.index === i && t.kind === kind).reduce((a, t) => a + t.ms, 0)
  const compact = positions.map((p, i) => ({
    ms: time(i, 'primary'),
    comparisonMs: time(i, 'comparison'),
    depth: p.depth,
    scoreType: p.scoreType,
    score: p.score,
    ...(p.winner && { winner: p.winner }),
    bestMoveUci: p.bestMoveUci,
    pv: p.pv.slice(0, 4),
    ...(p.comparisonDepth !== undefined && { comparisonDepth: p.comparisonDepth }),
    ...(p.second && { second: { scoreType: p.second.scoreType, score: p.second.score, depth: p.second.depth } }),
    ...(p.pairedBest && { pairedBest: p.pairedBest }),
  }))
  const line = { game: name, depth, lanes: workers, engine: 'lite-single', ms, ...counters, machine: machine(), at: new Date().toISOString(), positions: compact }
  appendFileSync(out, JSON.stringify(line) + '\n')
  console.error('game', name, 'depth', depth, 'positions', positions.length, 'ms', ms, JSON.stringify(counters))
}
process.exit(0)
