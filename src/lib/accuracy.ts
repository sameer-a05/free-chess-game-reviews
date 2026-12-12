import { ACCURACY } from './config'

/** Use the signed change in the mover's winning chances, then bound the result. */
export function moveAccuracy(before: number, after: number): number {
  const raw = ACCURACY.scale * Math.exp(-ACCURACY.decay * (before - after)) - ACCURACY.offset
  return Math.max(0, Math.min(100, raw))
}

/** Approximation. The arithmetic mean can later be weighted by volatility as on Lichess. */
export function gameAccuracy(accuracies: number[]): number {
  if (!accuracies.length) return 0
  const arithmetic = accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length
  const reciprocalSum = accuracies.reduce(
    (sum, value) => sum + 1 / Math.max(ACCURACY.harmonicFloor, value),
    0,
  )
  const harmonic = accuracies.length / reciprocalSum
  return Math.round(((arithmetic + harmonic) / 2) * 10) / 10
}
