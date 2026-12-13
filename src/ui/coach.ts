import type { Position } from '../lib/analysis'
import type { Ply } from '../lib/pgn'
import type { ReviewedPly } from '../lib/types'
import { describeMove, type Idea } from '../lib/tactics'
import { formatEval } from '../lib/eval-math'
import { numberOf } from './move-list'
import { badge } from './summary'
import { element } from './shared'

export type OverlayIntent = 'none' | 'explain' | 'best' | 'reply'

function comment(move: ReviewedPly, played: Idea) {
  const grade = move.displayGrade ?? move.label
  if (grade === 'Book') return (move.openingName ?? 'Opening theory') + '. ' + played.text
  if (grade === 'Forced') return 'Only legal move. ' + played.text
  if (move.terminal) return played.text
  if (grade === 'Miss')
    return move.evalBefore.scoreType === 'mate' && move.evalAfter.scoreType !== 'mate'
      ? 'There was a forced mate here. Try to find the first move.'
      : 'This lets a chance slip away. See how you could have used it.'
  if (grade === 'Brilliant') return 'A strong sacrifice. ' + played.text
  if (grade === 'Great') return played.text

  // Describe the consequence without revealing the suggested move.
  if (move.bestMoveUci !== move.uci) {
    const reply = describeMove(move.fenAfter, move.evalAfter.bestMoveUci)
    if (reply) {
      const side = reply.move.color === 'w' ? 'White' : 'Black'
      if (reply.move.san.endsWith('#')) return side + ' can now checkmate in one move.'
      if (reply.move.isEnPassant()) return side + ' can capture the pawn en passant.'
      if (reply.target) return side + ' can attack the ' + reply.target + '.'
      if (reply.move.captured) return side + ' can capture on ' + reply.move.to + '.'
      if (reply.move.san.endsWith('+')) return side + ' can now give check.'
    }
    if (grade === 'Blunder' || grade === 'Mistake' || grade === 'Inaccuracy')
      return 'There was a stronger move here. Compare the two positions with Best.'
  }
  return played.text
}

/** Return only the arrows requested for this position. Rendering never plays a move. */
export function renderCoach(
  ply: Ply | undefined,
  move: ReviewedPly | undefined,
  pos: Position | undefined,
  inLine: boolean,
  intent: OverlayIntent,
  displayedFen?: string,
): string[] {
  const title = element('#verdict')
  const copy = element('#comment')
  const meta = element('#swing')
  const score = intent === 'best' ? move?.evalBefore : pos
  meta.textContent = score ? formatEval(score) : ''
  meta.title = 'Evaluation from White’s perspective'

  if (intent === 'best' || intent === 'reply') {
    const best = intent === 'best'
    const fen = best ? move?.fenBefore : (displayedFen ?? ply?.fenAfter)
    const uci = best ? move?.bestMoveUci : pos?.bestMoveUci
    const suggestion = fen && uci ? describeMove(fen, uci) : undefined
    if (suggestion) {
      const side = suggestion.move.color === 'w' ? 'White' : 'Black'
      title.textContent =
        side + (best ? '’s best move' : '’s best reply') + ' · ' + suggestion.move.san
      copy.textContent = suggestion.text
      return [suggestion.move.lan]
    }
  }

  if (!ply) {
    title.textContent = inLine ? 'Try another move' : 'Starting position'
    copy.textContent = inLine
      ? 'Move a piece to explore a different line.'
      : 'Step through the game or try a move on the board.'
    return []
  }
  title.textContent = numberOf(ply) + ' ' + ply.san
  const idea = describeMove(ply.fenBefore, ply.uci)
  if (move) {
    const grade = move.displayGrade ?? move.label
    if (grade !== 'Forced') {
      title.insertAdjacentHTML('afterbegin', badge(grade))
      const verdict = document.createElement('span')
      verdict.className = grade
      verdict.textContent = grade
      title.append(verdict)
    }
  }
  if (ply.terminal === 'draw' || ply.terminal === 'stalemate') {
    copy.textContent =
      ply.terminal === 'draw' ? 'Draw. This ends the line.' : 'Stalemate. The game is drawn.'
    return []
  }
  if (intent === 'explain' && idea) {
    copy.textContent = idea.text
    return idea.arrows
  }
  if (move && idea) {
    const opening = move.openingName && move.displayGrade !== 'Book' ? move.openingName + '. ' : ''
    copy.textContent = opening + comment(move, idea)
  } else {
    copy.textContent = ply.terminal === 'checkmate' ? 'Checkmate.' : 'Checking this move…'
  }
  return []
}
