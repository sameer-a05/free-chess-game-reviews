import { Chess } from 'chess.js'
import { GREAT_MARGIN } from '../lib/config'
import type { Position } from '../lib/analysis'
import type { Ply } from '../lib/pgn'
import type { ReviewedPly } from '../lib/types'
import { formatEval } from '../lib/eval-math'
import { opening } from '../lib/opening'
import { numberOf } from './move-list'
import { badge } from './summary'
import { element } from './shared'
import { icon } from './icons'

const names = { p: 'pawn', n: 'knight', r: 'rook', b: 'bishop', q: 'queen', k: 'king' }
function description(move: ReviewedPly, position = move.evalAfter) {
  if (move.terminal === 'checkmate') return formatEval(move.evalAfter) + '. The king has no escape.'
  if (move.terminal === 'draw') return 'Draw. This position ends the line.'
  if (move.terminal === 'stalemate') return 'Stalemate. There are no legal moves, so the game is drawn.'
  const afterReply = new Chess(move.fenAfter)
  const reply = afterReply.move(position.bestMoveUci)
  const responder = move.color === 'w' ? 'Black' : 'White'
  const played = new Chess(move.fenBefore).move(move.uci)
  if (reply.san.endsWith('#'))
    return responder + ' can deliver checkmate immediately with ' + reply.san + '.'
  if (move.note) return 'Missed win. ' + move.bestSan + ' kept the advantage.'
  if (move.label === 'Forced') return 'The only legal move in this position.'
  if (move.label === 'Brilliant')
    return 'A strong sacrifice. Taking the ' + names[played.piece] + ' does not refute the idea.'
  if (move.label === 'Great')
    return (
      'The only strong choice. The next option was at least ' +
      GREAT_MARGIN +
      ' win percentage points worse.'
    )
  if (move.uci !== move.bestMoveUci) {
    if (reply.isEnPassant())
      return responder + ' can capture the pawn en passant with ' + reply.san + '.'
    const target = afterReply
      .board()
      .flat()
      .find(
        (piece) =>
          piece &&
          piece.color === move.color &&
          (piece.type === 'q' || piece.type === 'r') &&
          afterReply.attackers(piece.square, reply.color).includes(reply.to),
      )
    if (target) {
      const check = move.bestSan.endsWith('+') ? ' ' + move.bestSan + ' would give check.' : ''
      return (
        'After ' +
        reply.san +
        ', the ' +
        names[reply.promotion ?? reply.piece] +
        ' attacks the ' +
        names[target.type] +
        ' on ' +
        target.square +
        '.' +
        check
      )
    }
    if (reply.captured)
      return (
        responder +
        ' can take the ' +
        names[reply.captured] +
        ' on ' +
        reply.to +
        ' with ' +
        reply.san +
        '.'
      )
    if (reply.san.endsWith('+')) return responder + ' can give check with ' + reply.san + '.'
    if (move.winBefore - move.winAfter > 0)
      return 'Stockfish prefers ' + move.bestSan + '. Try it to compare the two positions.'
  }
  if (played.isKingsideCastle() || played.isQueensideCastle())
    return 'Castling moves the king to safety and brings the rook into play.'
  if (played.san.endsWith('+')) return 'Check! ' + responder + ' must deal with the threat to the king.'
  if (played.isEnPassant()) return 'The pawn captures en passant and lands on ' + played.to + '.'
  if (played.captured)
    return (
      'The ' + names[played.piece] + ' takes the ' + names[played.captured] + ' on ' + played.to + '.'
    )
  if (move.uci === move.bestMoveUci)
    return 'Stockfish agrees. Play out the best reply below to see how the line continues.'
  return 'Try another move from the same position to compare the result.'
}

export function renderCoach(
  ply: Ply | undefined,
  move: ReviewedPly | undefined,
  pos: Position | undefined,
  inLine: boolean,
  showBest: boolean,
  retry: () => void,
  replace: (uci: string) => void,
) {
  const title = element('#verdict'),
    copy = element('#comment'),
    actions = element('#alternatives')
  const meta = element('#swing')
  const book = element('#opening')
  const name = ply && opening(ply)
  book.hidden = !name
  book.textContent = name ? 'Book · ' + name : ''
  book.title = name ?? ''
  actions.replaceChildren()
  title.replaceChildren()
  meta.textContent = ''
  if (!ply) {
    title.textContent = inLine ? 'Try a different move' : 'Let’s review your game'
    copy.textContent = inLine
      ? 'Drag a piece or click two squares. I’ll check your move and suggest a reply.'
      : 'Step through the game or move any piece to explore a different line.'
    return
  }
  const stem = numberOf(ply) + ' ' + ply.san
  title.textContent = stem
  if (move) {
    title.insertAdjacentHTML('afterbegin', badge(move.label))
    const verdict = document.createElement('span')
    verdict.className = move.label
    verdict.textContent = move.label
    title.append(verdict)
    copy.textContent = description(move, pos)
    meta.textContent = formatEval(move.evalBefore) + ' → ' + formatEval(move.evalAfter)
    meta.title = 'Move review at depth ' + move.evalBefore.depth + ' from White’s perspective'
  } else {
    copy.textContent =
      ply.terminal === 'checkmate' && pos
        ? formatEval(pos)
        : ply.terminal
          ? 'Draw'
          : 'Checking this move with Stockfish…'
  }
  const again = document.createElement('button')
  again.id = 'retry-ply'
  again.innerHTML = icon('undo', 15) + 'Retry'
  again.title = 'Return to the position before this move'
  again.onclick = retry
  actions.append(again)
  if (showBest && move && move.bestMoveUci !== move.uci) {
    const best = document.createElement('button')
    best.id = 'try-best'
    best.textContent = 'Play ' + move.bestSan + ' instead'
    best.onclick = () => replace(move.bestMoveUci)
    actions.append(best)
  }
  if (move) {
    const delta = document.createElement('small')
    delta.textContent =
      (ply.color === 'w' ? 'White' : 'Black') +
      ' ' +
      Math.round(move.winBefore) +
      '% → ' +
      Math.round(move.winAfter) +
      '%'
    delta.title = 'Estimated win chance before and after'
    actions.append(delta)
  }
}
