import {
  GREAT_MARGIN,
  DROP_LIMITS,
  LOST_BELOW,
  MISSED_WIN_FROM,
  MISSED_WIN_TO,
  WON_ABOVE,
} from './config'

export const LABELS = [
  'Brilliant',
  'Great',
  'Best',
  'Excellent',
  'Good',
  'Inaccuracy',
  'Mistake',
  'Blunder',
  'Forced',
] as const
export type Label = (typeof LABELS)[number]

interface MoveInput {
  legalMoveCount: number
  uci: string
  bestMoveUci: string
  winBefore: number
  winAfter: number
  pairedWin?: number
  secondWin?: number
  sacrifice?: boolean
}

/** Pass both win chances from the perspective of the player making this move. */
export function classify(input: MoveInput): { label: Label; note?: string } {
  const { legalMoveCount, uci, bestMoveUci, winBefore, winAfter } = input
  if (legalMoveCount === 1) return { label: 'Forced' }
  if (uci === bestMoveUci) {
    if (
      input.secondWin !== undefined &&
      (input.pairedWin ?? winBefore) - input.secondWin >= GREAT_MARGIN
    ) {
      return { label: input.sacrifice && winBefore <= WON_ABOVE ? 'Brilliant' : 'Great' }
    }
    return { label: 'Best' }
  }
  if (winBefore >= MISSED_WIN_FROM && winAfter <= MISSED_WIN_TO) {
    return { label: 'Blunder', note: 'Missed win' }
  }

  const drop = Math.max(0, winBefore - winAfter)
  if (drop <= DROP_LIMITS.excellent) return { label: 'Excellent' }
  if (drop <= DROP_LIMITS.good) return { label: 'Good' }
  if (drop <= DROP_LIMITS.inaccuracy || winBefore < LOST_BELOW || winAfter > WON_ABOVE) {
    return { label: 'Inaccuracy' }
  }
  return { label: drop <= DROP_LIMITS.mistake ? 'Mistake' : 'Blunder' }
}
