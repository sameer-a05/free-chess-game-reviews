// Suggests a first owner move against a reply the repertoire does not cover yet.
import { Chess } from 'chess.js'
import * as lib from '../lib'
import type { Pack } from '../types'
import { fenAfter, type Frequency } from './report'

/** Largest engine loss, in pawns, for a suggested move (the plan's validator margin). */
export const MAX_LOSS = 0.5

export type Check = (fen: string, uci: string, signal: AbortSignal) => Promise<{ loss: number; best: string }>

export interface Suggestion {
  uci: string
  san: string
  loss: number
  /** Where the move came from, for the one-line explanation. */
  source: 'games' | 'engine'
}

/**
 * Prefers the move the owner played most often in these games; it is kept only if
 * local Stockfish rates it within MAX_LOSS of the best move. Otherwise the engine's
 * best move is suggested.
 */
export async function suggest(gap: Frequency, check: Check, signal: AbortSignal): Promise<Suggestion> {
  const path = [...gap.path, gap.played.uci]
  const fen = fenAfter(path)
  const board = new Chess(fen)
  const legal = new Set(board.moves({ verbose: true }).map((m) => m.lan))
  const ranked = Object.entries(gap.replies)
    .filter(([uci]) => legal.has(uci))
    .sort((a, b) => b[1] - a[1])
  const candidate = ranked[0]?.[0] ?? [...legal][0]!
  const result = await check(fen, candidate, signal)
  if (ranked.length && result.loss <= MAX_LOSS) {
    return { uci: candidate, san: board.move(candidate).san, loss: result.loss, source: 'games' }
  }
  const best = board.move(result.best)
  return { uci: best.lan, san: best.san, loss: 0, source: 'engine' }
}

type Edit = (pack: Pack, path: string[], uci: string, idea?: string) => Promise<Pack>

/** The logic agent's overlay editor (contract: edit(pack, path, uci, idea?)), once it exists. */
function editor(): Edit | undefined {
  const api: Record<string, unknown> = lib
  return typeof api.edit === 'function' ? (api.edit as Edit) : undefined
}

/**
 * Adds moves to the owner's overlay, one after another from `path`, and returns the
 * effective pack and the route that now exists in it. Without the editor the
 * original pack and route are returned so the caller can open the editor there.
 */
export async function extend(pack: Pack, path: string[], moves: string[]): Promise<{ pack: Pack; path: string[]; added: boolean }> {
  const edit = editor()
  if (!edit) return { pack, path, added: false }
  let current = pack
  const route = [...path]
  for (const uci of moves) {
    current = await edit(current, route, uci)
    route.push(uci)
  }
  return { pack: current, path: route, added: true }
}
