import type { GameSummary } from './trends'
import { sacrifices } from './exchange'
import { Chess } from 'chess.js'
import type { Ply, ParsedGame } from './pgn'
import type { Position } from './analysis'
import { classify, displayGrade, DISPLAY_GRADES, type DisplayGrade, type Label } from './classify'
import { opening } from './opening'
import { gameAccuracy, moveAccuracy } from './accuracy'
import { winPercent } from './eval-math'

export interface ReviewedPly extends Ply {
  evalBefore: Position
  evalAfter: Position
  bestMoveUci: string
  bestSan: string
  winBefore: number
  winAfter: number
  label: Label
  displayGrade?: DisplayGrade
  openingName?: string
  note?: string
  moveAccuracy: number
}
export interface Review extends Omit<ParsedGame, 'plies'> {
  plies: ReviewedPly[]
  accuracy: { white: number; black: number }
  depth: number
  url?: string
  timeClass?: string
  pgn?: string
  summary?: GameSummary
}
export function annotate(
  move: Ply,
  before: Position,
  after: Position,
  previous?: ReviewedPly,
): ReviewedPly {
  const winBefore = winPercent(before, move.color),
    winAfter = winPercent(after, move.color)
  const bestMoveUci = before.bestMoveUci
  const bestSan = new Chess(move.fenBefore).move(bestMoveUci).san
  const reviewed: ReviewedPly = {
    ...move,
    evalBefore: before,
    evalAfter: after,
    bestMoveUci,
    bestSan,
    winBefore,
    winAfter,
    ...classify({
      ...move,
      bestMoveUci,
      winBefore,
      winAfter,
      pairedWin: before.pairedBest ? winPercent(before.pairedBest, move.color) : undefined,
      secondWin: before.second ? winPercent(before.second, move.color) : undefined,
      sacrifice: move.uci === bestMoveUci && sacrifices(move),
    }),
    moveAccuracy: moveAccuracy(winBefore, winAfter),
  }
  return forDisplay(reviewed, previous)
}

/** Apply in order to new analyses and older reviews. A break in the chain is permanent. */
export function forDisplay(move: ReviewedPly, previous?: ReviewedPly): ReviewedPly {
  const inBook = move.ply === 1 || previous?.displayGrade === 'Book'
  const openingName = inBook ? opening(move, previous?.openingName) : undefined
  const result = { ...move, openingName }
  return { ...result, displayGrade: displayGrade(result, previous) }
}

export function gradeCounts(moves: ReviewedPly[], plies: Ply[], color: Ply['color']) {
  const counts = Object.fromEntries(DISPLAY_GRADES.map((grade) => [grade, 0])) as Record<
    Exclude<DisplayGrade, 'Forced'>,
    number
  >
  let forced = 0
  let pending = plies.filter((ply) => ply.color === color).length
  for (const move of moves) {
    if (move?.color !== color) continue
    const grade = move.displayGrade ?? move.label
    if (grade === 'Forced') forced++
    else counts[grade]++
    pending--
  }
  return { counts, forced, pending }
}

export function accuracy(plies: ReviewedPly[]) {
  const side = (c: string) => gameAccuracy(plies.filter((p) => p.color === c).map((p) => p.moveAccuracy))
  return { white: side('w'), black: side('b') }
}
