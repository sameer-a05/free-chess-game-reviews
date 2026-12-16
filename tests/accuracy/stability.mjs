// Grade stability on the benchmark games: which displayed grades change between the
// preset depth and the deep depth, and what each C5 recheck policy would catch, at
// what engine cost. Uses the real grading (src/lib/types.ts annotate) and the real
// critical-move rule (src/lib/recheck.ts criticalMove, planRechecks).
// node tests/accuracy/stability.mjs <preset.jsonl> <deep.jsonl> [--json out.json]
//
// The reference is "every position at the deep depth". For each policy:
// - critical moves: moves the rule marks critical when graded at the preset depth,
// - caught / missed: of the moves whose shown grade differs between the two depths,
//   how many the policy's final grade gets right (equal to the deep grade) or not,
// - new differences: moves whose grade was the same at both depths but differs
//   after the policy mixes depths,
// - extra engine time: for each rechecked position, the deep search (primary and
//   comparison) as measured cold, and the warm estimate deep minus preset (a recheck
//   continues the same search with the hash still warm). Measured on the machine
//   named in the input files.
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
const { planRechecks, criticalMove } = await load('src/lib/recheck.ts')
const read = (f) => Object.fromEntries(readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.game, r]))
const preset = read(presetFile)
const deep = read(deepFile)

function gradeAll(game, positions) {
  const moves = []
  for (let i = 1; i < positions.length; i++) moves.push(annotate(game.plies[i - 1], positions[i - 1], positions[i], moves[i - 2]))
  return moves
}
const shown = (m) => m.displayGrade ?? m.label
const drop = (m) => Math.max(0, m.winBefore - m.winAfter)

// The same publishing loop as planRechecks, with the critical rule passed in, so
// rules the contract doesn't have yet can be simulated too.
function plan(a, b, grade, critical, sides, terminal) {
  const final = []
  const moves = []
  const reasons = []
  for (let i = 0; i < a.length; i++) {
    const into = i ? grade(i, final[i - 1], a[i], moves[i - 2]) : undefined
    const out = i + 1 < a.length ? grade(i + 1, a[i], a[i + 1], into) : undefined
    let reason
    if (!terminal(i)) {
      if (into && into.uci !== into.bestMoveUci && critical(into)) reason = 'into'
      else if (sides === 'both' && out && critical(out)) reason = 'out'
    }
    reasons[i] = reason
    final[i] = reason ? b[i] : a[i]
    if (i) moves[i - 1] = grade(i, final[i - 1], final[i], moves[i - 2])
  }
  return { final, reasons }
}

const near = (limits, margin) => (m) =>
  Boolean(criticalMove(m, 0) === 'grade' || (m.label !== 'Forced' && m.uci !== m.bestMoveUci && limits.some((l) => Math.abs(drop(m) - l) <= margin)))
const policies = [
  { name: 'none' },
  ...[0, 0.5, 1, 2].map((margin) => ({ name: `margin ${margin}`, margin, sides: 'both', critical: (m) => Boolean(criticalMove(m, margin)) })),
  ...[1, 2].map((margin) => ({ name: `margin ${margin}, Good/Inaccuracy/Mistake limits only`, sides: 'both', critical: near([5, 10], margin) })),
  ...[1, 2].map((margin) => ({ name: `margin ${margin}, position after only`, margin, sides: 'after', critical: (m) => Boolean(criticalMove(m, margin)) })),
  { name: 'all positions deep' },
]

const report = { preset: presetFile, deep: deepFile, games: {}, totals: {} }
for (const name of Object.keys(preset)) {
  const game = parsePgn(readFileSync(resolve(ROOT, 'tests/fixtures/benchmark', name + '.pgn'), 'utf8'))
  const a = preset[name].positions
  const b = deep[name].positions
  if (!b) throw new Error('no deep result for game ' + name)
  const terminal = (i) => Boolean(game.plies[i - 1]?.terminal)
  const grade = (i, before, after, previous) => annotate(game.plies[i - 1], before, after, previous)
  const presetMoves = gradeAll(game, a)
  const low = presetMoves.map(shown)
  const high = gradeAll(game, b).map(shown)
  const changed = new Set(low.map((g, i) => (g !== high[i] ? i : -1)).filter((i) => i >= 0))
  const cost = (i) => b[i].ms + b[i].comparisonMs
  const warm = (i) => Math.max(0, b[i].ms + b[i].comparisonMs - (a[i].ms + a[i].comparisonMs))
  const result = {
    machine: preset[name].machine ?? preset[name].cpu,
    moves: low.length,
    positions: a.length,
    presetSearchMs: a.reduce((s, p) => s + p.ms + p.comparisonMs, 0),
    deepSearchMs: b.reduce((s, p) => s + p.ms + p.comparisonMs, 0),
    changes: [...changed].map((i) => `${i + 1}:${low[i]}->${high[i]}`),
    policies: {},
  }
  for (const policy of policies) {
    let final, reasons
    if (policy.name === 'none') (final = a), (reasons = a.map(() => undefined))
    else if (policy.name === 'all positions deep') (final = b), (reasons = b.map((_, i) => (terminal(i) ? undefined : 'all')))
    else {
      ;({ final, reasons } = plan(a, b, grade, policy.critical, policy.sides, terminal))
      // The local loop must agree with the real planRechecks wherever the contract's rule applies.
      if (policy.margin !== undefined) {
        const real = planRechecks(a, (i) => b[i], grade, { margin: policy.margin, sides: policy.sides, terminal })
        if (real.reasons.some((r, i) => Boolean(r) !== Boolean(reasons[i]))) throw new Error('simulation differs from planRechecks: ' + policy.name)
      }
    }
    const grades = gradeAll(game, final).map(shown)
    const critical = policy.critical ? presetMoves.filter(policy.critical).length : policy.name === 'none' ? 0 : presetMoves.length
    const missed = [...changed].filter((i) => grades[i] !== high[i])
    const introduced = grades.map((g, i) => (!changed.has(i) && g !== high[i] ? i : -1)).filter((i) => i >= 0)
    const rechecked = reasons.map((r, i) => (r ? i : -1)).filter((i) => i >= 0)
    result.policies[policy.name] = {
      critical,
      rechecked: rechecked.length,
      caught: changed.size - missed.length,
      missed: missed.length,
      introduced: introduced.length,
      extraColdMs: rechecked.reduce((s, i) => s + cost(i), 0),
      extraWarmMs: rechecked.reduce((s, i) => s + warm(i), 0),
      missedChanges: missed.map((i) => `${i + 1}:${low[i]}->${high[i]} (shown ${grades[i]})`),
      newDifferences: introduced.map((i) => `${i + 1}:${high[i]} (shown ${grades[i]})`),
    }
  }
  report.games[name] = result
}

const games = Object.values(report.games)
const sum = (f) => games.reduce((s, g) => s + f(g), 0)
const moves = sum((g) => g.moves)
const positions = sum((g) => g.positions)
const changes = sum((g) => g.changes.length)
const presetMs = sum((g) => g.presetSearchMs)
report.totals = { moves, positions, changes, presetSearchMs: presetMs, deepSearchMs: sum((g) => g.deepSearchMs), policies: {} }
for (const policy of policies) {
  const t = Object.fromEntries(['critical', 'rechecked', 'caught', 'missed', 'introduced', 'extraColdMs', 'extraWarmMs'].map((k) => [k, sum((g) => g.policies[policy.name][k])]))
  report.totals.policies[policy.name] = t
}

const pct = (n, d) => `${((100 * n) / d).toFixed(0)}%`
const secs = (ms) => (ms / 1000).toFixed(1) + ' s'
console.log(`Machine: ${[...new Set(games.map((g) => g.machine))].join('; ')}`)
console.log(`Games: ${Object.keys(report.games).join(', ')}; ${moves} moves, ${positions} positions. Shown grades that differ between the two depths: ${changes} (${pct(changes, moves)}).`)
console.log(`Engine time at the preset depth (primary + comparison searches, one lane): ${secs(presetMs)}; all at the deep depth: ${secs(report.totals.deepSearchMs)}.\n`)
console.log('| Policy | Critical moves | Positions rechecked | Changes caught | Missed | New differences | Extra engine time (warm estimate) | Extra (cold, upper bound) |')
console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
for (const policy of policies) {
  const t = report.totals.policies[policy.name]
  console.log(
    `| ${policy.name} | ${t.critical} (${pct(t.critical, moves)}) | ${t.rechecked} (${pct(t.rechecked, positions)}) | ${t.caught} / ${changes} | ${t.missed} | ${t.introduced} | ${secs(t.extraWarmMs)} (+${pct(t.extraWarmMs, presetMs)}) | ${secs(t.extraColdMs)} (+${pct(t.extraColdMs, presetMs)}) |`,
  )
}
console.log('')
for (const [name, g] of Object.entries(report.games)) console.log(`game ${name}: ${g.changes.length} changes: ${g.changes.join(' ')}`)
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 1) + '\n')
process.exit(0)
