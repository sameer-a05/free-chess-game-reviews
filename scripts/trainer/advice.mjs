#!/usr/bin/env node
// Explanation checker: finds every move written in a pack's ideas, plans and trap notes, places
// it on a board, and checks the ones the text recommends with Stockfish.
//
//   npm run trainer:validate                      offline, from the committed records (part of verify)
//   node scripts/heavy.mjs "content: advice" -- node scripts/trainer/advice.mjs --engine [--pack <id>]
//                                                 search the missing records at depth 20
//   node scripts/trainer/advice.mjs [--pack <id>] [--list]
//                                                 report only; --list prints how each move was read
//
// Reading a text. "...Nf6" is Black's move and "Nf3" White's. In an unbroken run such as
// "...dxe5 dxe5 Nd5" the sides alternate. A bare square ("e5") counts as a pawn move only after a
// word that makes it one ("play e5", "if e5"); otherwise it names a square.
//
// Placing a move. An idea belongs to the positions before and after its move, a plan to the
// position it is attached to. A written move is placed right after the previous move of the text
// when it answers it, else on the text's own position. An opponent move the text leaves out is
// Stockfish's best reply for a plan's first step and a pass for its later steps. What fits only
// after one or two unwritten moves counts as "legal later". A move already played in the line may
// be named. Anything else is an ERROR, unless the text says the move is impossible.
//
// Judging a move. Every owner move is searched, except those the text calls bad, hypothetical or
// ruled out ("not recommended" in the report):
//  - in a line the text spells out, or as a plan's first step after the best reply, it may be at
//    most 1.5 pawns worse than Stockfish's best move;
//  - as a later step, with the opponent passing, it may not leave the owner more than 1.5 pawns
//    worse than before that step (comparing with the best move would only measure the free tempo);
//  - it may never allow a forced mate that could be avoided.
// If the best reply is a capture or a check, a plan's first step is judged like a later step,
// because such a reply needs its own answer whatever the plan is. Scores are capped at +/-10
// pawns, so a win that stays a win is not a finding.
//
// Not covered: claims in words ("wins a pawn", "threatens mate") and moves written in words
// ("castle", "take back with the pawn"). A chess reviewer has to read those.
//
// Records: scripts/trainer/advice/<id>.json, "<position>" -> [best move, score] and
// "<position>|<uci>" -> score (centipawns for the side to move). A missing record fails.
// Reviewed cases: scripts/trainer/advice/<id>.reviewed.json, a list of { text, move, reason } for
// findings a chess reviewer judged to be right as written. An entry that matches nothing fails.
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { ROOT, START, boardOf, fenKey, packFiles, packIds, readJson, turnOf } from './build.mjs'
import { ENGINE_NAME, Uci } from './engine.mjs'

export const DEPTH = 20
export const MAX_DROP = 150
const CAP = 1000
const MATE = 90000
const DIR = join(ROOT, 'scripts/trainer/advice')
export const adviceFiles = (id) => ({ records: join(DIR, `${id}.json`), reviewed: join(DIR, `${id}.reviewed.json`) })

const other = (side) => (side === 'w' ? 'b' : 'w')
const cap = (cp) => Math.max(-CAP, Math.min(CAP, cp))

// ---------- reading ----------

const MOVE = /(?<![A-Za-z0-9-])(?:(\d+)(\.{3}|\.)\s?|(\.{3}))?(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)(?:-([a-h][1-8]))?[+#]?(?![A-Za-z0-9])/g
const BARE = /^[a-h][1-8]$/
/** Words after which a bare square is a pawn move. */
const PUSH = /(?:\b(?:play|plays|played|push|pushes|then|prepare|prepares|preparing|after|if|once|later|followed by|met by|answer with|answered by|meet \S+ with|reply|replies|threat of|continue with|instead|first)|\bbreak|\bwith)\s$/i
/** The clause calls the move bad or hypothetical, or (before the move) rules it out. */
const BAD = /\b(?:mistake|blunder|loses?|losing|drops?|would (?:lose|drop|allow|leave|let|cost|give|hang|trap|fail|only|just|be (?:worse|bad|a mistake))|cannot|can't|too early|fails?|runs into|walks into|careful|beware|impossible|tempting|wrong|bad)\b/i
const BAD_BEFORE = /\b(?:no longer|not|don't|never|avoids?|without|instead of|rather than|prevents?|prevented|stops?|before)\b/i
/** "Bxd6 allows ...Qxf2 mate": the move before the word is the bad one. */
const BAD_AFTER = /^[^,;]*\ballows?\b/i
/** The text offers another move for the position its own move was played in. */
const ALTERNATIVE = /\b(?:instead|rather|than|trading|taking)\b/i
/** The text says the move is for later. */
const LATER = /\b(?:later|once|when|eventually|goal|after|if|unless|until|before|ideas?|threat(?:s|ens?|ened)?|possible|prepares?|preparing|aim|so that|ready|in the air|follows?|next)\b/i
/** The clause tells the reader to play the move. */
const ADVISED = /\b(?:play|continue|follow|develop|prepare|push|reply|answer|then|with)\b(?!.*\bthen the\b)/i
/** Somebody else castles, or nobody does. */
const NO_CASTLING = /\b(?:he|she|they|cannot|can't|never|not|hard to|unable to|before|let|lets)\b/i
const IMPOSSIBLE = /\b(?:cannot|can't|can no longer|no longer|not|never|impossible|prevents?|prevented|stops?|without|illegal|pinned)\b/i

/** Splits a text into mentions: { san, side, start, end, clause, sentence, chained, bare, number }. */
export function mentions(text) {
  const found = []
  for (const m of text.matchAll(MOVE)) {
    const [whole, number, dots, ellipsis, san, route] = m
    if (BARE.test(san) && route) continue // "the d4-e5 center"
    const item = { san, side: ellipsis || dots === '...' ? 'b' : 'w', start: m.index, end: m.index + whole.length, number: number ? Number(number) : 0, dotted: !!(ellipsis || number) }
    found.push(item)
    if (route) found.push({ ...item, san: san[0] + route, start: m.index + 1, route: true })
  }
  const masked = [...text]
  for (const m of found) for (let i = m.start; i < m.end; i++) masked[i] = 'x'
  const plain = masked.join('')
  const cut = (re, at) => {
    let from = 0
    for (const b of plain.matchAll(re)) {
      if (b.index >= at) return [from, b.index]
      from = b.index + b[0].length
    }
    return [from, plain.length]
  }
  const out = []
  for (const m of found) {
    const prev = out.at(-1)
    const gap = prev ? text.slice(prev.end, m.start) : ''
    m.chained = !!prev && !m.route && prev.end < m.start && /^\s+$/.test(gap)
    if (m.chained && !m.dotted) m.side = other(prev.side)
    m.bare = BARE.test(m.san)
    m.or = /^,? or\s$/.test(gap)
    if (m.bare && !m.dotted && !m.chained) {
      const before = text.slice(0, m.start)
      const listed = prev && !prev.square && /^(?:,|,? (?:and|or|then|and then))\s$/.test(gap)
      m.square = !(PUSH.test(before) || listed)
    }
    const s = cut(/[.;:!?]\s/g, m.start)
    const c = cut(/[.;:!?,]\s|\s(?:but|because|so|while|since|as|where|which|before)\s/g, m.start)
    m.sentence = s[0]
    m.sentenceText = text.slice(...s)
    m.clause = text.slice(...c)
    m.lead = text.slice(s[0], m.start)
    out.push(m)
  }
  return out.filter((m) => !m.square)
}

// ---------- boards ----------

function play(key, san) {
  try {
    const board = boardOf(key)
    const move = board.move(san.replace(/[+#]$/, ''))
    return { key: fenKey(board.fen()), uci: move.lan, san: move.san }
  } catch {
    return undefined
  }
}

/** The same position with the other side to move, or undefined when the side to move is in check. */
function pass(key) {
  const board = boardOf(key)
  if (board.isCheck()) return undefined
  const f = key.split(' ')
  return `${f[0]} ${other(f[1])} ${f[2]} -`
}

const moveOn = (key, uci) => {
  const board = boardOf(key)
  board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return fenKey(board.fen())
}

/** Legal after one or two unwritten moves of the same side, or one unwritten opponent move? */
function legalLater(keys, side, san) {
  const target = san.replace(/=.*/, '').slice(-2)
  const steps = (from) => {
    const out = []
    for (const key of from) {
      const own = turnOf(key) === side ? key : pass(key)
      if (own) for (const m of boardOf(own).moves({ verbose: true })) out.push([own, m])
    }
    return out
  }
  const tried = new Set()
  const works = (key) => {
    if (!key || tried.has(key)) return false
    tried.add(key)
    return !!play(key, san)
  }
  const own = steps(keys).map(([key, m]) => ({ key: pass(moveOn(key, m.lan)), to: m.to }))
  if (own.some((x) => works(x.key))) return true
  for (const key of keys) {
    const theirs = turnOf(key) === side ? pass(key) : key
    if (!theirs) continue
    for (const m of boardOf(theirs).moves({ verbose: true })) {
      const next = moveOn(theirs, m.lan)
      if (works(next)) return true
      // An opponent move, one own preparing move, then the written move.
      if (m.to !== target && !m.captured) continue
      for (const p of boardOf(next).moves({ verbose: true })) if (works(pass(moveOn(next, p.lan)))) return true
    }
  }
  for (const { key } of own) if (key) for (const m of boardOf(key).moves({ verbose: true })) if (works(pass(moveOn(key, m.lan)))) return true
  return false
}

// ---------- one text ----------

/**
 * Reads one text. A generator: it yields { key } or { key, uci } whenever it needs an engine record
 * and receives { best, cp } or { cp }, so the same code runs offline and with a live engine.
 */
export function* readText({ text, color, before, after, own, path, sans = [] }) {
  const results = []
  const base = after
  let line // position after the last placed move
  let plan = base // the text's own plan so far, with the opponent passing in between
  let shadow // the opponent moves of this passage, played on `plan` instead of on the text's position
  let last
  let started = false // an owner move has been placed
  let branch = false // `line` contains an opponent move the text wrote ("If ...a6, Bd3")
  const free = (key, m) => {
    const k = key && turnOf(key) !== m.side && pass(key)
    return k && play(k, m.san) && { on: k, kind: 'free', from: key }
  }
  const exact = (key, m, kind = 'exact') => key && turnOf(key) === m.side && play(key, m.san) && { on: key, kind }
  const place = function* (m) {
    if (m.number) {
      const ply = (m.number - 1) * 2 + (m.side === 'b' ? 1 : 0)
      if (path[ply] && play(path[ply], m.san)) return { on: path[ply], kind: 'named' }
    }
    const follows = last && (m.chained || last.sentence === m.sentence)
    if (m.side !== color) {
      if (m.chained || (follows && last.side === color)) {
        const hit = exact(line, m)
        if (hit) return hit
      }
      return exact(base, m) || (follows && free(line, m)) || exact(line, m) || exact(before, m) || free(plan, m) || free(line, m) || free(base, m) || free(before, m)
    }
    // "Bd3 or Be2": the alternative is played in the same position.
    if (last?.side === color && last.on && m.or) {
      const hit = exact(last.on, m, last.kind)
      if (hit) return { ...hit, from: last.from }
    }
    if (last && last.side !== color && follows) {
      const hit = exact(line, m) || exact(shadow, m, 'free')
      if (hit) return hit.on === shadow ? { ...hit, from: shadow } : hit
    }
    if (ALTERNATIVE.test(m.clause) && m.san !== own) {
      const hit = exact(before, m)
      if (hit) return hit
    }
    // The first step of a plan has to work against the best reply, unless that reply is a capture
    // or a check (those need an answer of their own, whatever the plan is) or the text itself
    // says what to do about it.
    if (!started && !LATER.test(m.lead + m.clause) && turnOf(base) !== color && !boardOf(base).isGameOver()) {
      const r = yield { key: base }
      const reply = boardOf(base).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] })
      const next = moveOn(base, r.best)
      const answered = all.some((x) => x.side !== color && x.san === reply.san.replace(/[+#]$/, ''))
      const forcing = reply.captured || /[+#]/.test(reply.san) || answered
      if (play(next, m.san) && (!forcing || !free(base, m))) return { on: next, kind: 'reply', reply: reply.san }
    }
    // In check the opponent cannot pass, so the best reply is played.
    for (const key of [follows && line, !started && base]) {
      if (!key || turnOf(key) === color || !boardOf(key).isCheck() || boardOf(key).isGameOver()) continue
      const r = yield { key }
      const hit = exact(moveOn(key, r.best), m, 'reply')
      if (hit) return { ...hit, reply: boardOf(key).move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }).san }
    }
    return (follows && free(line, m)) || free(plan, m) || free(base, m) || free(line, m) || exact(line, m) || exact(shadow, m, 'free') || exact(before, m)
  }
  const all = mentions(text)
  for (const m of all) {
    if (own && m.san === own.replace(/[+#]$/, '') && m.side === color) continue
    // "castle, then ...Re8": castling is a step of the plan even though it is not written as a move.
    const castles = [...text.slice(0, m.start).matchAll(/\bcastle\b/gi)].some((c) => {
      const said = text.slice(0, c.index).split(/[.;:,!?]\s/).at(-1)
      return c.index >= (last?.end ?? 0) && !NO_CASTLING.test(said) && !said.includes(color === 'w' ? 'Black' : 'White')
    })
    if (castles) {
      const p = turnOf(plan) === color ? plan : pass(plan)
      const c = p && (/\bcastle (?:long|queenside)/i.test(text) ? play(p, 'O-O-O') : (play(p, 'O-O') ?? play(p, 'O-O-O')))
      if (c) plan = c.key
      started = true
    }
    let side = m.side
    let hit = yield* place(m)
    const near = [...new Set([line, base, plan, before].filter(Boolean))]
    // Black's move written without dots, but only when White could not play it even later.
    if (!hit && !m.dotted && !m.bare && !legalLater(near, m.side, m.san)) {
      hit = yield* place({ ...m, side: other(m.side) })
      if (hit) side = other(m.side)
    }
    const item = { san: m.san, side, start: m.start, clause: m.clause.trim(), sentence: m.sentenceText.trim() }
    if (!hit) {
      if (m.bare && !m.dotted) continue // a square after all
      // "Black's ...a6 cost time": a move already on the board.
      const played = sans.some((x, i) => x.replace(/[+#]$/, '') === m.san && (i % 2 ? 'b' : 'w') === m.side)
      if (played) {
        item.status = 'played'
        if (m.side === color && ADVISED.test(m.clause.slice(0, m.clause.indexOf(m.san)))) item.fault = 'has already been played'
      }
      else if (legalLater(near, m.side, m.san)) item.status = 'later'
      else item.status = IMPOSSIBLE.test(m.sentenceText) ? 'impossible' : 'illegal'
      results.push(item)
      last = { ...m, side }
      line = shadow = undefined
      continue
    }
    const moved = play(hit.on, m.san)
    Object.assign(item, { undotted: side !== m.side || undefined, on: hit.on, uci: moved.uci, board: hit.kind, status: 'legal', reply: hit.reply })
    if (side === color && hit.kind !== 'named') {
      const lead = m.clause.slice(0, Math.max(0, m.clause.indexOf(m.san)))
      // "...dxe5 loses a pawn to Qxd8+": the bad move is the opponent's, and the answer must be good.
      const culprit = all.findLast((x) => x.side !== color && x.end <= m.start && x.start >= m.start - lead.length)
      const blame = culprit ? m.clause.slice(0, culprit.start - m.start + lead.length) + m.clause.slice(lead.length) : m.clause
      if (BAD.test(blame) || BAD_BEFORE.test(lead) || BAD_AFTER.test(m.clause.slice(lead.length))) item.exempt = true
      else {
        // With a free move only the move itself matters; the best move is needed when it gets mated.
        let best = hit.kind === 'free' ? undefined : yield { key: hit.on }
        const mine = best?.best === moved.uci ? best : yield { key: hit.on, uci: moved.uci }
        if (mine.cp < -MATE) best ??= yield { key: hit.on }
        Object.assign(item, { best: best?.best, bestCp: best?.cp, cp: mine.cp, judged: true })
        if (mine.cp < -MATE && best.cp >= -MATE) item.fault = 'allows a forced mate'
        else if (hit.kind === 'free') {
          const start = yield { key: hit.from }
          const from = turnOf(hit.from) === color ? start.cp : -start.cp
          item.baseCp = from
          if (cap(from) - cap(mine.cp) > MAX_DROP) item.fault = `leaves the owner ${((cap(from) - cap(mine.cp)) / 100).toFixed(1)} pawns worse off, even if the opponent does nothing first`
        } else if (cap(best.cp) - cap(mine.cp) > MAX_DROP) item.fault = `is ${((cap(best.cp) - cap(mine.cp)) / 100).toFixed(1)} pawns worse than the best move${hit.reply ? ` after ${color === 'w' ? '...' : ''}${hit.reply}` : ''}`
      }
    }
    results.push(item)
    if (hit.kind === 'named') continue
    const follows = last && (m.chained || last.sentence === m.sentence)
    const previous = line
    line = moved.key
    if (side === color) {
      started = true
      shadow = undefined
      // An answer to one written reply is not part of the plan against the others.
      branch = branch && (hit.on === previous || hit.from === previous || (m.or && last?.side === color))
      const p = turnOf(plan) === color ? plan : pass(plan)
      const step = p && !branch && play(p, m.san)
      if (step) plan = step.key
    } else {
      branch = true
      const k = follows && shadow ? shadow : plan
      const p = turnOf(k) === side ? k : pass(k)
      shadow = p ? play(p, m.san)?.key : undefined
    }
    last = { ...m, side, on: hit.on, kind: hit.kind, from: hit.from }
  }
  return results
}

/** Every text of a pack with its positions. */
export function texts(pack) {
  const paths = new Map([[START, [START]]])
  const sans = new Map([[START, []]])
  const queue = [START]
  while (queue.length) {
    const key = queue.shift()
    for (const e of pack.nodes[key]?.moves ?? []) {
      if (paths.has(e.next)) continue
      paths.set(e.next, [...paths.get(key), e.next])
      sans.set(e.next, [...sans.get(key), e.san])
      queue.push(e.next)
    }
  }
  const label = (key, extra) => [...(sans.get(key) ?? []), ...(extra ? [extra] : [])].map((s, i) => (i % 2 ? s : `${i / 2 + 1}.${s}`)).join(' ')
  const out = []
  for (const [key, node] of Object.entries(pack.nodes)) {
    for (const e of node.moves) {
      if (e.idea?.trim()) out.push({ kind: 'idea', at: label(key, e.san), text: e.idea, color: pack.color, before: key, after: e.next, own: e.san, path: [...(paths.get(key) ?? []), e.next], sans: [...(sans.get(key) ?? []), e.san] })
    }
    if (node.plan?.trim()) {
      const path = paths.get(key) ?? [key]
      out.push({ kind: 'plan', at: label(key), text: node.plan, color: pack.color, before: path.at(-2), after: key, path, sans: sans.get(key) ?? [] })
    }
  }
  return out
}

class Missing extends Error {}
const recordKey = ({ key, uci }) => (uci ? `${key}|${uci}` : key)
const answer = (records, q) => {
  const r = records[recordKey(q)]
  if (r === undefined) return undefined
  return q.uci ? { cp: r } : { best: r[0], cp: r[1] }
}

/** Runs one text against the committed records. Throws Missing when one is absent. */
function runOffline(item, records, used) {
  const it = readText(item)
  let step = it.next()
  while (!step.done) {
    const a = answer(records, step.value)
    if (!a) throw new Missing()
    used?.add(recordKey(step.value))
    step = it.next(a)
  }
  return step.value
}

/** @returns {{ errors: string[], report: object, items: object[] }} */
export function checkAdvice(pack, file = {}, reviewed = []) {
  const errors = []
  const items = []
  const used = new Set()
  const records = file.engine === ENGINE_NAME && file.depth >= DEPTH ? file.records : {}
  const report = { id: pack.id, texts: 0, moves: 0, judged: 0, later: 0, played: 0, exempt: 0, impossible: 0, illegal: 0, engine: 0, reviewed: 0 }
  let missing = 0
  const matched = new Set()
  for (const item of texts(pack)) {
    report.texts++
    let found
    try {
      found = runOffline(item, records, used)
    } catch (e) {
      if (!(e instanceof Missing)) throw e
      missing++
      continue
    }
    for (const r of found) {
      report.moves++
      if (r.judged) report.judged++
      if (r.exempt) report.exempt++
      if (r.status === 'later') report.later++
      if (r.status === 'played') report.played++
      if (r.status === 'impossible') report.impossible++
      const fault = r.status === 'illegal' ? 'is not a legal move there' : r.fault
      items.push({ ...item, ...r, text: item.text, fault })
      if (!fault) continue
      const written = `${r.side === 'b' ? '...' : ''}${r.san}`
      const i = reviewed.findIndex((x) => x.at === item.at && x.text === item.text && x.move === written && x.reason?.trim())
      if (i >= 0) {
        matched.add(i)
        report.reviewed++
        continue
      }
      report[r.status === 'illegal' ? 'illegal' : 'engine']++
      const best = r.best ? ` (best ${sanOf(r.on, r.best)} ${r.bestCp}, this ${r.cp})` : r.judged ? ` (before ${r.baseCp}, after ${r.cp})` : ''
      errors.push(`${item.at}: the ${item.kind} says "${r.sentence}", but ${written} ${fault}${best}`)
    }
  }
  if (missing) errors.push(`${missing} text(s) have no depth-${DEPTH} engine records; run node scripts/trainer/advice.mjs --pack ${pack.id} --engine through the lock`)
  reviewed.forEach((x, i) => {
    if (!missing && !matched.has(i)) errors.push(`the reviewed entry for ${x.move} in "${x.text.slice(0, 60)}..." is no longer needed or has no reason; remove it`)
  })
  return { errors, report, items, used }
}

const sanOf = (key, uci) => {
  try {
    return boardOf(key).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return uci
  }
}

export function formatAdvice({ report: r, errors }) {
  return [
    `   explanations: ${r.texts} texts, ${r.moves} written moves; ${r.judged} recommended moves checked at depth ${DEPTH}; ${r.exempt} not recommended by the text; ${r.later} legal later; ${r.played + r.impossible} already played or ruled out; ${r.reviewed} accepted by the chess reviewer; ${r.illegal} illegal, ${r.engine} unsound`,
    ...errors.map((e) => `   ERROR: ${e}`),
  ].join('\n')
}

export function loadAdvice(id) {
  const f = adviceFiles(id)
  return { file: readJson(f.records, {}), reviewed: readJson(f.reviewed, []) }
}

function save(id, records) {
  mkdirSync(DIR, { recursive: true })
  const f = adviceFiles(id).records
  const rows = Object.keys(records).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(records[k])}`)
  writeFileSync(f + '.tmp', `{"engine":${JSON.stringify(ENGINE_NAME)},"depth":${DEPTH},"records":{\n${rows.join(',\n')}\n}}\n`)
  renameSync(f + '.tmp', f)
}

/** Fills missing records with several engines side by side; saves as it goes, so it can resume. */
export async function fillAdvice(pack, workers = Math.max(1, availableParallelism() - 2)) {
  const { file } = loadAdvice(pack.id)
  const records = file.engine === ENGINE_NAME && file.depth >= DEPTH ? file.records : {}
  const running = new Map()
  const todo = texts(pack).filter((t) => {
    try {
      runOffline(t, records)
      return false
    } catch (e) {
      if (e instanceof Missing) return true
      throw e
    }
  })
  if (!todo.length) return
  const t0 = Date.now()
  let next = 0
  let searches = 0
  let done = 0
  console.error(`[advice] ${pack.id}: ${todo.length} texts need engine records (${workers} engines)`)
  const run = async () => {
    const e = new Uci()
    try {
      await e.init()
      while (next < todo.length) {
        const it = readText(todo[next++])
        let step = it.next()
        while (!step.done) {
          const q = step.value
          const k = recordKey(q)
          if (running.has(k)) await running.get(k)
          if (records[k] === undefined) {
            const job = e.search(`${q.key} 0 1`, DEPTH, q.uci).then((r) => {
              records[k] = q.uci ? r.cp : [r.best, r.cp]
              running.delete(k)
            })
            running.set(k, job)
            await job
            if (++searches % 60 === 0) save(pack.id, records)
          }
          step = it.next(answer(records, q))
        }
        if (++done % 50 === 0) console.error(`[advice] ${pack.id}: ${done}/${todo.length} texts, ${searches} searches, ${((Date.now() - t0) / 60000).toFixed(1)} min`)
      }
    } finally {
      e.quit()
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, run))
  } finally {
    save(pack.id, records)
  }
  // Keep only what the current texts use.
  const used = new Set()
  for (const t of texts(pack)) runOffline(t, records, used)
  save(pack.id, Object.fromEntries(Object.entries(records).filter(([k]) => used.has(k))))
  console.error(`[advice] ${pack.id}: done, ${searches} searches in ${((Date.now() - t0) / 60000).toFixed(1)} min`)
}

async function main(args) {
  const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
  const all = packIds()
  const only = value('--pack')
  if (args.includes('--pack') && !all.includes(only)) {
    console.error(`[advice] --pack needs a pack id; known packs: ${all.join(', ')}`)
    return 2
  }
  let failed = 0
  for (const id of only ? [only] : all) {
    const pack = JSON.parse(readFileSync(packFiles(id).json, 'utf8'))
    if (args.includes('--engine')) await fillAdvice(pack, Number(value('--workers')) || undefined)
    const { file, reviewed } = loadAdvice(id)
    const result = checkAdvice(pack, file, reviewed)
    console.log(`== ${id}`)
    console.log(formatAdvice(result))
    const listed = args.includes('--list') ? result.items : args.includes('--later') ? result.items.filter((i) => i.status === 'later' && i.side === i.color) : []
    for (const i of listed) console.log(`   ${i.kind} ${i.at} | ${i.side === 'b' ? '...' : ''}${i.san} | ${i.status}${i.board ? ` (${i.board})` : ''} ${i.judged ? `judged on ${i.on} ${i.bestCp}/${i.cp}` : ''} | ${i.sentence}`)
    if (result.errors.length) failed++
  }
  return failed ? 1 : 0
}

const isMain = () => {
  try {
    return !!process.argv[1] && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isMain()) process.exitCode = await main(process.argv.slice(2))
