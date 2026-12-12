import { describe, expect, it } from 'vitest'
import {
  cpForMath,
  formatEval,
  whitePov,
  winPercent,
  winPercentWhite,
  type Score,
} from '../src/lib/eval-math'
import { CP_CAP } from '../src/lib/config'

const cp = (score: number): Score => ({ scoreType: 'cp', score })
const mate = (score: number): Score => ({ scoreType: 'mate', score })

describe('engine score normalization', () => {
  it.each([cp(150), cp(-420), mate(-3), mate(1)])('converts $scoreType $score to White POV', (s) => {
    expect(whitePov(s, 'w')).toEqual(s)
    expect(whitePov(s, 'b')).toEqual({ ...s, score: -s.score })
  })

  it('keeps zero unsigned for Black to move', () => {
    expect(whitePov(cp(0), 'b').score).toBe(0)
    expect(winPercentWhite(cp(0))).toBe(50)
  })

  it('uses the logistic formula and clamps only the math', () => {
    expect(winPercentWhite(cp(100))).toBeCloseTo(59.1025, 2)
    const values = [-1000, -300, -10, 0, 30, 200, 1000].map((n) => winPercentWhite(cp(n)))
    expect(values.every((value, i) => !i || value > values[i - 1]!)).toBe(true)
    for (const sign of [-1, 1]) {
      const raw = cp(sign * 1530)
      expect(cpForMath(raw)).toBe(sign * CP_CAP)
      expect(winPercentWhite(raw)).toBe(winPercentWhite(cp(sign * CP_CAP)))
      expect(winPercent(raw, 'w') + winPercent(raw, 'b')).toBe(100)
      expect(formatEval(raw)).toBe(sign > 0 ? '+15.3' : '-15.3')
    }
  })

  it('assigns exact percentages to both signs of mate', () => {
    expect(winPercentWhite(mate(5))).toBe(100)
    expect(winPercentWhite(mate(-3))).toBe(0)
    expect(winPercent(mate(-3), 'b')).toBe(100)
    expect(cpForMath(mate(5))).toBe(CP_CAP)
    expect(cpForMath(mate(-3))).toBe(-CP_CAP)
    expect(formatEval(mate(5))).toBe('#5')
    expect(formatEval(mate(-3))).toBe('#-3')
  })

  it('retains the winner even when mate distance reaches zero', () => {
    const blackWins = whitePov(mate(0), 'w')
    const whiteWins = whitePov(mate(0), 'b')
    expect(formatEval(blackWins)).toBe('Checkmate, 0-1')
    expect(formatEval(whiteWins)).toBe('Checkmate, 1-0')
    expect(winPercentWhite(blackWins)).toBe(0)
    expect(winPercentWhite(whiteWins)).toBe(100)
  })

  it('rounds pawn values symmetrically without signed zero', () => {
    expect([125, -40, -4, 0, 1].map((n) => formatEval(cp(n)))).toEqual([
      '+1.3',
      '-0.4',
      '0.0',
      '0.0',
      '0.0',
    ])
  })
})
