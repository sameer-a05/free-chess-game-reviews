// Grade stability on the benchmark games: how many displayed grades change between
// the preset depth and the deep depth, and what the C5 recheck policy (src/lib/recheck.ts)
// would recover, using the real grading code (src/lib/types.ts annotate).
// node tests/accuracy/stability.mjs <preset.jsonl> <deep.jsonl> [--json out.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { load } from './shim.mjs'
import { ROOT } from './uci.mjs'

const [presetFile, deepFile] = process.argv.slice(2)
if (!presetFile || !deepFile) {
  console.error('usage: node tests/accuracy/stability.mjs <preset.jsonl> <deep.jsonl> [--json out.json]')
  process.exit(2)
}
const jsonOut = process.argv.indexOf('--json') > 0 ? process.argv[process.argv.indexOf('--json') + 1] : undefined
const { annotate } = await load('src/lib/types.ts')
const { parsePgn } = await load('src/lib/pgn.ts')
const { planRechecks } = await load('src/lib/recheck.ts')
const read = (f) => Object.fromEntries(readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.game, r]))
const preset = read(presetFile)
const deep = read(deepFile)

function gradeAll(game, positions) {
  const moves = []
  for (let i = 1; i < positions.length; i++)
    moves.push(annotate(game.plies[i - 1], positions[i - 1], positions[i], moves[i - 2]))
  return moves
}
const shown = (m) => m.displayGrade ?? m.label
const policies = [
  { name: 'none' },
  ...[0.5, 1, 2].flatMap((margin) => ['after', 'both'].map((sides) => ({ name: sides + ' margin ' + margin, margin, sides }))),
  { name: 'all positions deep' },
]
const report = { games: {}, totals: {} }
for (const name of Object.keys(preset)) {
  const game = parsePgn(readFileSync(resolve(ROOT, 'tests/fixtures/benchmark', name + '.pgn'), 'utf8'))
  const a = preset[name].positions
  const b = deep[name].positions
  const reference = gradeAll(game, b).map(shown)
  const result = { moves: reference.length, presetMs: preset[name].ms, deepMs: deep[name].ms, policies: {} }
  for (const policy of policies) {
    let final, reasons
    if (policy.name === 'none') (final = a), (reasons = a.map(() => undefined))
    else if (policy.name === 'all positions deep') (final = b), (reasons = b.map((_, i) => (game.plies[i - 1]?.terminal ? undefined : 'all')))
    else
      ({ final, reasons } = planRechecks(a, (i) => b[i], (i, before, after, previous) => annotate(game.plies[i - 1], before, after, previous), {
        margin: policy.margin,
        sides: policy.sides,
        terminal: (i) => Boolean(game.plies[i - 1]?.terminal),
      }))
    const grades = gradeAll(game, final).map(shown)
    const changed = grades.map((g, i) => (g !== reference[i] ? i + 1 : 0)).filter(Boolean)
    const rechecked = reasons.filter(Boolean).length
    // Extra engine time: the deep primary and comparison searches of rechecked
    // positions (measured, cold hash), on top of the preset searches.
    const extraMs = reasons.reduce((s, r, i) => s + (r ? b[i].ms + b[i].comparisonMs : 0), 0)
    result.policies[policy.name] = {
      rechecked,
      positions: a.length,
      changed: changed.length,
      changes: changed.map((ply) => ply + ':' + grades[ply - 1] + '->' + reference[ply - 1]),
      extraMs,
    }
  }
  const presetSearchMs = a.reduce((s, p) => s + p.ms + p.comparisonMs, 0)
  result.presetSearchMs = presetSearchMs
  report.games[name] = result
}
for (const policy of policies) {
  const rows = Object.values(report.games).map((g) => g.policies[policy.name])
  report.totals[policy.name] = {
    rechecked: rows.reduce((s, r) => s + r.rechecked, 0),
    positions: rows.reduce((s, r) => s + r.positions, 0),
    changed: rows.reduce((s, r) => s + r.changed, 0),
    moves: Object.values(report.games).reduce((s, g) => s + g.moves, 0),
    extraMs: rows.reduce((s, r) => s + r.extraMs, 0),
  }
}
report.totals.presetSearchMs = Object.values(report.games).reduce((s, g) => s + g.presetSearchMs, 0)
console.log('| Policy | Positions rechecked | Grades different from all-deep | Extra search time (est.) |')
console.log('| --- | ---: | ---: | ---: |')
for (const policy of policies) {
  const t = report.totals[policy.name]
  console.log(`| ${policy.name} | ${t.rechecked} / ${t.positions} (${((100 * t.rechecked) / t.positions).toFixed(0)}%) | ${t.changed} / ${t.moves} | ${(t.extraMs / 1000).toFixed(1)} s (+${((100 * t.extraMs) / report.totals.presetSearchMs).toFixed(0)}%) |`)
}
for (const [name, g] of Object.entries(report.games)) console.log(name, 'none:', g.policies.none.changes.join(' '))
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 1))
process.exit(0)
