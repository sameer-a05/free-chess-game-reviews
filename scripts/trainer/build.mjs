#!/usr/bin/env node
// Opening Trainer pack compiler: src/trainer/repertoires/<id>.pgn -> <id>.json (a Pack, see
// src/trainer/types.ts). Run `node scripts/trainer/build.mjs [--pack <id>]`; the validator
// (scripts/trainer/validate.mjs) rebuilds every pack in memory and fails if the committed
// JSON differs, so always rebuild after editing a PGN.
//
// PGN convention (one game per pack, variations in parentheses):
//
//   [PackId "alapin"]               required, matches the file name
//   [PackName "vs Sicilian: Alapin"] required, shown in the trainer
//   [PackColor "w"]                 required, the owner's color: w or b
//   [Scope "e2e4 c7c5"]             optional, UCI moves from the start that define the opening.
//                                   Opponent positions on this path choose the opening, so the
//                                   coverage rule does not apply to them.
//   [Exclude "e2e4"]                optional, UCI opponent replies that the pack deliberately does
//                                   not cover, at the FIRST opponent position after the Scope only
//                                   (e.g. a Black pack against 1.d4/1.c4/1.Nf3 excludes 1.e4 at the
//                                   start). They are left out of that position's coverage
//                                   denominator and must not appear in the pack there.
//
//   Comments go AFTER the move they describe:
//   {text}                 after an owner move: the idea of that move (exactly one per owner
//                          move, written once even if the move is reached by several paths).
//   {Plan: text}           the plan for the position after the move. Every leaf needs one.
//   [%tag main|sideline|trap]  inside a comment: the tag of that move. Untagged moves take the
//                          tag of the previous move in the same line. The first move of the
//                          game is main; the first move of a variation is sideline (or trap if
//                          the move it replaces is a trap).
//   [%inactive]            inside a comment after an owner move: a stored alternative, used
//                          only if the owner picks it in the editor.
//   Free text after an opponent move is an error (put trap notes in the owner reply's idea).
//   Move numbers, NAGs ($1, !, ?) and the result token are ignored.
//
// Graph rules: nodes are keyed by the first four FEN fields (chess.js, legal en passant only),
// so transpositions merge. When the same move is reached by two paths the strongest tag wins
// (main > sideline > trap), ideas and plans must not disagree, and the move is active unless
// every path marks it inactive. Edge weight: an opponent move's sample count at its position;
// an owner move's weight is the number of sample games that continued from the position it
// reaches. Both are 0 when unobserved. Popularity comes from <id>.popularity.json.
//
// Output is deterministic: nodes sorted by key, one node per line; owner moves active first
// then in PGN order; opponent moves by weight, then PGN order.
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const REPERTOIRES = join(ROOT, 'src/trainer/repertoires')
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
const TAG_RANK = { main: 3, sideline: 2, trap: 1 }

export const fenKey = (fen) => fen.split(' ').slice(0, 4).join(' ')
export const turnOf = (key) => key.split(' ')[1]
export const boardOf = (key) => new Chess(`${key} 0 1`)

// ---------- PGN parsing ----------

const TOKEN =
  /\{[^}]*\}|;[^\n]*|\[\s*[A-Za-z0-9_]+\s+"(?:[^"\\]|\\.)*"\s*\]|\(|\)|\$\d+|1-0|0-1|1\/2-1\/2|\*|\d+\.+|[!?]+|[^\s(){};\[\]$]+/g

/** Parses one PGN game into { headers, line, problems }. A line is an array of moves;
 *  each move is { san, comments: string[], vars: line[] } where vars are alternatives to it. */
export function parsePgn(text) {
  const headers = {}
  const problems = []
  const root = []
  const stack = [root]
  let last = null // last move of the current line
  const lastStack = []
  let movetext = false
  for (const m of text.replace(/^%.*$/gm, '').matchAll(TOKEN)) {
    const tok = m[0]
    if (tok.startsWith('[') && !movetext) {
      const h = /^\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]$/.exec(tok)
      if (h) headers[h[1]] = h[2].replace(/\\(.)/g, '$1')
      continue
    }
    movetext = true
    const line = stack[stack.length - 1]
    if (tok.startsWith('{')) {
      const body = tok.slice(1, -1).replace(/\s+/g, ' ').trim()
      if (!last) problems.push(`comment before the first move of a line is not allowed: {${body}}`)
      else last.comments.push(body)
    } else if (tok.startsWith(';')) {
      // line comment: ignored
    } else if (tok === '(') {
      if (!last) {
        problems.push('a variation must follow a move')
        stack.push([])
      } else {
        const v = []
        last.vars.push(v)
        stack.push(v)
      }
      lastStack.push(last)
      last = null
    } else if (tok === ')') {
      if (stack.length === 1) problems.push('unbalanced ")"')
      else {
        stack.pop()
        last = lastStack.pop()
      }
    } else if (/^(\$\d+|\d+\.+|[!?]+|1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) {
      // move numbers, NAGs and results carry no data
    } else {
      const san = tok.replace(/[!?]+$/, '')
      const move = { san, comments: [], vars: [] }
      line.push(move)
      last = move
    }
  }
  if (stack.length !== 1) problems.push('unbalanced "(": a variation is not closed')
  return { headers, line: root, problems }
}

function readComments(comments) {
  const out = { tag: undefined, inactive: false, idea: undefined, plan: undefined, problems: [] }
  for (const raw of comments) {
    let text = raw
    text = text.replace(/\[%tag\s+([a-z]+)\]/g, (_, t) => {
      if (!TAG_RANK[t]) out.problems.push(`unknown tag "${t}"`)
      else if (out.tag && out.tag !== t) out.problems.push(`two tags "${out.tag}" and "${t}"`)
      else out.tag = t
      return ''
    })
    text = text.replace(/\[%inactive\]/g, () => {
      out.inactive = true
      return ''
    })
    const unknown = /\[%[^\]]*\]/.exec(text)
    if (unknown) out.problems.push(`unknown command ${unknown[0]}`)
    text = text.replace(/\s+/g, ' ').trim()
    if (!text) continue
    const plan = /^Plan:\s*(.*)$/i.exec(text)
    if (plan) {
      if (out.plan) out.problems.push('two plans after one move')
      out.plan = plan[1].trim()
    } else {
      if (out.idea) out.problems.push('two idea comments after one move')
      out.idea = text
    }
  }
  return out
}

// ---------- Compiling ----------

const sum = (map) => (map ? Object.values(map).reduce((a, b) => a + b, 0) : 0)

/** Compiles PGN text into { pack, scope, exclude, problems }. Never throws on content errors:
 *  problems lists every illegal move, conflicting comment and bad header. */
export function compile(text, { popularity = {} } = {}) {
  const { headers, line, problems } = parsePgn(text)
  const id = headers.PackId
  const name = headers.PackName
  const color = headers.PackColor
  if (!id) problems.push('missing [PackId] header')
  if (!name) problems.push('missing [PackName] header')
  if (color !== 'w' && color !== 'b') problems.push('[PackColor] must be "w" or "b"')
  const scope = (headers.Scope || '').split(/\s+/).filter(Boolean)
  const exclude = (headers.Exclude || '').split(/\s+/).filter(Boolean)
  const nodes = new Map() // key -> { moves: Map(uci -> edge), order: number, plan }
  const ideaSeen = new Map()
  const node = (key) => {
    let n = nodes.get(key)
    if (!n) nodes.set(key, (n = { moves: new Map(), plan: undefined }))
    return n
  }
  node(START)
  let seq = 0

  const walk = (moves, fen, parentTag, trail) => {
    let chess = new Chess(fen)
    let prevTag = parentTag
    for (const mv of moves) {
      const before = chess.fen()
      const key = fenKey(before)
      const n = node(key)
      const c = readComments(mv.comments)
      const turn = chess.turn()
      const here = `${chess.moveNumber()}${turn === 'w' ? '.' : '...'}${mv.san}`
      const where = [...trail.slice(-7), here].join(' ')
      for (const p of c.problems) problems.push(`${where}: ${p}`)
      const tag = c.tag || prevTag
      // Alternatives to this move start from the same position; they are compiled after it so
      // the PGN's main move comes first.
      const trailBefore = trail
      const alternatives = () => {
        for (const v of mv.vars) walk(v, before, tag === 'main' ? 'sideline' : tag, trailBefore)
      }
      let res
      try {
        res = chess.move(mv.san)
      } catch {
        problems.push(`${where}: illegal move in ${before}`)
        alternatives()
        return
      }
      const owner = turn === color
      const uci = res.from + res.to + (res.promotion || '')
      const next = fenKey(chess.fen())
      node(next)
      if (!owner && c.idea) problems.push(`${where}: text after an opponent move (put it in the reply's idea)`)
      if (!owner && c.inactive) problems.push(`${where}: only owner moves can be inactive`)
      let e = n.moves.get(uci)
      if (!e) {
        e = { uci, san: res.san, next, tag, inactive: c.inactive, idea: undefined, seq: seq++ }
        n.moves.set(uci, e)
      } else {
        if (TAG_RANK[tag] > TAG_RANK[e.tag]) e.tag = tag
        if (!c.inactive) e.inactive = false
      }
      if (owner && c.idea) {
        const k = `${key}|${uci}`
        if (e.idea && e.idea !== c.idea) problems.push(`${where}: a different idea for this move was already given at ${ideaSeen.get(k)}`)
        else {
          e.idea = c.idea
          ideaSeen.set(k, where)
        }
      }
      if (c.plan) {
        const nn = node(next)
        if (nn.plan && nn.plan !== c.plan) problems.push(`${where}: a different plan for this position was already given`)
        nn.plan = c.plan
      }
      prevTag = tag
      trail = [...trail, here]
      const after = chess.fen()
      alternatives()
      chess = new Chess(after)
    }
  }
  walk(line, new Chess().fen(), 'main', [])

  const out = {}
  for (const key of [...nodes.keys()].sort()) {
    const n = nodes.get(key)
    const owner = turnOf(key) === color
    const pop = popularity[key]
    const edges = [...n.moves.values()].map((e) => ({
      ...e,
      weight: owner ? sum(popularity[e.next]) : (pop?.[e.uci] ?? 0),
    }))
    edges.sort(owner ? (a, b) => Number(a.inactive) - Number(b.inactive) || a.seq - b.seq : (a, b) => b.weight - a.weight || a.seq - b.seq)
    const moves = edges.map((e) => {
      const o = { uci: e.uci, san: e.san, next: e.next, tag: e.tag, weight: e.weight }
      if (e.idea !== undefined) o.idea = e.idea
      if (e.inactive) o.inactive = true
      return o
    })
    out[key] = n.plan !== undefined ? { moves, plan: n.plan } : { moves }
  }
  return { pack: { id: id ?? '', name: name ?? '', color: color ?? 'w', nodes: out }, scope, exclude, problems }
}

/** Compact, diff-friendly JSON: one node per line. */
export function serializePack(pack) {
  const lines = Object.keys(pack.nodes)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${JSON.stringify(pack.nodes[k])}`)
  return `{"id":${JSON.stringify(pack.id)},"name":${JSON.stringify(pack.name)},"color":${JSON.stringify(pack.color)},"nodes":{\n${lines.join(',\n')}\n}}\n`
}

/** Popularity subset for a pack: the full reply map of every opponent-to-move position. */
export function extractPopularity(pack, sample) {
  const out = {}
  for (const key of Object.keys(pack.nodes).sort()) {
    if (turnOf(key) === pack.color) continue
    const replies = sample[key]
    if (!replies) continue
    const sorted = Object.entries(replies).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    out[key] = Object.fromEntries(sorted)
  }
  return out
}

export function serializePopularity(pop) {
  const lines = Object.keys(pop)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${JSON.stringify(pop[k])}`)
  return lines.length ? `{\n${lines.join(',\n')}\n}\n` : '{}\n'
}

// ---------- Files ----------

export const packFiles = (id, dir = REPERTOIRES) => ({
  pgn: join(dir, `${id}.pgn`),
  json: join(dir, `${id}.json`),
  popularity: join(dir, `${id}.popularity.json`),
  engine: join(dir, `${id}.engine.json`),
  exceptions: join(dir, `${id}.exceptions.json`),
})

export const readJson = (file, fallback) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fallback)

export function packIds(dir = REPERTOIRES) {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.pgn'))
    .map((f) => f.slice(0, -4))
    .sort()
}

/** Builds one pack from its committed files and writes <id>.json. Returns the compile result. */
export function buildPack(id, dir = REPERTOIRES) {
  const f = packFiles(id, dir)
  const result = compile(readFileSync(f.pgn, 'utf8'), { popularity: readJson(f.popularity, {}) })
  if (result.pack.id !== id) result.problems.push(`[PackId "${result.pack.id}"] does not match the file name ${id}.pgn`)
  if (!result.problems.length) writeFileSync(f.json, serializePack(result.pack))
  return result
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
  const args = process.argv.slice(2)
  const i = args.indexOf('--pack')
  const all = packIds()
  if (i >= 0 && (!args[i + 1] || args[i + 1].startsWith('--') || !all.includes(args[i + 1]))) {
    console.error(`[build] --pack needs a pack id; known packs: ${all.join(', ') || 'none'}`)
    process.exit(2)
  }
  const ids = i >= 0 ? [args[i + 1]] : all
  let failed = false
  for (const id of ids) {
    const { pack, problems } = buildPack(id)
    if (problems.length) {
      failed = true
      console.error(`[build] ${id}: ${problems.length} problem(s), JSON not written`)
      for (const p of problems) console.error(`  - ${p}`)
    } else console.error(`[build] ${id}: ${Object.keys(pack.nodes).length} positions written`)
  }
  process.exit(failed ? 1 : 0)
}
