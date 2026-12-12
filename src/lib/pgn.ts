import { Chess } from 'chess.js'

export interface Ply {
  ply: number
  fenBefore: string
  fenAfter: string
  san: string
  uci: string
  color: 'w' | 'b'
  legalMoveCount: number
  clock?: string
  terminal?: 'checkmate' | 'draw' | 'stalemate'
}

export interface ParsedGame {
  initialFen: string
  headers: Record<string, string>
  plies: Ply[]
}

function terminalState(board: Chess): Ply['terminal'] {
  if (board.isCheckmate()) return 'checkmate'
  if (board.isStalemate()) return 'stalemate'
  if (board.isDraw()) return 'draw'
}

/** The result may come from tags, a movetext marker or a conclusive board. */
export function parsePgn(pgn: string): ParsedGame {
  const board = new Chess()
  try {
    board.loadPgn(pgn.trim())
  } catch {
    throw new Error('Invalid PGN. Check the starting position and moves, then paste one complete game.')
  }
  const headers = board.getHeaders()
  const variant = Object.entries(headers).find(([name]) => name.toLowerCase() === 'variant')?.[1]
  if (variant && !/^(?:standard|chess|standard chess|normal)$/i.test(variant.trim())) {
    throw new Error('Only standard chess is supported.')
  }
  if (headers.SetUp === '1' && !headers.FEN) {
    throw new Error('Missing starting position. Include the FEN tag.')
  }

  // Preserve repetition history when checking the end position. Earlier threefold
  // repetitions and 50-move draws are claimable, so play may have continued.
  const terminal = terminalState(board)
  const claimable = terminal === 'draw' && !board.isInsufficientMaterial()
  const finalResult =
    terminal === 'checkmate' ? (board.turn() === 'w' ? '0-1' : '1-0') : terminal ? '1/2-1/2' : undefined
  // chess.js silently overwrites a conflicting Result tag with the movetext result.
  const tag = /^\s*\[Result\s+"([^"]+)"\s*\]/m.exec(pgn)?.[1]
  const result = headers.Result
  if ([tag, result].some((value) => value && value !== '*' && value !== (finalResult ?? result))) {
    throw new Error('The PGN result conflicts with the moves or final position.')
  }
  if (
    (!finalResult || claimable) &&
    (tag === '*' || !result || !['1-0', '0-1', '1/2-1/2'].includes(result))
  ) {
    throw new Error('Only finished games can be reviewed. Include the final result in the PGN.')
  }
  if (finalResult) headers.Result = finalResult

  const plies: Ply[] = []
  // Walk back along the main line. The board is then in exactly the right
  // position to count each mover’s legal alternatives, even after promotion.
  while (true) {
    const clock = /\[%clk\s+([^\]]+)\]/i.exec(board.getComment() ?? '')?.[1]
    const move = board.undo()
    if (!move) break
    if (move.san === '--') throw new Error('Null moves are not legal in standard chess.')
    plies.push({
      ply: 0,
      fenBefore: move.before,
      fenAfter: move.after,
      color: move.color,
      san: move.san,
      uci: move.lan,
      legalMoveCount: board.moves().length,
      ...(clock && { clock }),
      ...(!plies.length && terminal && { terminal }),
    })
  }
  if (!plies.length) throw new Error('The PGN contains no moves.')
  plies.reverse().forEach((move, index) => {
    move.ply = index + 1
  })
  return { headers, plies, initialFen: board.fen() }
}
