import { describe, expect, it } from 'vitest'
import { classify, LABELS } from '../src/lib/classify'

const move = { legalMoveCount: 15, uci: 'e2e4', bestMoveUci: 'd2d4', winBefore: 50, winAfter: 26 }

describe('move labels', () => {
  it('makes the only legal move Forced even when it matches Stockfish', () => {
    expect(classify({ ...move, legalMoveCount: 1, uci: move.bestMoveUci }).label).toBe('Forced')
  })

  it('prioritizes an exact engine match over search noise', () => {
    expect(classify({ ...move, uci: move.bestMoveUci }).label).toBe('Best')
  })

  it.each([
    [-1, 'Excellent'],
    [0, 'Excellent'],
    [2, 'Excellent'],
    [2.01, 'Good'],
    [5, 'Good'],
    [5.01, 'Inaccuracy'],
    [10, 'Inaccuracy'],
    [10.01, 'Mistake'],
    [20, 'Mistake'],
    [20.01, 'Blunder'],
  ] as const)('labels a drop of %s as %s', (drop, label) => {
    expect(classify({ ...move, winAfter: move.winBefore - drop }).label).toBe(label)
    expect(LABELS).toContain(label)
  })

  it('marks a missed win only when it crosses both thresholds', () => {
    expect(classify({ ...move, winBefore: 90, winAfter: 60 })).toEqual({
      label: 'Blunder',
      note: 'Missed win',
    })
    expect(classify({ ...move, winBefore: 89, winAfter: 60 })).toEqual({ label: 'Blunder' })
    expect(classify({ ...move, winBefore: 90, winAfter: 61 })).toEqual({ label: 'Blunder' })
  })

  it.each([
    [2.9, 0],
    [100, 97.1],
    [99, 95],
  ])('never penalizes a decisive position too harshly (%s to %s)', (winBefore, winAfter) => {
    expect(['Excellent', 'Good', 'Inaccuracy']).toContain(
      classify({ ...move, winBefore, winAfter }).label,
    )
  })
})
it('distinguishes a unique strong move and a sound sacrifice', () => {
  const only = { ...move, uci: move.bestMoveUci, secondWin: 40 }
  expect(classify(only).label).toBe('Great')
  expect(classify({ ...only, sacrifice: true }).label).toBe('Brilliant')
  expect(classify({ ...only, sacrifice: true, winBefore: 99 }).label).toBe('Great')
  expect(classify({ ...only, sacrifice: true, secondWin: 40.1 }).label).toBe('Best')
  expect(classify({ ...only, sacrifice: true, legalMoveCount: 1 }).label).toBe('Forced')
})
