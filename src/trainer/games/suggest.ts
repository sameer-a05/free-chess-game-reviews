// Suggests a first owner move against a reply the repertoire does not cover yet.
import { Chess } from 'chess.js'
import { editPack, updatePack } from '../lib'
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
  if (!legal.size) {
    throw new Error(board.isCheckmate() ? 'This reply is checkmate, so there is no move to add.' : 'There is no legal move after this reply to add.')
  }
  const candidate = ranked[0]?.[0] ?? [...legal][0]!
  const result = await check(fen, candidate, signal)
  if (ranked.length && result.loss <= MAX_LOSS) {
    return { uci: candidate, san: board.move(candidate).san, loss: result.loss, source: 'games' }
  }
  const best = board.move(result.best)
  return { uci: best.lan, san: best.san, loss: 0, source: 'engine' }
}

/**
 * Adds moves to the owner's overlay one after another from `path`, in a single locked
 * write through the logic agent's editor, and returns the effective pack and the
 * route that now exists in it.
 */
export async function extend(pack: Pack, path: string[], moves: string[]): Promise<{ pack: Pack; path: string[] }> {
  const route = [...path, ...moves]
  const updated = await updatePack(pack, (effective) =>
    moves.reduce((current, uci, i) => editPack(current, route.slice(0, path.length + i), uci), effective),
  )
  return { pack: updated, path: route }
}
