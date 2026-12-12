import { Chess } from 'chess.js'
import { normalize } from './analysis'
import { PRACTICE_MARGIN } from './config'
import { Engine } from './engine'
import { winPercent } from './eval-math'
import type { ParsedGame } from './pgn'
import type { ReviewedPly } from './types'

export function targets(game: ParsedGame, moves: ReviewedPly[], username: string): ReviewedPly[] {
  const name = username.trim().toLowerCase()
  const side = !name
    ? undefined
    : game.headers.White?.toLowerCase() === name
      ? 'w'
      : game.headers.Black?.toLowerCase() === name
        ? 'b'
        : undefined
  return moves.filter(
    (move) => (!side || move.color === side) && (move.label === 'Mistake' || move.label === 'Blunder'),
  )
}

export async function correct(move: ReviewedPly, uci: string, signal: AbortSignal): Promise<boolean> {
  signal.throwIfAborted()
  if (uci === move.bestMoveUci) return true

  // The engine's evaluation before the move assumes its best continuation.
  const minimum = move.winBefore - PRACTICE_MARGIN
  if (uci === move.uci) return move.winAfter >= minimum
  const board = new Chess(move.fenBefore)
  if (!board.moves({ verbose: true }).some((candidate) => candidate.lan === uci)) return false
  board.move(uci)
  if (board.isCheckmate()) return true
  if (board.isDraw()) return 50 >= minimum

  const fen = board.fen()
  const engine = new Engine(1)
  const stop = () => engine.dispose()
  signal.addEventListener('abort', stop, { once: true })
  try {
    const result = await engine.analyze(fen, move.evalBefore.depth)
    signal.throwIfAborted()
    return winPercent(normalize(result, fen), move.color) >= minimum
  } finally {
    signal.removeEventListener('abort', stop)
    if (!signal.aborted) stop()
  }
}
