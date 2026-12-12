import type { GameSummary } from './trends'
import { sacrifices } from './exchange'
import { Chess } from 'chess.js'
import type { Ply, ParsedGame } from './pgn'
import type { Position } from './analysis'
import { classify, type Label } from './classify'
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
export function annotate(move: Ply, before: Position, after: Position): ReviewedPly {
  const winBefore = winPercent(before, move.color),
    winAfter = winPercent(after, move.color)
  const bestMoveUci = before.bestMoveUci
  const bestSan = new Chess(move.fenBefore).move(bestMoveUci).san
  return {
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
}
export function accuracy(plies: ReviewedPly[]) {
  const side = (c: string) => gameAccuracy(plies.filter((p) => p.color === c).map((p) => p.moveAccuracy))
  return { white: side('w'), black: side('b') }
}
