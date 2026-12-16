import { Chess, type Move } from 'chess.js'
import type { Position } from '../lib/analysis'
import type { Ply } from '../lib/pgn'
import type { ReviewedPly } from '../lib/types'
import type { Thinking, TopLines } from '../lib/explore'
import { describeMove, type Idea } from '../lib/tactics'
import { formatEval } from '../lib/eval-math'
import { LINE_LENGTH } from '../lib/config'
import { numberOf, sanMarkup } from './move-list'
import { badge } from './summary'
import { element } from './shared'
import { icon } from './icons'

export type OverlayIntent = 'none' | 'explain' | 'best' | 'reply'

function comment(move: ReviewedPly, played: Idea, inLine: boolean) {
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
      return inLine
        ? 'There was a stronger move here. Step back to see it.'
        : 'There was a stronger move here. Compare the two positions with Best.'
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
  /** In a trial line, the settled result that the reply overlay must use. */
  reply?: Position,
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
    const uci = best ? move?.bestMoveUci : (reply ?? pos)?.bestMoveUci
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
    copy.textContent = opening + comment(move, idea, inLine)
  } else {
    copy.textContent = ply.terminal === 'checkmate' ? 'Checkmate.' : 'Checking this move…'
  }
  return []
}

/** A legal move in `fen`, or undefined. Every suggestion is checked against the displayed position. */
export function legal(fen: string, uci: string | undefined): Move | undefined {
  if (!uci || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return
  try {
    const move = new Chess(fen).move(uci)
    return move.lan === uci ? move : undefined
  } catch {
    return
  }
}

/** The playable prefix of a line, with move numbers for display. */
export function lineMoves(fen: string, pv: string[], limit = LINE_LENGTH): Move[] {
  const moves: Move[] = []
  let board: Chess
  try {
    board = new Chess(fen)
  } catch {
    return moves
  }
  for (const uci of pv.slice(0, limit)) {
    if (board.isGameOver()) break
    let move: Move
    try {
      move = board.move(uci)
    } catch {
      break
    }
    if (move.lan !== uci) break
    moves.push(move)
  }
  return moves
}

const moveNumber = (move: Move, first: boolean) =>
  move.color === 'w' ? move.before.split(' ')[5] + '. ' : first ? move.before.split(' ')[5] + '... ' : ''

export interface Advice {
  /** The displayed position. Nothing from any other position is ever shown. */
  fen: string
  /** The settled single-line result for `fen` (never a quick preview). */
  best?: Position
  thinking?: Thinking
  failed?: string
  open: boolean
}

/** "Best here" for the side to move in a trial line, with Play best and the best line. */
export function renderAdvice(advice: Advice | undefined) {
  const root = element('#advice')
  const text = element('#best-text')
  const play = element<HTMLButtonElement>('#play-best')
  const toggle = element<HTMLButtonElement>('#show-line')
  const line = element('#best-line')
  const retry = element<HTMLButtonElement>('#advice-retry')
  root.hidden = !advice
  if (!advice) return
  root.dataset.fen = advice.fen
  const move = legal(advice.fen, advice.best?.bestMoveUci)
  play.disabled = !move
  retry.hidden = !advice.failed || Boolean(move)
  if (move) {
    root.dataset.uci = move.lan
    play.dataset.uci = move.lan
    play.dataset.fen = advice.fen
    text.className = ''
    text.innerHTML =
      '<span class="best-label">Best here:</span> <b>' +
      sanMarkup(move.san, move.color) +
      '</b> <span class="best-eval">(' +
      formatEval(advice.best!) +
      ')</span>'
    text.title = 'Stockfish at depth ' + advice.best!.depth + ' · evaluation from White’s perspective'
  } else {
    delete root.dataset.uci
    delete play.dataset.uci
    delete play.dataset.fen
    text.className = 'thinking'
    text.title = ''
    text.textContent = advice.failed
      ? advice.failed
      : 'Thinking…' + (advice.thinking?.depth ? ' depth ' + advice.thinking.depth : '')
  }
  const moves = move ? lineMoves(advice.fen, advice.best!.pv) : []
  toggle.hidden = moves.length < 2
  toggle.setAttribute('aria-expanded', String(advice.open))
  if (!toggle.childElementCount) toggle.innerHTML = 'Best line' + icon('next', 14)
  line.hidden = toggle.hidden || !advice.open
  // Rebuild only when the line changes, so a click is never lost to a re-render.
  const key = line.hidden ? '' : advice.fen + ' ' + moves.map((m) => m.lan).join(' ')
  if (line.dataset.key === key) return
  line.dataset.key = key
  line.replaceChildren()
  if (!line.hidden) {
    moves.forEach((m, i) => {
      const button = document.createElement('button')
      button.dataset.count = String(i + 1)
      button.dataset.uci = m.lan
      button.innerHTML = moveNumber(m, !i) + sanMarkup(m.san, m.color)
      button.setAttribute('aria-label', 'Play the line to ' + moveNumber(m, true) + m.san)
      line.append(button)
    })
  }
}

/** The Analysis drawer's Top choices for the displayed trial position. */
export function renderTopChoices(
  fen: string | undefined,
  top: TopLines | undefined,
  thinking: Thinking | undefined,
) {
  const root = element('#top-choices')
  const depth = element('#top-depth')
  const list = element('#top-list')
  root.hidden = !fen
  if (!fen) return
  root.dataset.fen = fen
  const searching = thinking?.lines ? thinking : undefined
  depth.textContent = top
    ? top.lines.length +
      '-line search · depth ' +
      top.depth +
      (searching ? ' → ' + searching.target : '')
    : 'Thinking…' + (searching?.depth ? ' depth ' + searching.depth : '')
  const rows = (top?.lines ?? []).flatMap((choice) => {
    const moves = lineMoves(fen, choice.pv)
    return moves[0]?.lan === choice.uci ? [{ choice, moves }] : []
  })
  // Update rows in place, so a click is never lost to a re-render mid-search.
  while (list.children.length > rows.length) list.lastElementChild!.remove()
  rows.forEach(({ choice, moves }, i) => {
    let item = list.children[i] as HTMLLIElement | undefined
    if (!item) {
      item = document.createElement('li')
      item.append(document.createElement('button'), document.createElement('b'), document.createElement('span'))
      list.append(item)
    }
    const [button, score, rest] = item.children as unknown as [HTMLButtonElement, HTMLElement, HTMLElement]
    const move = moves[0]!
    if (button.dataset.key !== fen + ' ' + move.lan) {
      button.dataset.key = fen + ' ' + move.lan
      button.dataset.uci = move.lan
      button.innerHTML = sanMarkup(move.san, move.color)
      button.title = 'Play ' + move.san
    }
    score.textContent = formatEval(choice)
    rest.textContent = moves
      .slice(1)
      .map((m) => m.san)
      .join(' ')
  })
}
