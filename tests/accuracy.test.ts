import { describe, expect, it } from 'vitest'
import { gameAccuracy, moveAccuracy } from '../src/lib/accuracy'

describe('accuracy', () => {
  it('rounds a perfect game to 100', () => {
    expect(gameAccuracy([moveAccuracy(50, 50), moveAccuracy(60, 60)])).toBe(100)
  })
  it('clamps large gains and losses after applying the signed formula', () => {
    expect(moveAccuracy(40, 41)).toBe(100)
    expect(moveAccuracy(50, 50)).toBeCloseTo(99.9999, 5)
    expect(moveAccuracy(100, 0)).toBe(0)
  })
  it('scores an all-blunder game low', () => {
    expect(gameAccuracy([moveAccuracy(80, 30), moveAccuracy(70, 10)])).toBeLessThan(10)
  })
  it('averages arithmetic and harmonic means and rounds once', () => {
    expect(gameAccuracy([100, 50])).toBe(70.8)
    expect(gameAccuracy([100, 0])).toBe(26)
    expect(gameAccuracy([0, 0])).toBe(0.5)
    expect(gameAccuracy([])).toBe(0)
  })
})
