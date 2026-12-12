import { Chess, type Square } from 'chess.js'
import type { ParsedGame, Ply } from './pgn'

function terminalState(board: Chess): Ply['terminal'] {
  if (board.isCheckmate()) return 'checkmate'
  if (board.isStalemate()) return 'stalemate'
  if (board.isDraw()) return 'draw'
}

// chess.js also accepts SAN and null moves. Match legal coordinate moves exactly,
// including the fifth character when the pawn promotes.
function legalMove(board: Chess, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return
  const square = uci.slice(0, 2) as Square
  return board.moves({ square, verbose: true }).find((move) => move.lan === uci)
}

/** A private board with a fixed original prefix and a rewindable continuation. */
export class Variation {
  private readonly board: Chess
  private readonly line: Ply[] = []
  private index = 0
  private readonly continued: boolean

  constructor(
    game: ParsedGame,
    readonly base: number,
  ) {
    if (!Number.isInteger(base) || base < 0 || base > game.plies.length) {
      throw new RangeError('The variation must start at a position in the game.')
    }
    this.continued = base < game.plies.length
    // A FEN alone would lose prior occurrences of the same position.
    this.board = new Chess(game.initialFen)
    for (let i = 0; i < base; i++) this.board.move(game.plies[i]!.uci)
  }

  get cursor(): number {
    return this.index
  }

  get plies(): Ply[] {
    return this.line.slice()
  }

  get fen(): string {
    return this.board.fen()
  }

  get terminal(): Ply['terminal'] {
    // In a recorded position play may have continued without a draw claim.
    // Treat a fresh claim in the exploratory line as the end of that line.
    if (
      !this.index &&
      this.continued &&
      !this.board.isInsufficientMaterial() &&
      (this.board.isThreefoldRepetition() || this.board.isDrawByFiftyMoves())
    )
      return
    return terminalState(this.board)
  }

  play(uci: string): Ply {
    if (this.terminal) throw new Error('The variation has ended. Go back to try another move.')
    const candidate = legalMove(this.board, uci)
    if (!candidate) throw new Error('Illegal move.')
    const next = this.line[this.index]
    if (next?.uci === uci) {
      this.seek(this.index + 1)
      return next
    }

    const legalMoveCount = this.board.moves().length
    const move = this.board.move(candidate)
    const terminal = terminalState(this.board)
    const ply: Ply = Object.freeze({
      ply: this.base + this.index + 1,
      fenBefore: move.before,
      fenAfter: move.after,
      color: move.color,
      san: move.san,
      uci,
      legalMoveCount,
      ...(terminal && { terminal }),
    })
    this.line.splice(this.index, this.line.length - this.index, ply)
    this.index++
    return ply
  }

  seek(cursor: number): void {
    const target = Math.max(0, Math.min(this.line.length, Math.trunc(cursor) || 0))
    while (this.index > target) {
      this.board.undo()
      this.index--
    }
    while (this.index < target) {
      this.board.move(this.line[this.index]!.uci)
      this.index++
    }
  }
}

/** Return the playable SAN prefix even if the PV is truncated or malformed. */
export function sanLine(fen: string, pv: string[]): string[] {
  const line: string[] = []
  let board: Chess
  try {
    board = new Chess(fen)
  } catch {
    return line
  }
  for (const uci of pv) {
    if (line.length && board.isGameOver()) break
    const move = legalMove(board, uci)
    if (!move) break
    line.push(board.move(move).san)
  }
  return line
}
