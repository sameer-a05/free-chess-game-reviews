#!/usr/bin/env node
// Pack drafting helper for authors (development only; nothing here ships or runs in verify).
//
//   node scripts/heavy.mjs "<id>: tree" -- node scripts/trainer/draft.mjs <id> tree --engine
//   node scripts/trainer/draft.mjs <id> sheet [--all] [--under "e4 c6 d4"]
//   node scripts/trainer/draft.mjs <id> text notes.txt
//   node scripts/trainer/draft.mjs <id> claims [--under "e4 c6 d4"]
//   node scripts/trainer/draft.mjs <id> moves "e4 c6 d4 d5"
//
// tree   expands scripts/trainer/drafts/<id>.spec into <id>.pgn: opponent replies follow the
//        coverage rule from sample.json, owner moves come from the spec or else from Stockfish
//        (depth 16, best four moves; a natural or often played move within 25 cp of the best;
//        the validator checks the choice again at depth 20). Text already in
//        the PGN is kept. Without --engine it stops when an evaluation is missing.
// sheet  prints one entry per owner move without an idea and per leaf without a plan, with facts.
// text   merges notes ("#ref text" for an idea, "%ref text" for a plan) into the PGN.
// claims prints every text next to who stands on, attacks and defends each square it names.
// moves  prints the cached engine choices and the sample replies of one position.
//
// Spec: headers copied to the PGN, then "min 60" (expand positions with this many sample games),
// "maxply 20", "win 250" (stop once the owner is this many cp better), and lines of SAN moves:
//   main: ...   a main line    line: ...   a line that must be in the pack
//   trap: a b | c d   a trap (tagged from the bar)    stop: ...   end the line here
//   ... +8      at the end of a line: continue it that many half-moves (most played or best replies)
//   skip: ...   never add this opponent reply (its position still has to pass the validator)
// The owner moves in main, line and trap fix the choice at their positions.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { Chess } from 'chess.js'
import { ROOT, START, compile, fenKey, packFiles, turnOf } from './build.mjs'
import { Uci } from './engine.mjs'

const [id, mode, ...rest] = process.argv.slice(2)
if (!id || !['tree', 'sheet', 'text', 'claims', 'moves'].includes(mode)) {
  console.error('usage: draft.mjs <id> tree|sheet|text|claims|moves (see the header of this file)')
  process.exit(2)
}
const flag = (name) => rest.includes(name)
const value = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined)
const files = packFiles(id)
const sample = JSON.parse(readFileSync(join(ROOT, 'scripts/trainer/sample.json'), 'utf8'))
const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim()
// One cache file per pack, so packs can be drafted at the same time; every file is read.
const CACHE = join(common, `fcr-trainer-draft-${id}.json`)
const own = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {}
const cache = { ...own }
for (const f of readdirSync(common)) if (/^fcr-trainer-draft-\w+\.json$/.test(f)) for (const [k, v] of Object.entries(JSON.parse(readFileSync(join(common, f), 'utf8')))) cache[k] ??= v
const total = (key) => Object.values(sample[key] ?? {}).reduce((a, b) => a + b, 0)
const boardAt = (key) => new Chess(`${key} 0 1`)
const uciOf = (m) => m.from + m.to + (m.promotion || '')
const step = (chess, uci) => chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
const words = (s) => s.split(/\s+/).filter((t) => t && t !== '|').map((t) => t.replace(/^\d+\.+/, '')).filter(Boolean)
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 6)

// ---------- Engine ----------

const pool = []
const workers = Number(value('--workers') ?? Math.max(1, availableParallelism() - 2))

/** Fills cache[key] = { moves: [{ uci, cp, pv }] }; `want` adds a move that is not in the best four. */
async function evaluate(items) {
  const todo = items.filter(({ key, want }) => !cache[key] || (want && !cache[key].moves.some((m) => m.uci === want)))
  if (!todo.length) return true
  if (!flag('--engine')) {
    console.error(`[draft] ${todo.length} positions need the engine at this level; run through heavy.mjs with --engine`)
    return false
  }
  while (pool.length < Math.min(todo.length, workers)) {
    const e = new Uci()
    await e.init()
    pool.push(e)
  }
  let next = 0
  const run = async (e) => {
    while (next < todo.length) {
      const { key, want } = todo[next++]
      const search = async (pv, only) => {
        e.send('ucinewgame')
        e.send(`setoption name MultiPV value ${pv}`)
        e.send(`position fen ${key} 0 1`)
        const lines = []
        const done = e.until(
          (l) => l.startsWith('bestmove'),
          (l) => {
            const m = /^info depth (\d+) .*\bmultipv (\d+) score (cp|mate) (-?\d+)(?! \w*bound).* pv (.+)$/.exec(l)
            if (!m || / (upper|lower)bound/.test(l)) return
            const v = Number(m[4])
            const pvMoves = m[5].split(' ')
            lines[m[2] - 1] = { uci: pvMoves[0], cp: m[3] === 'cp' ? v : v > 0 ? 100000 - v : -100000 - v, pv: pvMoves.slice(0, 10) }
          },
        )
        e.send(`go depth 16${only ? ` searchmoves ${only}` : ''}`)
        await done
        return lines.filter(Boolean)
      }
      if (!cache[key]) cache[key] = { moves: await search(4) }
      if (want && !cache[key].moves.some((m) => m.uci === want)) cache[key].moves.push(...(await search(1, want)))
      own[key] = cache[key]
    }
  }
  await Promise.all(pool.map(run))
  writeFileSync(CACHE + '.tmp', JSON.stringify(own))
  renameSync(CACHE + '.tmp', CACHE)
  return true
}

/** A sound move a club player would find: within 25 cp of the best, often played, else natural. */
function choose(key) {
  const { moves } = cache[key]
  const best = Math.max(...moves.map((m) => m.cp))
  const chess = boardAt(key)
  const games = total(key)
  const rank = (m) => {
    const move = step(chess, m.uci)
    chess.undo()
    const played = games >= 5 ? (sample[key][m.uci] ?? 0) / games : 0
    const home = move.color === 'w' ? '1' : '8'
    const natural = /O-O/.test(move.san) || move.captured ? 12 : 'nb'.includes(move.piece) && move.from[1] === home && move.to[1] !== home ? 10 : 0
    const odd = move.piece === 'k' && !/O-O/.test(move.san) ? 12 : move.piece === 'p' && 'abgh'.includes(move.from[0]) && !move.captured ? 10 : 0
    return m.cp - best + 40 * played + natural - odd
  }
  return moves.filter((m) => best - m.cp <= 25).sort((a, b) => rank(b) - rank(a))[0].uci
}

// ---------- Spec and tree ----------

function readSpec() {
  const spec = { headers: [], notes: [], min: 60, maxply: 20, win: 250, color: 'w', forced: new Map(), owner: new Map(), stop: new Set(), skip: new Set(), extend: new Map() }
  const RANK = { main: 3, sideline: 2, trap: 1 }
  const problems = []
  for (const raw of readFileSync(join(ROOT, `scripts/trainer/drafts/${id}.spec`), 'utf8').split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    if (line.startsWith('[')) {
      spec.headers.push(line)
      const color = /^\[PackColor "(.)"\]/.exec(line)
      if (color) spec.color = color[1]
      continue
    }
    if (line.startsWith(';')) {
      spec.notes.push(line)
      continue
    }
    const number = /^(min|maxply|win)\s+(\d+)$/.exec(line)
    if (number) {
      spec[number[1]] = Number(number[2])
      continue
    }
    const m = /^(main|line|trap|stop|skip):\s*(.*)$/.exec(line)
    if (!m) {
      problems.push(`cannot read "${line}"`)
      continue
    }
    const kind = m[1]
    const extra = Number(/ \+(\d+)$/.exec(m[2])?.[1] ?? 0)
    const text = m[2].replace(/ \+\d+$/, '')
    const sans = words(text)
    const bar = kind === 'trap' && text.includes('|') ? words(text.split('|')[0]).length : 0
    const chess = new Chess()
    for (const [i, san] of sans.entries()) {
      const key = fenKey(chess.fen())
      let move
      try {
        move = chess.move(san)
      } catch {
        problems.push(`illegal ${san} in "${line}"`)
        break
      }
      const uci = uciOf(move)
      const last = i === sans.length - 1
      if (last && kind === 'skip') {
        spec.skip.add(`${key}|${uci}`)
        break
      }
      if (last && extra) spec.extend.set(fenKey(chess.fen()), { left: extra, tag: kind === 'main' ? 'main' : kind === 'trap' ? 'trap' : 'sideline' })
      if (last && kind === 'stop') spec.stop.add(fenKey(chess.fen()))
      const tag = kind === 'main' ? 'main' : kind === 'trap' && i >= bar ? 'trap' : 'sideline'
      const edges = spec.forced.get(key) ?? new Map()
      spec.forced.set(key, edges)
      if (!edges.has(uci) || RANK[edges.get(uci)] < RANK[tag]) edges.set(uci, tag)
      if (turnOf(key) === spec.color) {
        if (spec.owner.has(key) && spec.owner.get(key) !== uci) problems.push(`two owner moves (${spec.owner.get(key)}, ${uci}) at "${sans.slice(0, i).join(' ')}"`)
        spec.owner.set(key, uci)
      }
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  return spec
}

const exclude = new Set()

async function tree() {
  const spec = readSpec()
  const header = (name) => spec.headers.map((h) => new RegExp(`^\\[${name} "(.*)"\\]`).exec(h)?.[1]).find(Boolean) ?? ''
  for (const uci of header('Exclude').split(' ').filter(Boolean)) exclude.add(uci)
  const nodes = new Map([[START, []]])
  const scope = new Set()
  const s = new Chess()
  for (const uci of header('Scope').split(' ').filter(Boolean)) {
    scope.add(fenKey(s.fen()))
    step(s, uci)
  }
  let layer = [START]
  const score = new Map()
  for (let ply = 0; layer.length; ply++) {
    const owners = layer.filter((k) => turnOf(k) === spec.color)
    // A line that continues past the sample needs the engine's reply for the opponent too.
    const guided = layer.filter((k) => turnOf(k) !== spec.color && spec.extend.has(k) && !spec.forced.has(k) && total(k) < 10)
    if (!(await evaluate([...owners.map((key) => ({ key, want: spec.owner.get(key) })), ...guided.map((key) => ({ key }))]))) process.exit(3)
    const next = []
    const add = (key, uci, tag) => {
      const chess = boardAt(key)
      const san = step(chess, uci).san
      const to = fenKey(chess.fen())
      nodes.get(key).push({ uci, san, next: to, tag })
      if (!nodes.has(to)) {
        nodes.set(to, [])
        next.push(to)
      }
      const more = spec.extend.get(key)
      if (more?.left > 1 && more.next === uci && !(spec.extend.get(to)?.left >= more.left - 1)) spec.extend.set(to, { left: more.left - 1, tag: more.tag })
      // End on the owner's answer, with the tag of the line.
      if (more?.left === 1 && more.next === uci && turnOf(to) === spec.color && !spec.extend.has(to)) spec.extend.set(to, { left: 1, tag: more.tag })
      return to
    }
    for (const key of layer) {
      const more = spec.extend.get(key)
      const forced = spec.forced.get(key) ?? new Map()
      if (turnOf(key) === spec.color) {
        if (boardAt(key).isGameOver()) continue
        const uci = spec.owner.get(key) ?? choose(key)
        if (more) {
          more.next = uci
          if (!forced.has(uci) || more.tag === 'main') forced.set(uci, more.tag)
        }
        const to = add(key, uci, forced.get(uci) ?? 'sideline')
        score.set(to, cache[key].moves.find((m) => m.uci === uci).cp)
        continue
      }
      if (scope.has(key)) {
        for (const [uci, tag] of forced) add(key, uci, tag)
        continue
      }
      const pop = Object.entries(sample[key] ?? {}).filter(([uci]) => !(ply === 0 && exclude.has(uci)))
      const games = pop.reduce((a, [, n]) => a + n, 0)
      if (more && !boardAt(key).isGameOver()) {
        more.next = [...forced.keys()][0] ?? (games >= 10 ? pop.sort((a, b) => b[1] - a[1])[0][0] : cache[key].moves[0].uci)
        if (!forced.has(more.next) || more.tag === 'main') forced.set(more.next, more.tag)
      }
      const open = forced.size > 0 || (games >= spec.min && ply < spec.maxply && (score.get(key) ?? 0) < spec.win)
      if (!open || spec.stop.has(key) || boardAt(key).isGameOver()) continue
      const replies = new Map(forced)
      let covered = pop.reduce((a, [uci, n]) => a + (replies.has(uci) ? n : 0), 0)
      for (const [uci, n] of pop.sort((a, b) => b[1] - a[1])) {
        if (replies.has(uci) || spec.skip.has(`${key}|${uci}`)) continue
        if (games >= 200 ? covered >= 0.905 * games : n < 0.05 * games) break
        replies.set(uci, 'sideline')
        covered += n
      }
      for (const [uci, tag] of replies) add(key, uci, tag)
    }
    layer = next
  }
  inheritTags(nodes)
  const old = existsSync(files.pgn) ? compile(readFileSync(files.pgn, 'utf8')).pack.nodes : {}
  const graph = {}
  for (const [key, moves] of nodes) {
    graph[key] = { moves: moves.map((e) => ({ ...e, idea: old[key]?.moves.find((o) => o.uci === e.uci)?.idea })) }
    if (!moves.length) graph[key].plan = old[key]?.plan
  }
  write(graph, spec.headers, spec.notes, spec.color)
  report(graph, spec.color)
}

/** A move whose line is only reachable through a trap is part of that trap. */
function inheritTags(nodes) {
  const seen = new Set()
  const visit = (key, trap) => {
    const id = key + trap
    if (seen.has(id)) return
    seen.add(id)
    for (const e of nodes.get(key)) {
      e.free ||= !trap && e.tag !== 'trap'
      visit(e.next, trap || e.tag === 'trap')
    }
  }
  visit(START, false)
  for (const edges of nodes.values()) for (const e of edges) {
    if (!e.free && e.tag !== 'main') e.tag = 'trap'
    delete e.free
  }
}

// ---------- Writing ----------

function write(graph, headers, notes, color) {
  const out = []
  const written = new Set()
  const RANK = { main: 0, sideline: 1, trap: 2 }
  const token = (e, key, expected, ply, forceNumber) => {
    const n = Math.floor(ply / 2) + 1
    const no = ply % 2 === 0 ? `${n}. ` : forceNumber ? `${n}... ` : ''
    const idea = [e.tag !== expected ? `[%tag ${e.tag}]` : '', e.inactive ? '[%inactive]' : '', turnOf(key) === color ? (e.idea ?? '') : ''].filter(Boolean).join(' ')
    const plan = !written.has(e.next) && graph[e.next].plan
    return `${no}${e.san}${idea ? ` {${idea}}` : ''}${plan ? ` {Plan: ${plan}}` : ''}`
  }
  const emit = (key, ply, tag, indent) => {
    for (;;) {
      if (written.has(key)) return
      written.add(key)
      const moves = graph[key].moves.map((e, i) => [e, i]).sort(([a, i], [b, j]) => Number(a.inactive ?? false) - Number(b.inactive ?? false) || RANK[a.tag] - RANK[b.tag] || i - j).map(([e]) => e)
      if (!moves.length) return
      const [first, ...others] = moves
      out.push(indent + token(first, key, tag, ply, true))
      const inherited = first.tag === 'main' ? 'sideline' : first.tag
      for (const e of others) {
        out.push(`${indent}  (${token(e, key, inherited, ply, true)}`)
        emit(e.next, ply + 1, e.tag, `${indent}   `)
        out[out.length - 1] += ')'
      }
      key = first.next
      tag = first.tag
      ply++
    }
  }
  emit(START, 0, 'main', '')
  writeFileSync(files.pgn, `${headers.join('\n')}\n\n${notes.length ? notes.join('\n') + '\n\n' : ''}${out.join('\n')}\n*\n`)
}

const headerLines = (text) => text.split('\n').filter((l) => /^\[\w+ "/.test(l))
const noteLines = (text) => text.split('\n').filter((l) => l.startsWith(';'))

function load() {
  const text = readFileSync(files.pgn, 'utf8')
  const { pack, problems } = compile(text)
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  return { graph: pack.nodes, color: pack.color, headers: headerLines(text), notes: noteLines(text) }
}

function report(graph, color) {
  const keys = Object.keys(graph)
  const cards = keys.filter((k) => turnOf(k) === color && graph[k].moves.length)
  const leaves = keys.filter((k) => !graph[k].moves.length)
  const ideas = cards.flatMap((k) => graph[k].moves).filter((e) => !e.idea).length
  const big = leaves.filter((k) => total(k) >= 200).length
  console.log(`[draft] ${id}: ${keys.length} positions, ${cards.length} cards, ${leaves.length} leaves (${big} with 200+ games); to write: ${ideas} ideas, ${leaves.filter((k) => !graph[k].plan).length} plans`)
}

// ---------- Sheets ----------

function paths(graph) {
  const out = new Map([[START, []]])
  const queue = [START]
  while (queue.length) {
    const key = queue.shift()
    for (const e of graph[key].moves) if (!out.has(e.next)) {
      out.set(e.next, [...out.get(key), e.san])
      queue.push(e.next)
    }
  }
  return out
}
const numbered = (sans) => sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}.${s}` : s)).join(' ')
const pieceName = (chess, sq) => {
  const p = chess.get(sq)
  return p ? `${p.color}${p.type.toUpperCase()}${sq}` : sq
}
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const SQUARES = [...'abcdefgh'].flatMap((f) => [...'12345678'].map((r) => f + r))

/** Pieces of `color` that are attacked and either undefended or worth more than an attacker. */
function loose(chess, color) {
  const enemy = color === 'w' ? 'b' : 'w'
  return SQUARES.flatMap((sq) => {
    const p = chess.get(sq)
    if (!p || p.color !== color) return []
    const by = chess.attackers(sq, enemy)
    if (!by.length) return []
    const guards = chess.attackers(sq, color)
    const cheap = by.some((a) => VALUE[chess.get(a).type] < VALUE[p.type])
    return !guards.length || cheap ? [`${pieceName(chess, sq)}<-${by.map((a) => pieceName(chess, a).slice(1)).join('+')}${guards.length ? '' : ' undefended'}`] : []
  })
}

function files_(chess) {
  const open = []
  const half = { w: [], b: [] }
  for (const f of 'abcdefgh') {
    const pawns = [...'2345678'].map((r) => chess.get(f + r)).filter((p) => p?.type === 'p').map((p) => p.color)
    if (!pawns.length) open.push(f)
    else if (!pawns.includes('w')) half.w.push(f)
    else if (!pawns.includes('b')) half.b.push(f)
  }
  return `open files ${open.join('') || '-'}; half-open for White ${half.w.join('') || '-'}, for Black ${half.b.join('') || '-'}`
}

function sanLine(key, ucis) {
  const chess = boardAt(key)
  const out = []
  for (const uci of ucis) {
    try {
      out.push(step(chess, uci).san)
    } catch {
      break
    }
  }
  return out.join(' ')
}

function under(path) {
  const prefix = words(value('--under') ?? '')
  return prefix.every((s, i) => path[i] === s)
}

function sheet() {
  const { graph, color } = load()
  const path = paths(graph)
  const enemy = color === 'w' ? 'b' : 'w'
  const visit = new Set()
  const show = (key) => {
    if (visit.has(key)) return
    visit.add(key)
    const node = graph[key]
    const sans = path.get(key)
    if (!node.moves.length && (flag('--all') || !node.plan) && under(sans)) {
      const chess = boardAt(key)
      const from = [...path.entries()].find(([k]) => graph[k].moves.some((e) => e.next === key && path.get(key).length === path.get(k).length + 1))?.[0]
      const uci = from && graph[from].moves.find((e) => e.next === key).uci
      const line = cache[from]?.moves.find((m) => m.uci === uci)
      console.log(`%${hash(key)} PLAN after ${numbered(sans)}\n   ${key}\n   ${files_(chess)}; expected ${line ? sanLine(from, line.pv).split(' ').slice(1).join(' ') : '?'}${node.plan ? `\n   HAS: ${node.plan}` : ''}`)
    }
    for (const e of node.moves) {
      if (turnOf(key) === color && (flag('--all') || !e.idea) && under([...sans, e.san])) {
        const chess = boardAt(key)
        const before = loose(chess, color)
        const move = step(chess, e.uci)
        const line = cache[key]?.moves.find((m) => m.uci === e.uci)
        const best = Math.max(...(cache[key]?.moves.map((m) => m.cp) ?? [0]))
        const hits = SQUARES.filter((sq) => chess.get(sq) && chess.attackers(sq, color).includes(move.to))
        const facts = [
          `score ${line?.cp ?? '?'} (best ${best})`,
          move.captured ? `captures ${move.captured.toUpperCase()}` : '',
          chess.isCheck() ? 'check' : '',
          hits.filter((s) => chess.get(s).color === enemy).length ? `attacks ${hits.filter((s) => chess.get(s).color === enemy).map((s) => pieceName(chess, s)).join(',')}` : '',
          hits.filter((s) => chess.get(s).color === color).length ? `guards ${hits.filter((s) => chess.get(s).color === color).map((s) => pieceName(chess, s)).join(',')}` : '',
          before.length ? `was loose: ${before.join(', ')}` : '',
          loose(chess, enemy).length ? `now hits: ${loose(chess, enemy).join(', ')}` : '',
          loose(chess, color).length ? `still loose: ${loose(chess, color).join(', ')}` : '',
          line ? `line ${sanLine(key, line.pv).split(' ').slice(1, 7).join(' ')}` : '',
        ].filter(Boolean)
        console.log(`#${hash(`${key}|${e.uci}`)} [${e.tag}] ${numbered(sans)} => ${e.san}${move.color === 'b' || sans.length % 2 ? '' : ''}\n   ${facts.join('; ')}${e.idea ? `\n   HAS: ${e.idea}` : ''}`)
      }
      show(e.next)
    }
  }
  show(START)
}

function applyText() {
  const { graph, color, headers, notes } = load()
  const refs = new Map()
  for (const [key, node] of Object.entries(graph)) {
    if (!node.moves.length) refs.set(`%${hash(key)}`, (t) => (node.plan = t))
    if (turnOf(key) === color) for (const e of node.moves) refs.set(`#${hash(`${key}|${e.uci}`)}`, (t) => (e.idea = t))
  }
  let done = 0
  const bad = []
  for (const line of readFileSync(rest[0], 'utf8').split('\n')) {
    const m = /^([#%][0-9a-f]{6})\s+(.+)$/.exec(line.trim())
    if (!m) {
      if (line.trim()) bad.push(`cannot read: ${line}`)
      continue
    }
    if (/[{}]/.test(m[2])) bad.push(`braces are not allowed: ${line}`)
    else if (!refs.has(m[1])) bad.push(`unknown reference ${m[1]}`)
    else {
      refs.get(m[1])(m[2].replace(/^Plan:\s*/, ''))
      done++
    }
  }
  write(graph, headers, notes, color)
  console.log(`[draft] ${done} texts merged`)
  if (bad.length) console.error(bad.join('\n'))
  report(graph, color)
}

function claims() {
  const { graph, color } = load()
  const path = paths(graph)
  const about = (key, text) => {
    const chess = boardAt(key)
    return [...new Set(text.match(/\b[a-h][1-8]\b/g) ?? [])].map((sq) => `${pieceName(chess, sq)} W[${chess.attackers(sq, 'w').map((a) => pieceName(chess, a).slice(1))}] B[${chess.attackers(sq, 'b').map((a) => pieceName(chess, a).slice(1))}]`).join('; ')
  }
  for (const [key, node] of Object.entries(graph)) {
    const sans = path.get(key)
    if (node.plan && under(sans)) console.log(`%${hash(key)} ${numbered(sans)}\n   PLAN: ${node.plan}\n   ${key}\n   ${files_(boardAt(key))}\n   ${about(key, node.plan)}`)
    if (turnOf(key) === color) for (const e of node.moves) if (e.idea && under([...sans, e.san])) console.log(`#${hash(`${key}|${e.uci}`)} ${numbered([...sans, e.san])}\n   IDEA: ${e.idea}\n   ${about(e.next, e.idea)}`)
  }
}

async function movesAt() {
  const chess = new Chess()
  for (const san of words(rest[0] ?? '')) chess.move(san)
  const key = fenKey(chess.fen())
  const games = total(key)
  const san = (uci) => step(boardAt(key), uci).san
  console.log(`${key}  ${games} games: ${Object.entries(sample[key] ?? {}).slice(0, 12).map(([u, n]) => `${san(u)} ${n} (${((100 * n) / games).toFixed(1)}%)`).join(', ')}`)
  if (!(await evaluate([{ key }]))) return
  for (const m of cache[key].moves) console.log(`  ${san(m.uci)} ${m.cp}: ${sanLine(key, m.pv)}`)
}

mkdirSync(join(ROOT, 'scripts/trainer/drafts'), { recursive: true })
await { tree, sheet, text: applyText, claims, moves: movesAt }[mode]()
for (const e of pool) e.quit()
