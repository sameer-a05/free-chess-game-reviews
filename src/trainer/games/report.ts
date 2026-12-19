import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { ParsedGame } from '../../lib/pgn'
import type { Color, Edge, Line, Pack } from '../types'

const start = DEFAULT_POSITION.split(' ').slice(0, 4).join(' ')
const threshold = 12 // Six *full* moves, including Black's sixth reply.

export interface Game {
  id: string
  color: Color
  moves: string[]
}

/** A compact, username-free snapshot of a completed standard game. */
export function gameFor(game: ParsedGame, username: string, id: string): Game | undefined {
  const name = username.trim().toLowerCase()
  if (!name || !game.plies.length || game.initialFen !== DEFAULT_POSITION) return
  const white = game.headers.White?.toLowerCase() === name
  const black = game.headers.Black?.toLowerCase() === name
  if (white === black) return
  return { id, color: white ? 'w' : 'b', moves: game.plies.map((ply) => ply.uci) }
}

interface Prefix extends Line {
  key: string
  choices: Edge[]
}

/** Keep only uninterrupted legal, enabled paths. A later transposition cannot
 * erase an earlier deviation. Several White packs share the first move. */
function closest(game: Game, packs: Pack[]): Prefix | undefined {
  let best: Prefix | undefined
  for (const pack of packs) {
    if (pack.color !== game.color) continue
    let key = start
    const path: string[] = []
    for (const uci of game.moves) {
      const edge = pack.nodes[key]?.moves.find(m => m.uci === uci && !m.inactive && !m.disabled)
      if (!edge) break
      path.push(uci)
      key = edge.next
    }
    const choices = pack.nodes[key]?.moves.filter(m => !m.inactive && !m.disabled) ?? []
    if (!best || path.length > best.path.length ||
        (path.length === best.path.length && !best.choices.length && choices.length)) {
      best = { pack, path, choices, key }
    }
  }
  return best
}

export interface Departure extends Line {
  key: string
  played: { uci: string; san: string }
  expected?: Edge
  kind: 'gap' | 'opponent' | 'owner'
}

function departure(game: Game, prefix: Prefix): Departure | undefined {
  const { key, pack, path, choices } = prefix
  const uci = game.moves[path.length]
  // The user did not make a mistake by continuing past the end of prep.
  if (!uci || !choices.length) return
  const owner = key.split(' ')[1] === game.color
  const kind = owner ? 'owner' : path.length < 2 ? 'gap' : 'opponent'
  const san = new Chess(key + ' 0 1').move(uci).san
  return { key, pack, path, kind, played: { uci, san }, expected: owner ? choices[0] : undefined }
}

export function numbered(index: number, san: string) {
  return Math.floor(index / 2 + 1) + (index % 2 === 0 ? '.' : '...') + san
}

export function matchGame(game: ParsedGame, username: string, packs: Pack[]) {
  const record = gameFor(game, username, '')
  if (!record) return
  const match = closest(record, packs)
  // A matching e4 alone says nothing about which White pack was played.
  if (!match || match.path.length < (record.color === 'w' ? 2 : 1)) return
  const { pack, path } = match
  const exit = departure(record, match)
  let message: string
  if (exit) {
    const played = numbered(path.length, exit.played.san)
    message = exit.expected
      ? 'You played ' + played + '. Your line calls for ' + numbered(path.length, exit.expected.san) + '.'
      : 'Your opponent left the line with ' + played + '.'
  } else {
    message = 'You followed the line through ' + numbered(path.length - 1, game.plies[path.length - 1]!.san) + '.'
  }
  // Avoid sending someone to a leaf with nothing left to practice.
  const offset = record.color === 'w' ? 0 : 1
  let index = path.length
  if (!match.choices.length && index % 2 === offset) index--
  if (index % 2 !== offset) index--
  if (index < offset) return
  return { title: pack.name, message, pack, path: path.slice(0, index) }
}

export interface Frequency extends Departure { count: number }
export interface Coverage { total: number; covered: number }

export function reportFor(games: Game[], packs: Pack[]) {
  const coverage: Record<Color, Coverage> = { w: { total: 0, covered: 0 }, b: { total: 0, covered: 0 } }
  const departures = new Map<string, Frequency>()
  const due: { key: string; uci: string; id: string }[] = []
  const seen = new Set<string>()
  for (const game of games) {
    if (seen.has(game.id)) continue
    seen.add(game.id)
    const stats = coverage[game.color]
    stats.total++
    const match = closest(game, packs)
    if (!match) continue
    if (match.path.length >= threshold) stats.covered++
    const exit = departure(game, match)
    if (!exit) continue
    // Group identical deviations reached in different move orders.
    const id = [exit.key, exit.played.uci, exit.expected?.uci].join('|')
    const found = departures.get(id)
    if (found) found.count++
    else departures.set(id, { ...exit, count: 1 })
    if (exit.expected) due.push({ key: exit.key, uci: exit.expected.uci, id: game.id })
  }
  const ranked = [...departures.values()].sort((a, b) => b.count - a.count)
  return {
    coverage, due,
    gaps: ranked.filter(d => d.kind === 'gap'),
    opponents: ranked.filter(d => d.kind === 'opponent'),
    owner: ranked.filter(d => d.kind === 'owner'),
  }
}

export type Report = ReturnType<typeof reportFor>
