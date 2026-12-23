#!/usr/bin/env node
// Opening Trainer validator (plan 4.4 and the Session 2 amendments in docs/TRAINER_CONTRACTS.md).
//
//   npm run trainer:validate                    offline, committed files only (part of verify)
//   node scripts/trainer/validate.mjs --pack alapin
//   node scripts/trainer/validate.mjs --refresh  regenerate <id>.popularity.json from
//                                               scripts/trainer/sample.json, then rebuild <id>.json
//   node scripts/heavy.mjs "content: alapin engine" -- node scripts/trainer/validate.mjs --pack alapin --engine
//                                               fill missing depth-20 engine records (always via the lock)
//                                               and drop records for moves no longer in the pack
//   --verbose                                   print every row of the coverage table
//
// Checks, per pack:
//  1. Every move is legal (PGN compile and every committed edge replayed with chess.js).
//  2. Every owner move (active or stored alternative) has a record in <id>.engine.json at depth
//     >= 20 with bestCp - moveCp <= 50, or a one-line reason in <id>.exceptions.json. A missing
//     record fails (fail closed). An exception whose move now passes, or whose move is no longer
//     in the pack, fails as stale.
//  3. Coverage at every opponent-to-move position reachable through active moves, against ALL
//     replies in <id>.popularity.json: with >= 200 sample games the included replies must cover
//     >= 90%; below 200 games every reply with a >= 5% share must be included and the position is
//     reported as "low data"; positions not in the sample are "no data". Positions on the pack's
//     [Scope] path choose the opening and are exempt, but only there: every Scope move must be in
//     the pack (the active move at owner positions, the only reply at opponent positions). The
//     <id>.popularity.json file must exist, and the first opponent position after the Scope must
//     have sample data (otherwise the coverage check would be vacuous). [Exclude "<uci> ..."]
//     removes the listed replies from the coverage denominator at that first opponent position
//     only (e.g. 1.e4 for a Black pack against the queen's pawn openings); an excluded reply that
//     is in the pack there is an error, and Exclude has no effect anywhere else. An opponent position with no included reply
//     is a leaf: the line deliberately ends there, which is allowed because every leaf must carry a
//     plan (check 5). Leaves with >= 200 games are listed so a reviewer can judge the depth.
//  4. One active owner move at every owner-to-move position that has moves, none at leaves, no
//     owner-to-move leaves (a line must end after an owner move), no cycles, every position
//     reachable from the start. Transpositions share one node, so two paths that disagree on the
//     active move show up as two active moves.
//  5. Every owner move has an idea; every leaf has a plan.
//  6. Pack sizes (positions, cards = owner positions with an active move, max depth in plies) and
//     the coverage table are printed.
//  7. Every move written in an idea, plan or trap note is legal where the text puts it, and every
//     move a text recommends is sound at depth 20 (scripts/trainer/advice.mjs explains the rules).
//     --engine fills those records too.
// It also rebuilds each pack from its PGN in memory and fails if the committed JSON differs.
// Across packs: for packs of the same color, an owner position present in more than one pack
// must have the same active move (cards are keyed by position across packs).
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { checkAdvice, fillAdvice, formatAdvice, loadAdvice } from './advice.mjs'
import { ENGINE_NAME } from './engine.mjs'

export { ENGINE_NAME }
import {
  ROOT,
  START,
  compile,
  extractPopularity,
  fenKey,
  packFiles,
  packIds,
  readJson,
  serializePack,
  serializePopularity,
  turnOf,
} from './build.mjs'

export const MIN_DEPTH = 20
export const MAX_LOSS = 50
export const MIN_GAMES = 200
export const MIN_COVER = 0.9
export const LOW_SHARE = 0.05
const SAMPLE = join(ROOT, 'scripts/trainer/sample.json')

const sum = (map) => (map ? Object.values(map).reduce((a, b) => a + b, 0) : 0)
const pct = (x) => `${(x * 100).toFixed(1)}%`

/** Shortest SAN path from the start to every node, for readable messages. */
function labels(pack) {
  const out = new Map([[START, '(start)']])
  const sans = new Map([[START, []]])
  const queue = [START]
  while (queue.length) {
    const key = queue.shift()
    const node = pack.nodes[key]
    if (!node) continue
    for (const e of node.moves) {
      if (sans.has(e.next)) continue
      const prev = sans.get(key)
      const turn = key.split(' ')[1]
      const fullmove = Math.floor(prev.length / 2) + 1
      const tok = turn === 'w' ? `${fullmove}.${e.san}` : prev.length === 0 ? `1...${e.san}` : e.san
      sans.set(e.next, [...prev, tok])
      out.set(e.next, [...prev, tok].join(' '))
      queue.push(e.next)
    }
  }
  return out
}

/**
 * Validates one pack. Pure: everything comes in as text or parsed JSON.
 * @returns {{ errors: string[], warnings: string[], report: object }}
 */
export function validatePack({ id, pgn, json, popularity, engine = {}, exceptions = {} }) {
  const errors = []
  const warnings = []
  if (popularity === undefined) {
    errors.push(`${id ?? 'pack'}.popularity.json is missing; run node scripts/trainer/validate.mjs --pack ${id ?? '<id>'} --refresh`)
    popularity = {}
  }
  const built = compile(pgn, { popularity })
  for (const p of built.problems) errors.push(`pgn: ${p}`)
  if (id && built.pack.id !== id) errors.push(`[PackId "${built.pack.id}"] does not match pack ${id}`)
  if (json === undefined) errors.push(`committed JSON is missing; run node scripts/trainer/build.mjs --pack ${id}`)
  // Line endings may be CRLF in a Windows checkout; content is what counts.
  else if (json.replace(/\r\n/g, '\n') !== serializePack(built.pack)) errors.push(`committed JSON differs from the PGN build; run node scripts/trainer/build.mjs --pack ${id}`)
  let pack
  try {
    pack = json === undefined ? built.pack : JSON.parse(json)
  } catch (e) {
    errors.push(`committed JSON does not parse: ${e.message}`)
    pack = built.pack
  }
  const color = pack.color
  const name = labels(pack)
  const at = (key) => name.get(key) ?? key
  const owner = (key) => turnOf(key) === color
  const keys = Object.keys(pack.nodes)

  // 1. Legality of every committed edge.
  for (const key of keys) {
    for (const e of pack.nodes[key].moves) {
      let chess
      try {
        chess = new Chess(`${key} 0 1`)
        const r = chess.move({ from: e.uci.slice(0, 2), to: e.uci.slice(2, 4), promotion: e.uci[4] })
        if (r.san !== e.san) errors.push(`${at(key)}: ${e.uci} is ${r.san}, not ${e.san}`)
        if (fenKey(chess.fen()) !== e.next) errors.push(`${at(key)}: ${e.san} leads to ${fenKey(chess.fen())}, not ${e.next}`)
      } catch {
        errors.push(`${at(key)}: illegal move ${e.san} (${e.uci})`)
        continue
      }
      if (!pack.nodes[e.next]) errors.push(`${at(key)}: ${e.san} leads to a position missing from the pack`)
    }
  }

  // 4. Structure: reachability, cycles, active moves.
  if (!pack.nodes[START]) errors.push('the pack does not contain the starting position')
  const state = new Map() // 1 visiting, 2 done
  const depth = new Map()
  const dfs = (key) => {
    if (state.get(key) === 2) return depth.get(key)
    if (state.get(key) === 1) {
      errors.push(`cycle through ${at(key)}`)
      return 0
    }
    state.set(key, 1)
    let d = 0
    for (const e of pack.nodes[key]?.moves ?? []) if (pack.nodes[e.next]) d = Math.max(d, 1 + dfs(e.next))
    state.set(key, 2)
    depth.set(key, d)
    return d
  }
  const maxDepth = pack.nodes[START] ? dfs(START) : 0
  for (const key of keys) if (!state.has(key)) errors.push(`unreachable position ${key}`)
  let cards = 0
  let ownerMoves = 0
  for (const key of keys) {
    const node = pack.nodes[key]
    const live = node.moves.filter((e) => !e.disabled)
    if (owner(key)) {
      const active = live.filter((e) => !e.inactive)
      if (node.moves.length === 0) errors.push(`${at(key)}: the line ends on the opponent's move; add the owner's reply`)
      else if (active.length !== 1) errors.push(`${at(key)}: ${active.length} active owner moves (${active.map((e) => e.san).join(', ') || 'none'}); exactly one is required`)
      if (active.length >= 1) cards++
      for (const e of node.moves) {
        ownerMoves++
        // 5. Ideas.
        if (!e.idea || !e.idea.trim()) errors.push(`${at(key)}: owner move ${e.san} has no idea comment`)
        else if (e.idea.length > 240) warnings.push(`${at(key)}: the idea for ${e.san} is long (${e.idea.length} characters)`)
      }
    } else {
      for (const e of node.moves) if (e.inactive) errors.push(`${at(key)}: opponent move ${e.san} cannot be inactive`)
    }
    // 5. Plans at leaves.
    if (node.moves.length === 0 && !(node.plan && node.plan.trim())) errors.push(`${at(key)}: leaf without a plan`)
    if (node.plan && node.moves.length) warnings.push(`${at(key)}: plan on a position that continues; it is only shown if a line stops here`)
    if (node.plan && node.plan.length > 480) warnings.push(`${at(key)}: the plan is long (${node.plan.length} characters)`)
  }

  // 5b. Main lines are continuous: every position reached through main-tagged moves either
  // continues with a main-tagged move or is a leaf (which carries a plan), so a "main lines
  // only" drill always ends at a plan.
  {
    const seen = new Set()
    const stack = pack.nodes[START] ? [START] : []
    while (stack.length) {
      const key = stack.pop()
      if (seen.has(key)) continue
      seen.add(key)
      const node = pack.nodes[key]
      if (!node || node.moves.length === 0) continue
      const main = node.moves.filter((e) => e.tag === 'main' && !e.inactive && !e.disabled)
      if (!main.length) errors.push(`${at(key)}: the main line stops here without a plan; tag a continuation main`)
      for (const e of main) stack.push(e.next)
    }
  }

  // 2. Engine records and exceptions.
  const needed = new Set()
  let exceptionsUsed = 0
  for (const key of keys) {
    if (!owner(key)) continue
    for (const e of pack.nodes[key].moves) {
      const k = `${key}|${e.uci}`
      needed.add(k)
      const rec = engine[k]
      const reason = exceptions[k]
      if (!rec || rec.engine !== ENGINE_NAME || typeof rec.best !== 'string' || !(rec.depth >= MIN_DEPTH) || typeof rec.bestCp !== 'number' || typeof rec.moveCp !== 'number') {
        errors.push(`${at(key)}: no depth-${MIN_DEPTH} engine record for ${e.san} (run validate.mjs --engine through the lock)`)
        continue
      }
      const loss = rec.bestCp - rec.moveCp
      if (loss > MAX_LOSS) {
        if (reason && String(reason).trim()) exceptionsUsed++
        else errors.push(`${at(key)}: ${e.san} is ${(loss / 100).toFixed(2)} pawns worse than ${rec.best} at depth ${rec.depth}; change it or add an exception`)
      } else if (reason !== undefined) errors.push(`${at(key)}: the exception for ${e.san} is no longer needed (loss ${(loss / 100).toFixed(2)}); remove it`)
    }
  }
  for (const k of Object.keys(exceptions)) {
    if (!needed.has(k)) errors.push(`exception ${k} is for a move that is not an owner move in the pack; remove it`)
  }
  const unusedRecords = Object.keys(engine).filter((k) => !needed.has(k)).length

  // 3. Coverage over positions reachable through active moves.
  // The Scope exempts only the opponent positions on its own path, and only when the pack plays
  // exactly the Scope there: the Scope move is the active owner move, or the only opponent reply.
  const scopeKeys = new Set()
  const scopeSans = []
  let scopeEnd = START
  {
    const chess = new Chess()
    for (const uci of built.scope) {
      const key = fenKey(chess.fen())
      let san
      try {
        san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
      } catch {
        errors.push(`[Scope] move ${uci} is illegal`)
        break
      }
      const ply = scopeSans.length
      scopeSans.push(ply % 2 === 0 ? `${ply / 2 + 1}.${san}` : san)
      const live = (pack.nodes[key]?.moves ?? []).filter((e) => !e.disabled)
      const edge = live.find((e) => e.uci === uci)
      if (!edge) errors.push(`[Scope] move ${san} (${uci}) at ${at(key)} is not in the pack`)
      else if (owner(key)) {
        if (edge.inactive) errors.push(`[Scope] move ${san} at ${at(key)} is not the active owner move`)
      } else if (live.length !== 1) {
        errors.push(`[Scope] at ${at(key)} the pack must have exactly one reply (${san}), found ${live.map((e) => e.san).join(', ')}`)
      } else scopeKeys.add(key)
      scopeEnd = fenKey(chess.fen())
    }
  }
  // The first opponent position after the Scope: [Exclude] applies there only, and it must have
  // sample data (after the exclusions).
  let firstOpp = scopeEnd
  if (pack.nodes[firstOpp] && owner(firstOpp)) firstOpp = pack.nodes[firstOpp].moves.find((e) => !e.inactive && !e.disabled)?.next
  const excluded = new Set(built.exclude)
  const excludeSans = []
  if (excluded.size) {
    for (const uci of excluded) {
      let san
      try {
        san = firstOpp && new Chess(`${firstOpp} 0 1`).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
      } catch {
        san = undefined
      }
      if (!san) {
        errors.push(`[Exclude] move ${uci} is not legal at the first opponent position after the Scope (${firstOpp ? at(firstOpp) : 'none'})`)
        continue
      }
      excludeSans.push(san)
      if ((pack.nodes[firstOpp]?.moves ?? []).some((e) => e.uci === uci && !e.disabled)) {
        errors.push(`[Exclude] move ${san} is excluded at ${at(firstOpp)} but the pack plays it there; remove it from the PGN or from [Exclude]`)
      }
    }
  }
  const popAt = (key) => {
    const pop = popularity[key]
    if (!pop || key !== firstOpp || !excluded.size) return pop
    return Object.fromEntries(Object.entries(pop).filter(([uci]) => !excluded.has(uci)))
  }
  if (firstOpp && pack.nodes[firstOpp] && !sum(popAt(firstOpp))) errors.push(`${at(firstOpp)}: the first opponent position after the Scope has no sample data in ${pack.id}.popularity.json; run --refresh`)
  const reach = new Set()
  const stack = pack.nodes[START] ? [START] : []
  while (stack.length) {
    const key = stack.pop()
    if (reach.has(key)) continue
    reach.add(key)
    for (const e of pack.nodes[key]?.moves ?? []) if (!e.inactive && !e.disabled) stack.push(e.next)
  }
  const rows = []
  for (const key of [...reach].sort()) {
    if (owner(key)) continue
    const node = pack.nodes[key]
    const pop = popAt(key)
    const total = sum(pop)
    const included = node.moves.filter((e) => !e.disabled)
    const covered = included.reduce((a, e) => a + (pop?.[e.uci] ?? 0), 0)
    const row = { key, line: at(key), games: total, covered: total ? covered / total : 0, replies: included.length, status: '' }
    if (scopeKeys.has(key)) row.status = 'scope'
    else if (included.length === 0) row.status = 'leaf'
    else if (!total) row.status = 'no data'
    else {
      const missing = Object.entries(pop)
        .filter(([uci]) => !included.some((e) => e.uci === uci))
        .sort((a, b) => b[1] - a[1])
      const fmt = (list) =>
        list
          .slice(0, 5)
          .map(([uci, c]) => `${uci} ${pct(c / total)}`)
          .join(', ')
      if (total >= MIN_GAMES) {
        row.status = row.covered >= MIN_COVER ? 'ok' : 'FAIL'
        if (row.status === 'FAIL') errors.push(`${row.line}: replies cover ${pct(row.covered)} of ${total} games (need ${pct(MIN_COVER)}); most common missing: ${fmt(missing)}`)
      } else {
        const big = missing.filter(([, c]) => c / total >= LOW_SHARE)
        row.status = big.length ? 'FAIL' : 'low data'
        if (big.length) errors.push(`${row.line}: low data (${total} games) but replies with at least ${pct(LOW_SHARE)} are missing: ${fmt(big)}`)
      }
    }
    rows.push(row)
  }
  const bigLeaves = rows.filter((r) => r.status === 'leaf' && r.games >= MIN_GAMES)
  const count = (s) => rows.filter((r) => r.status === s).length
  const report = {
    id: pack.id,
    scope: scopeSans.join(' '),
    exclude: excludeSans.join(' '),
    positions: keys.length,
    cards,
    ownerMoves,
    maxDepth,
    exceptions: exceptionsUsed,
    unusedEngineRecords: unusedRecords,
    coverage: {
      checked: rows.filter((r) => !['scope', 'leaf'].includes(r.status)).length,
      ok: count('ok'),
      fail: count('FAIL'),
      lowData: count('low data'),
      noData: count('no data'),
      leaves: count('leaf'),
      leavesWithData: bigLeaves.length,
      atLeast200: rows.filter((r) => r.games >= MIN_GAMES && !['scope', 'leaf'].includes(r.status)).length,
    },
    rows,
  }
  return { errors, warnings, report }
}

export function formatReport({ report, errors, warnings }, { verbose = false } = {}) {
  const out = []
  const r = report
  out.push(`== ${r.id} (scope: ${r.scope || 'none'}${r.exclude ? `; exclude: ${r.exclude}` : ''}): ${r.positions} positions, ${r.cards} cards, ${r.ownerMoves} owner moves, max depth ${r.maxDepth} plies, ${r.exceptions} engine exceptions`)
  const c = r.coverage
  out.push(`   coverage: ${c.checked} expanded opponent positions; ${c.atLeast200} with >= ${MIN_GAMES} games (${c.ok} ok, ${r.rows.filter((x) => x.status === 'FAIL' && x.games >= MIN_GAMES).length} failing); ${c.lowData} low data; ${c.noData} no data; ${c.leaves} leaves (${c.leavesWithData} with >= ${MIN_GAMES} games)`)
  const shown = r.rows
    .filter((x) => verbose || x.status === 'FAIL' || (x.games >= MIN_GAMES && x.status !== 'scope'))
    .sort((a, b) => b.games - a.games || (a.line < b.line ? -1 : 1))
  if (shown.length) {
    out.push('   games  covered  replies  status    line')
    for (const x of shown) {
      out.push(`   ${String(x.games).padStart(5)}  ${x.games ? pct(x.covered).padStart(7) : '      -'}  ${String(x.replies).padStart(7)}  ${x.status.padEnd(8)}  ${x.line}`)
    }
  }
  if (r.unusedEngineRecords) warnings.push(`${r.unusedEngineRecords} engine records are for moves no longer in the pack`)
  for (const w of warnings) out.push(`   warning: ${w}`)
  for (const e of errors) out.push(`   ERROR: ${e}`)
  out.push(errors.length ? `   FAILED with ${errors.length} error(s)` : '   passed')
  return out.join('\n')
}

function loadPack(id) {
  const f = packFiles(id)
  return {
    id,
    files: f,
    pgn: readFileSync(f.pgn, 'utf8'),
    json: existsSync(f.json) ? readFileSync(f.json, 'utf8') : undefined,
    popularity: readJson(f.popularity, undefined),
    engine: readJson(f.engine, {}),
    exceptions: readJson(f.exceptions, {}),
  }
}

async function main(args) {
  const flag = (n) => args.includes(n)
  const i = args.indexOf('--pack')
  const all = packIds()
  if (i >= 0 && (!args[i + 1] || args[i + 1].startsWith('--') || !all.includes(args[i + 1]))) {
    console.error(`[validate] --pack needs a pack id; known packs: ${all.join(', ') || 'none'}`)
    return 2
  }
  const ids = i >= 0 ? [args[i + 1]] : all
  if (!ids.length) {
    console.log('[validate] no packs in src/trainer/repertoires yet')
    return 0
  }
  let sample
  if (flag('--refresh')) {
    if (!existsSync(SAMPLE)) {
      console.error(`[validate] --refresh needs ${SAMPLE}; build it with scripts/trainer/sample.mjs`)
      return 2
    }
    sample = JSON.parse(readFileSync(SAMPLE, 'utf8'))
  }
  let failed = 0
  for (const id of ids) {
    let p = loadPack(id)
    if (sample) {
      const { pack, problems } = compile(p.pgn, { popularity: p.popularity })
      if (problems.length) console.error(`[validate] ${id}: PGN problems, popularity refreshed for the positions that compiled`)
      writeFileSync(p.files.popularity, serializePopularity(extractPopularity(pack, sample)))
      const rebuilt = compile(p.pgn, { popularity: readJson(p.files.popularity, undefined) })
      if (!rebuilt.problems.length) writeFileSync(p.files.json, serializePack(rebuilt.pack))
      p = loadPack(id)
      console.error(`[validate] ${id}: popularity refreshed from the sample`)
    }
    if (flag('--engine')) {
      const { check, writeCache } = await import('./engine.mjs')
      const { pack } = compile(p.pgn, { popularity: p.popularity })
      const items = []
      for (const [key, node] of Object.entries(pack.nodes)) {
        if (turnOf(key) !== pack.color) continue
        for (const e of node.moves) items.push({ key, uci: e.uci })
      }
      const cache = await check(items, { depth: MIN_DEPTH, file: p.files.engine })
      // Drop records for moves that are no longer in the pack, so the committed cache stays small.
      const keep = new Set(items.map(({ key, uci }) => `${key}|${uci}`))
      const pruned = Object.fromEntries(Object.entries(cache).filter(([k]) => keep.has(k)))
      if (Object.keys(pruned).length !== Object.keys(cache).length) writeCache(pruned, p.files.engine)
      p = loadPack(id)
      await fillAdvice(compile(p.pgn, { popularity: p.popularity }).pack)
    }
    const result = validatePack(p)
    console.log(formatReport(result, { verbose: flag('--verbose') }))
    const { file, reviewed } = loadAdvice(id)
    const advice = checkAdvice(compile(p.pgn, { popularity: p.popularity }).pack, file, reviewed)
    console.log(formatAdvice(advice))
    if (result.errors.length || advice.errors.length) failed++
  }
  // Cross-pack check over every committed pack (also when --pack names one).
  const packs = []
  for (const id of all) {
    const f = packFiles(id)
    try {
      if (existsSync(f.json)) packs.push(JSON.parse(readFileSync(f.json, 'utf8')))
    } catch {
      // An unparsable JSON is already reported by that pack's own validation.
    }
  }
  const cross = crossPackErrors(packs, ids)
  if (cross.length) {
    console.log('== cross-pack')
    for (const e of cross) console.log(`   ERROR: ${e}`)
    failed++
  }
  return failed ? 1 : 0
}

/**
 * Packs of the same color share cards keyed by position, so an owner position present in more
 * than one pack must have the same active move everywhere.
 * @param {import('../../src/trainer/types').Pack[]} packs
 * @param {string[]} [only] report only conflicts that involve one of these pack ids
 * @returns {string[]}
 */
export function crossPackErrors(packs, only) {
  const errors = []
  const seen = new Map() // color|key -> { id, san, line }
  for (const pack of [...packs].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const name = labels(pack)
    for (const [key, node] of Object.entries(pack.nodes)) {
      if (turnOf(key) !== pack.color) continue
      const active = node.moves.find((e) => !e.inactive && !e.disabled)
      if (!active) continue
      const k = `${pack.color}|${key}`
      const prev = seen.get(k)
      if (!prev) seen.set(k, { id: pack.id, san: active.san, uci: active.uci, line: name.get(key) ?? key })
      else if (prev.uci !== active.uci && (!only || only.includes(prev.id) || only.includes(pack.id))) {
        errors.push(`packs ${prev.id} and ${pack.id}: different active moves at ${prev.line} (${prev.id}: ${prev.san}, ${pack.id}: ${active.san})`)
      }
    }
  }
  return errors
}

/** True when this module is the script node was started with (symlinks and drive case resolved). */
function isMain() {
  if (!process.argv[1]) return false
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMain()) {
  process.exitCode = await main(process.argv.slice(2))
}
