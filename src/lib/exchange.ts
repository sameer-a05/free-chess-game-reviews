import { Chess, type Move, type Square } from 'chess.js'
import { PIECE_VALUE } from './config'
import type { Ply } from './pgn'

function gain(move: Move): number {
  const capture = move.captured ? PIECE_VALUE[move.captured] : 0
  const promotion = move.promotion ? PIECE_VALUE[move.promotion] - PIECE_VALUE.p : 0
  return capture + promotion
}

/** Can this side gain at least 'needed' material by capturing the last mover?
 * Either side may stop exchanging. Each capture removes a piece, and generating
 * legal replies on the new board accounts for pins and newly exposed attackers.
 */
function canGain(board: Chess, target: Square, needed: number): boolean {
  for (const move of board.moves({ verbose: true })) {
    if (!move.captured) continue
    // En passant captures a pawn on a different square from the landing square.
    const captured = move.isEnPassant() ? move.to[0]! + move.from[1]! : move.to
    if (captured !== target) continue
    const surplus = gain(move) - needed
    if (surplus < 0) continue
    board.move(move)
    const refuted = canGain(board, move.to, surplus + 1)
    board.undo()
    if (!refuted) return true
  }
  return false
}

export function sacrifices(move: Ply): boolean {
  const board = new Chess(move.fenBefore)
  const played = board.move(move.uci)
  // Material is in whole pawn units. An equal exchange is not a sacrifice.
  return canGain(board, played.to, gain(played) + 1)
}
