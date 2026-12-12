import { CP_CAP, WIN_K } from './config'

type Color = 'w' | 'b'
export type Score = { scoreType: 'cp' | 'mate'; score: number; winner?: Color }

/** Stockfish scores the side to move. All functions below use White's perspective. */
export function whitePov(s: Score, turn: Color): Score {
  if (s.scoreType === 'mate' && s.score === 0) {
    // At mate zero the side to move has already been checkmated.
    return { ...s, winner: s.winner ?? (turn === 'w' ? 'b' : 'w') }
  }
  return { ...s, score: turn === 'w' || s.score === 0 ? s.score : -s.score }
}

function whiteMates(s: Score) {
  if (s.score !== 0) return s.score > 0
  if (!s.winner) throw new Error('A final checkmate score needs a winner.')
  return s.winner === 'w'
}

export function cpForMath(s: Score): number {
  if (s.scoreType === 'mate') return whiteMates(s) ? CP_CAP : -CP_CAP
  return Math.min(CP_CAP, Math.max(-CP_CAP, s.score))
}

export function winPercentWhite(s: Score): number {
  if (s.scoreType === 'mate') return whiteMates(s) ? 100 : 0
  return 100 / (1 + Math.exp(-WIN_K * cpForMath(s)))
}

export function winPercent(s: Score, color: Color): number {
  const white = winPercentWhite(s)
  return color === 'w' ? white : 100 - white
}

export function formatEval(s: Score): string {
  if (s.scoreType === 'mate') {
    if (s.score !== 0) return '#' + s.score
    return whiteMates(s) ? 'Checkmate, 1-0' : 'Checkmate, 0-1'
  }
  // Round integer centipawns to tenths before formatting to avoid -0.0.
  const tenths = Math.round(Math.abs(s.score) / 10)
  if (!tenths) return '0.0'
  return (s.score > 0 ? '+' : '-') + (tenths / 10).toFixed(1)
}
