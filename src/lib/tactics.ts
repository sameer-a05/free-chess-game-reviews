import { Chess, DEFAULT_POSITION, type Move, type Square } from 'chess.js'
import { PIECE_VALUE } from './config'

const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export interface Idea {
  text: string
  arrows: string[]
  target?: string
}

// Inspect what this piece can attack if the opponent leaves the position unchanged.
// Reset en passant because only the opponent can use that right. A legal move list
// filters out captures that expose our own king, which attackers() alone includes.
function threats(board: Chess, move: Move) {
  const fields = board.fen().split(' ')
  fields[1] = move.color
  fields[3] = '-'
  const next = new Chess(fields.join(' '))
  const legal = next.moves({ square: move.to, verbose: true })
  const targets = new Set(legal.filter((m) => m.captured && m.captured !== 'k').map((m) => m.to))
  return {
    next,
    targets: Array.from(targets, (square) => {
      const piece = board.get(square)!
      return {
        square,
        value: PIECE_VALUE[piece.type],
        name: names[piece.type],
        defended: board.isAttacked(square, piece.color),
      }
    }).sort((a, b) => b.value - a.value || Number(a.defended) - Number(b.defended)),
  }
}

function idea(board: Chess, move: Move): Idea {
  const { to, color, from } = move
  const piece = move.promotion ?? move.piece
  const who = 'The ' + names[piece]
  const king = board.findPiece({ color: board.turn(), type: 'k' })[0]!
  const explain = (text: string, ...squares: Square[]): Idea => ({
    text,
    arrows: squares.map((square) => to + square),
  })

  const checks = board.attackers(king, color)
  const direct = checks.includes(to)
  if (move.san.endsWith('#'))
    return explain('Checkmate. The king has no escape.', ...(direct ? [king] : []))
  if (board.isStalemate()) return explain('Stalemate. The other side has no legal move.')
  if (board.isInsufficientMaterial()) return explain('Neither side has enough material for mate.')
  if (checks.length && !direct)
    return explain('Moving the ' + names[move.piece] + ' uncovers a check against the king.')

  const { next, targets } = threats(board, move)
  const useful = targets.filter((t) => !t.defended || t.value > PIECE_VALUE[piece])
  const [first, second] = useful
  if (direct && first)
    return explain(
      who +
        ' checks the king and attacks the ' +
        first.name +
        ' on ' +
        first.square +
        ' at the same time.',
      king,
      first.square,
    )
  if (direct) return explain(who + ' gives check. The opponent must answer it.', king)

  // Removing just the attacked piece must uncover the moved slider's own ray.
  // Draw up to the pinned piece only, never through it.
  if (['b', 'r', 'q'].includes(piece)) {
    for (const target of targets) {
      const probe = new Chess(board.fen())
      probe.remove(target.square)
      if (probe.attackers(king, color).includes(to))
        return explain(
          who + ' pins the ' + target.name + ' on ' + target.square + ' to the king.',
          target.square,
        )
    }
  }
  if (first) {
    const target = first.name + ' on ' + first.square
    const attack = second
      ? explain(
          who + ' forks the ' + target + ' and the ' + second.name + ' on ' + second.square + '.',
          first.square,
          second.square,
        )
      : explain(who + ' attacks the ' + target + '.', first.square)
    return { ...attack, target }
  }
  if (move.isKingsideCastle() || move.isQueensideCastle())
    return explain('Castling moves the king off the center files and brings the rook into play.')
  if (move.promotion)
    return explain('The pawn promotes to a ' + names[move.promotion] + ' on ' + to + '.')
  if (move.isEnPassant()) return explain('The pawn takes en passant and lands on ' + to + '.')
  if (move.captured) return explain(who + ' takes the ' + names[move.captured] + ' on ' + to + '.')
  if (move.before === DEFAULT_POSITION && to === 'e4')
    return explain('1.e4 controls d5 and opens lines for the bishop and queen.')
  if (move.before === DEFAULT_POSITION && to === 'd4')
    return explain('1.d4 controls e5 and opens a diagonal for the bishop on c1.')

  const rank = color === 'w' ? '1' : '8'
  if ((piece === 'n' || piece === 'b') && from[1] === rank) {
    const kingside = from[0] === 'f' || from[0] === 'g'
    const castle = next
      .moves({ square: ('e' + rank) as Square, verbose: true })
      .find((m) => (kingside ? m.isKingsideCastle() : m.isQueensideCastle()))
    const rook = next.get(((kingside ? 'h' : 'a') + rank) as Square)
    if (castle && rook?.type === 'r' && rook.color === color)
      return {
        text:
          'Developing the ' +
          names[piece] +
          ' clears the way for ' +
          (kingside ? 'kingside' : 'queenside') +
          ' castling.',
        arrows: [castle.lan],
      }
    if (to[1] !== rank) return explain(who + ' develops from the back rank to ' + to + '.')
  }
  const center = (['d4', 'e4', 'd5', 'e5'] as Square[]).filter((sq) =>
    board.attackers(sq, color).includes(to),
  )
  if (center.length) return explain(who + ' now covers ' + center.join(' and ') + ' in the center.')
  return explain(who + ' moves from ' + from + ' to ' + to + '.')
}

/** Reject malformed or stale suggestions instead of drawing an impossible move. */
export function describeMove(fen: string, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return
  const board = new Chess(fen)
  let move: Move
  try {
    move = board.move(uci)
  } catch {
    return
  }
  if (move.lan !== uci) return
  return { move, ...idea(board, move) }
}
