/**
 * Repertoire PGN with variations (RAV).
 *
 * Export writes one game from the standard start. At each position the main continuation comes
 * first: the active move at owner positions, the stored order at opponent positions. Every other
 * move is a variation. Comments after a move hold its idea; a comment starting with "Plan:"
 * holds the plan of the position the move reaches. `[%fcr inactive]` and `[%fcr disabled]`
 * mark stored alternatives and switched-off lines. A position reached again by transposition is
 * written out only the first time.
 *
 * Import reads one or more games (no custom start positions; a FEN tag equal to the standard
 * start is accepted), checks every move with chess.js,
 * and merges them into the pack: new moves are added, an owner move played as a main
 * continuation (not as a variation, not marked inactive) becomes the active move there, and
 * comments replace ideas and plans. Two different active owner moves for one position, an
 * illegal move or a loop back to an earlier position rejects the whole import. Nothing is
 * stored unless the result is valid, and it is stored as an overlay, never as bundled data.
 */
import { Chess } from 'chess.js'
import type { Edge, Pack } from '../types'
import { ROOT, isOwner, key, validatePack } from './graph'
import { updatePack } from './overlay'

const MAX_PGN = 2_000_000
const WIDTH = 79

function clean(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

/** Comment text cannot contain a closing brace in PGN. */
function commentText(text: string) {
  return clean(text).replace(/}/g, ')')
}

function header(name: string, value: string) {
  return `[${name} "${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`
}

function moveNumber(ply: number) {
  return `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'}`
}

function wrap(tokens: string[]) {
  const out: string[] = []
  let line = ''
  for (const word of tokens.join(' ').split(' ')) {
    if (line && line.length + 1 + word.length > WIDTH) {
      out.push(line)
      line = word
    } else line = line ? `${line} ${word}` : word
  }
  if (line) out.push(line)
  return out.join('\n')
}

function exportOrder(pack: Pack, pos: string): Edge[] {
  const moves = pack.nodes[pos]?.moves ?? []
  if (!isOwner(pack, pos)) return moves
  const chosen = moves.find((edge) => !edge.inactive)
  return chosen ? [chosen, ...moves.filter((edge) => edge !== chosen)] : moves
}

export function exportPgn(pack: Pack): string {
  const tokens: string[] = []
  const expanded = new Set<string>()
  const planned = new Set<string>()
  const root = pack.nodes[ROOT]?.plan
  if (root) {
    tokens.push(`{Plan: ${commentText(root)}}`)
    planned.add(ROOT)
  }
  /** Writes a move and its comments; true when a comment followed it. */
  const writeMove = (edge: Edge, ply: number, number: boolean) => {
    tokens.push(ply % 2 === 0 || number ? `${moveNumber(ply)} ${edge.san}` : edge.san)
    const parts: string[] = []
    if (edge.inactive) parts.push('[%fcr inactive]')
    if (edge.disabled) parts.push('[%fcr disabled]')
    if (edge.idea) parts.push(commentText(edge.idea))
    if (parts.length) tokens.push(`{${parts.join(' ')}}`)
    const plan = pack.nodes[edge.next]?.plan
    const withPlan = !!plan && !planned.has(edge.next)
    if (withPlan) {
      planned.add(edge.next)
      tokens.push(`{Plan: ${commentText(plan)}}`)
    }
    return parts.length > 0 || withPlan
  }
  const writeFrom = (pos: string, ply: number, number: boolean) => {
    if (expanded.has(pos)) return
    const [first, ...rest] = exportOrder(pack, pos)
    if (!first) return
    expanded.add(pos)
    const commented = writeMove(first, ply, number)
    for (const alternative of rest) {
      tokens.push('(')
      const note = writeMove(alternative, ply, true)
      writeFrom(alternative.next, ply + 1, note)
      tokens.push(')')
    }
    writeFrom(first.next, ply + 1, commented || rest.length > 0)
  }
  writeFrom(ROOT, 0, true)
  tokens.push('*')
  const headers = [
    header('Event', pack.name),
    header('Site', 'Free Chess Review'),
    header('Date', '????.??.??'),
    header('Round', '-'),
    header('White', pack.color === 'w' ? 'Repertoire' : 'Opponent'),
    header('Black', pack.color === 'b' ? 'Repertoire' : 'Opponent'),
    header('Result', '*'),
    header('FCRPack', pack.id),
  ]
  return `${headers.join('\n')}\n\n${wrap(tokens)}\n`
}

export interface PgnMove {
  uci: string
  san: string
  next: string
  /** Half-move count of the first occurrence, for messages. */
  ply: number
  /** Played at least once as a main continuation rather than as the first move of a variation. */
  main: boolean
  inactive: boolean
  disabled: boolean
  idea?: string
}

export interface ParsedPgn {
  /** Value of the FCRPack tag, when present. */
  pack?: string
  nodes: Map<string, Map<string, PgnMove>>
  plans: Map<string, string>
}

const TOKEN =
  /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{([^}]*)(\})?|;[^\r\n]*|\(|\)|[^\s(){}[\];]+|\S/g

function describe(ply: number, san: string) {
  return `${moveNumber(ply)}${san}`
}

/** Parses PGN text into positions and moves. Throws an Error with a readable message. */
export function parsePgn(text: string): ParsedPgn {
  if (text.length > MAX_PGN) throw new Error('That PGN is too large.')
  const result: ParsedPgn = { nodes: new Map(), plans: new Map() }
  interface Frame {
    pos: string
    prev?: string
    last?: PgnMove
    ply: number
    variation: boolean
  }
  let stack: Frame[] = []
  let inGame = false
  let custom = false
  const start = () => {
    stack = [{ pos: ROOT, ply: 0, variation: false }]
    inGame = true
  }
  const finish = () => {
    if (stack.length > 1) throw new Error('A variation is missing its closing bracket.')
    inGame = false
    custom = false
  }
  for (const match of text.replace(/^%[^\r\n]*/gm, '').matchAll(TOKEN)) {
    const [token, tag, value, comment, closed] = match
    if (tag !== undefined) {
      if (inGame && stack[0]!.last) finish()
      const v = value!.replace(/\\(.)/g, '$1')
      // [SetUp "1"] is harmless with a FEN of the standard start; any other FEN is refused.
      if (tag === 'FEN') custom = key(v) !== ROOT
      if (tag === 'FCRPack') result.pack = v
      continue
    }
    if (custom) throw new Error('Repertoire PGN must start from the standard position.')
    if (!inGame) start()
    const frame = stack.at(-1)!
    if (comment !== undefined) {
      if (closed === undefined) throw new Error('A comment is missing its closing brace.')
      const inactive = /\[%fcr[^\]]*\binactive\b[^\]]*\]/.test(comment)
      const disabled = /\[%fcr[^\]]*\bdisabled\b[^\]]*\]/.test(comment)
      const note = clean(comment.replace(/\[%[^\]]*\]/g, ' '))
      const plan = /^plan:\s*/i.exec(note)
      if (!frame.last) {
        // A comment before the first move of a game is about the start position.
        if (plan && stack.length === 1) result.plans.set(ROOT, note.slice(plan[0].length))
        continue
      }
      if (inactive) frame.last.inactive = true
      if (disabled) frame.last.disabled = true
      if (plan) result.plans.set(frame.last.next, note.slice(plan[0].length))
      else if (note) frame.last.idea = frame.last.idea ? `${frame.last.idea} ${note}` : note
      continue
    }
    if (token.startsWith(';') || /^\$\d+$/.test(token)) continue
    if (token === '(') {
      if (frame.prev === undefined) throw new Error('A variation starts before any move.')
      stack.push({ pos: frame.prev, ply: frame.ply - 1, variation: true })
      continue
    }
    if (token === ')') {
      if (stack.length === 1) throw new Error('A closing bracket has no variation.')
      stack.pop()
      continue
    }
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) {
      finish()
      continue
    }
    const san = token
      .replace(/^\d+\.+/, '')
      .replace(/[!?]+$/, '')
      .replace(/^0-0-0/, 'O-O-O')
      .replace(/^0-0/, 'O-O')
    // Move numbers, ellipses and evaluation symbols such as +- or = carry no move.
    if (!/^[a-hKQRBNOP]/.test(san)) continue
    let uci: string, normalized: string, next: string
    try {
      const chess = new Chess(`${frame.pos} 0 ${Math.floor(frame.ply / 2) + 1}`)
      const move = chess.move(san)
      uci = move.lan
      normalized = move.san
      next = key(chess.fen())
    } catch {
      throw new Error(`${describe(frame.ply, san)} is not a legal move.`)
    }
    const moves = result.nodes.get(frame.pos) ?? new Map<string, PgnMove>()
    result.nodes.set(frame.pos, moves)
    const move = moves.get(uci) ?? {
      uci,
      san: normalized,
      next,
      ply: frame.ply,
      main: false,
      inactive: false,
      disabled: false,
    }
    moves.set(uci, move)
    if (!frame.variation) move.main = true
    frame.variation = false
    frame.prev = frame.pos
    frame.pos = next
    frame.last = move
    frame.ply++
  }
  if (inGame) finish()
  if (custom) throw new Error('Repertoire PGN must start from the standard position.')
  return result
}

/** Pure merge of PGN text into a pack; see the file comment. Throws on invalid input. */
export function mergePgn(pack: Pack, pgn: string): Pack {
  const parsed = parsePgn(pgn)
  if (parsed.pack && parsed.pack !== pack.id) {
    throw new Error(`This PGN belongs to another repertoire (${parsed.pack}).`)
  }
  if (!parsed.nodes.size) throw new Error('No moves found in that PGN.')
  const result: Pack = structuredClone(pack)
  for (const [pos, moves] of parsed.nodes) {
    const owner = isOwner(pack, pos)
    const node = (result.nodes[pos] ??= { moves: [] })
    const list = [...moves.values()]
    let chosen: PgnMove | undefined
    if (owner) {
      const main = list.filter((m) => m.main && !m.inactive)
      if (main.length > 1) {
        const [a, b] = main.map((m) => describe(m.ply, m.san))
        throw new Error(`Two different repertoire moves for one position: ${a} and ${b}.`)
      }
      if (!main.length) {
        const open = list.find((m) => !m.inactive)
        if (!open) {
          throw new Error(`Every move at ${describe(list[0]!.ply, list[0]!.san)} is marked inactive.`)
        }
        throw new Error(
          `No repertoire move is given at ${describe(open.ply, open.san)}: it appears only as a variation.`,
        )
      }
      chosen = main[0]
    }
    for (const move of list) {
      let edge = node.moves.find((e) => e.uci === move.uci)
      if (!edge) {
        edge = { uci: move.uci, san: move.san, next: move.next, tag: owner ? 'main' : 'sideline', weight: 0 }
        node.moves.push(edge)
        result.nodes[move.next] ??= { moves: [] }
      }
      if (move.disabled) edge.disabled = true
      else delete edge.disabled
      if (move.idea && move.idea !== clean(edge.idea ?? '')) edge.idea = move.idea
    }
    if (chosen) {
      for (const edge of node.moves) {
        if (edge.uci === chosen.uci) delete edge.inactive
        else edge.inactive = true
      }
    }
  }
  for (const [pos, plan] of parsed.plans) {
    const node = (result.nodes[pos] ??= { moves: [] })
    if (plan && plan !== clean(node.plan ?? '')) node.plan = plan
  }
  const errors = validatePack(result)
  if (errors.some((e) => e.startsWith('Cycle'))) {
    throw new Error('That PGN loops back to an earlier position.')
  }
  if (errors.length) throw new Error(`That PGN breaks the repertoire: ${errors[0]}.`)
  return result
}

/** Validates and merges PGN into the pack, then stores the result as the pack's overlay. */
export function importPgn(pack: Pack, pgn: string): Promise<Pack> {
  return updatePack(pack, (effective) => mergePgn(effective, pgn))
}
