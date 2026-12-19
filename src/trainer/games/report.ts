// Pure repertoire matching for finished games (games integration agent).
// Nothing here reads storage, the network or a live game.
import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { ParsedGame } from '../../lib/pgn'
import type { Color, Edge, Line, Pack } from '../types'

const start = DEFAULT_POSITION.split(' ').slice(0, 4).join(' ')
/** Six *full* moves, including Black's sixth reply. */
export const THRESHOLD = 12
/** Plies kept per cached game: deeper than any bundled main line. */
export const KEEP_PLIES = 40

export interface Game {
  id: string
  color: Color
  moves: string[]
  /** End time in milliseconds, when known. */
  end?: number
}

/** A compact, username-free snapshot of a completed standard game. */
export function gameFor(game: ParsedGame, username: string, id: string, end?: number): Game | undefined {
  const name = username.trim().toLowerCase()
  if (!name || !game.plies.length || game.initialFen !== DEFAULT_POSITION) return
  const white = game.headers.White?.trim().toLowerCase() === name
  const black = game.headers.Black?.trim().toLowerCase() === name
  if (white === black) return
  return {
    id,
    color: white ? 'w' : 'b',
    moves: game.plies.slice(0, KEEP_PLIES).map((ply) => ply.uci),
    ...(end !== undefined && { end }),
  }
}

interface Prefix extends Line {
  key: string
  choices: Edge[]
}

const usable = (edge: Edge) => !edge.inactive && !edge.disabled

/** Follow the game along enabled edges of each pack of the owner's color and keep
 * the longest route. A later transposition cannot erase an earlier deviation.
 * Several White packs share 1.e4, so ties prefer a pack that still has moves. */
function closest(game: Game, packs: Pack[]): Prefix | undefined {
  let best: Prefix | undefined
  for (const pack of packs) {
    if (pack.color !== game.color) continue
    let key = start
    const path: string[] = []
    for (const uci of game.moves) {
      const edge = pack.nodes[key]?.moves.find((m) => m.uci === uci && usable(m))
      if (!edge) break
      path.push(uci)
      key = edge.next
    }
    const choices = pack.nodes[key]?.moves.filter(usable) ?? []
    if (
      !best ||
      path.length > best.path.length ||
      (path.length === best.path.length && !best.choices.length && choices.length)
    ) {
      best = { pack, path, choices, key }
    }
  }
  return best
}

/**
 * - `opening`: the owner's own first move as White is outside every pack.
 * - `gap`: the opponent's first move (or first reply to 1.e4) is not covered.
 * - `opponent` / `owner`: who left the book later on.
 */
export type Kind = 'opening' | 'gap' | 'opponent' | 'owner'

export interface Departure extends Line {
  key: string
  played: { uci: string; san: string }
  expected?: Edge
  kind: Kind
}

function departure(game: Game, prefix: Prefix): Departure | undefined {
  const { key, pack, path, choices } = prefix
  const uci = game.moves[path.length]
  // Continuing past the end of the prepared line is not leaving the book.
  if (!uci || !choices.length) return
  const owner = key.split(' ')[1] === game.color
  const kind: Kind = owner ? (path.length ? 'owner' : 'opening') : path.length < 2 ? 'gap' : 'opponent'
  const san = new Chess(key + ' 0 1').move(uci).san
  return {
    key,
    pack,
    path,
    kind,
    played: { uci, san },
    ...(kind === 'owner' && { expected: choices[0] }),
  }
}

/** Move number for a ply index: `4.fxe5` or `2...g6`. */
export function numbered(index: number, san: string) {
  return Math.floor(index / 2 + 1) + (index % 2 === 0 ? '.' : '...') + san
}

const moveNumber = (index: number) => Math.floor(index / 2) + 1

export interface Match {
  title: string
  message: string
  pack: Pack
  path: string[]
}

/** One line for the review summary. The path leads up to the first deviation, or to
 * the last owner decision of a line that was followed to its end. */
export function matchGame(game: ParsedGame, username: string, packs: Pack[]): Match | undefined {
  const record = gameFor(game, username, '')
  if (!record) return
  const match = closest(record, packs)
  // A matching 1.e4 alone says nothing about which White pack was played.
  if (!match || match.path.length < (record.color === 'w' ? 2 : 1)) return
  const { pack, path } = match
  const exit = departure(record, match)
  if (exit) {
    const played = numbered(path.length, exit.played.san)
    const message = exit.expected
      ? `You left your repertoire on move ${moveNumber(path.length)} (played ${played}, your line is ${numbered(path.length, exit.expected.san)}).`
      : `Your opponent left your repertoire on move ${moveNumber(path.length)} (played ${played}).`
    return { title: pack.name, message, pack, path: [...path] }
  }
  const last = moveNumber(path.length - 1)
  const message = match.choices.length
    ? `The game stayed in your repertoire until it ended on move ${last}.`
    : `You followed your repertoire to the end of the line on move ${last}.`
  // Open the last decision of the owner rather than a leaf with nothing to practice.
  const offset = record.color === 'w' ? 0 : 1
  const ownerToMove = path.length % 2 === offset
  let index = path.length
  if (!(ownerToMove && match.choices.length)) {
    index = path.length - 1
    if (index % 2 !== offset) index--
  }
  if (index < offset) return
  return { title: pack.name, message, pack, path: path.slice(0, index) }
}

export interface Frequency extends Departure {
  count: number
  /** Game ids, in input order. */
  games: string[]
  /** What the owner played next after this move, for gap suggestions. */
  replies: Record<string, number>
}

export interface Coverage {
  total: number
  /** Stayed in the repertoire for six full moves, or until the line or game ended. */
  covered: number
  /** Someone left the repertoire before the sixth full move. */
  early: number
  /** The first moves were not in any repertoire of that color. */
  outside: number
}

export interface Report {
  coverage: Record<Color, Coverage>
  due: { key: string; uci: string; id: string }[]
  gaps: Frequency[]
  opponents: Frequency[]
  owner: Frequency[]
}

const empty = (): Coverage => ({ total: 0, covered: 0, early: 0, outside: 0 })

export function reportFor(games: Game[], packs: Pack[]): Report {
  const coverage: Record<Color, Coverage> = { w: empty(), b: empty() }
  const departures = new Map<string, Frequency>()
  const due: Report['due'] = []
  const seen = new Set<string>()
  for (const game of games) {
    if (seen.has(game.id)) continue
    seen.add(game.id)
    const stats = coverage[game.color]
    stats.total++
    const match = closest(game, packs)
    const exit = match && departure(game, match)
    if (!match || exit?.kind === 'gap' || exit?.kind === 'opening') stats.outside++
    else if (exit && match.path.length < THRESHOLD) stats.early++
    else stats.covered++
    if (!exit || exit.kind === 'opening') continue
    // Group identical deviations reached in different move orders.
    const id = [exit.key, exit.played.uci, exit.expected?.uci].join('|')
    const found = departures.get(id) ?? { ...exit, count: 0, games: [], replies: {} }
    departures.set(id, found)
    found.count++
    found.games.push(game.id)
    const reply = game.moves[exit.path.length + 1]
    if (reply) found.replies[reply] = (found.replies[reply] ?? 0) + 1
    if (exit.expected) due.push({ key: exit.key, uci: exit.expected.uci, id: game.id })
  }
  const ranked = [...departures.values()].sort((a, b) => b.count - a.count)
  return {
    coverage,
    due,
    gaps: ranked.filter((d) => d.kind === 'gap'),
    opponents: ranked.filter((d) => d.kind === 'opponent'),
    owner: ranked.filter((d) => d.kind === 'owner'),
  }
}

/** The moves of a route in numbered SAN, e.g. `1.e4 e5 2.Nc3`. */
export function line(path: string[]): string {
  const board = new Chess()
  return path
    .map((uci, index) => {
      const san = board.move(uci).san
      return index % 2 === 0 ? numbered(index, san) : san
    })
    .join(' ')
}

/** The position (full FEN) after a route from the start. */
export function fenAfter(path: string[]): string {
  const board = new Chess()
  for (const uci of path) board.move(uci)
  return board.fen()
}
