import { ENDGAME_PIECES, OPENING_MOVES, TIME_CLASS } from './config'
import { sacrifices } from './exchange'
import type { Review, ReviewedPly } from './types'

type Phase = 'Opening' | 'Middlegame' | 'Endgame'
type Side = {
  name: string
  accuracy: number
  blunders: { phase: Phase; type: string }[]
}
export interface GameSummary {
  timeClass: string
  sides: Side[]
}

function timeClass(review: Review): string {
  const siteClass = review.timeClass?.toLowerCase()
  if (siteClass === 'correspondence') return 'Daily'
  if (siteClass === 'ultrabullet') return 'UltraBullet'
  if (siteClass && ['daily', 'rapid', 'classical', 'blitz', 'bullet'].includes(siteClass)) {
    return siteClass[0]!.toUpperCase() + siteClass.slice(1)
  }

  // Approximate a pasted clock using base time plus 40 increments per player.
  const clock = review.headers.TimeControl ?? ''
  if (/^1\/\d+$/.test(clock)) return 'Daily'
  const match = /^(\d+)(?:\+(\d+))?$/.exec(clock)
  if (!match) return 'Unknown'
  const seconds = Number(match[1]) + TIME_CLASS.estimatedMoves * Number(match[2] || 0)
  if (!seconds) return 'Unknown'
  if (seconds < TIME_CLASS.blitzSeconds) return 'Bullet'
  return seconds < TIME_CLASS.rapidSeconds ? 'Blitz' : 'Rapid'
}

function phase(move: ReviewedPly): Phase {
  const fields = move.fenBefore.split(' ')
  if (Number(fields[5]) <= OPENING_MOVES) return 'Opening'
  const pieces = fields[0]!.replace(/[\d/]/g, '').length
  return pieces <= ENDGAME_PIECES ? 'Endgame' : 'Middlegame'
}

// Mutually exclusive heuristics so each blunder increments exactly one bucket.
function blunderType(move: ReviewedPly): string {
  if (move.evalAfter.scoreType === 'mate' && move.winAfter === 0) return 'Allows mate'
  if (move.evalBefore.scoreType === 'mate' && move.winBefore === 100) return 'Missed mate'
  if (move.note === 'Missed win') return 'Missed win'
  if (sacrifices(move)) return 'Hanging material'
  if (move.bestSan.includes('x') && !move.san.includes('x')) return 'Missed capture'
  return 'Other'
}

export function summarize(review: Review): GameSummary {
  const sides: Side[] = []
  for (const color of ['w', 'b'] as const) {
    const moves = review.plies.filter((move) => move.color === color)
    if (!moves.length) continue
    sides.push({
      name: review.headers[color === 'w' ? 'White' : 'Black'] ?? '',
      accuracy: color === 'w' ? review.accuracy.white : review.accuracy.black,
      blunders: moves
        .filter((move) => move.label === 'Blunder')
        .map((move) => ({ phase: phase(move), type: blunderType(move) })),
    })
  }
  return { timeClass: timeClass(review), sides }
}

export function trends(reviews: Review[], username: string) {
  const name = username.trim().toLowerCase()
  const phases: Record<string, number> = { Opening: 0, Middlegame: 0, Endgame: 0 }
  const types: Record<string, number> = {}
  const byClass = new Map<string, { total: number; count: number }>()
  let games = 0
  for (const review of reviews) {
    const summary = review.summary ?? summarize(review)
    const sides = summary.sides.filter((side) => !name || side.name.toLowerCase() === name)
    if (!sides.length) continue
    games++
    const bucket = byClass.get(summary.timeClass) ?? { total: 0, count: 0 }
    bucket.count++
    bucket.total += sides.reduce((sum, side) => sum + side.accuracy, 0) / sides.length
    byClass.set(summary.timeClass, bucket)
    for (const { blunders } of sides) {
      for (const { phase, type } of blunders) {
        phases[phase] = (phases[phase] ?? 0) + 1
        types[type] = (types[type] ?? 0) + 1
      }
    }
  }
  const classes = Array.from(byClass, ([name, { total, count }]) => ({
    name,
    count,
    accuracy: Math.round((total / count) * 10) / 10,
  }))
  return { games, classes, phases, types }
}
