import { describe, expect, it } from 'vitest'
import { classify, displayGrade, LABELS } from '../src/lib/classify'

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

describe('Miss display grade', () => {
  const cp = { scoreType: 'cp' as const }
  const mate = { scoreType: 'mate' as const }
  const previous = {
    ...move, label: 'Mistake' as const, winBefore: 50, winAfter: 35,
    evalBefore: cp, evalAfter: cp,
  }
  const reply = { ...previous, winBefore: 65, winAfter: 50 }

  it.each(['Mistake', 'Blunder', 'Miss'] as const)('detects a returned gift after %s', (grade) => {
    expect(displayGrade(reply, { ...previous, displayGrade: grade })).toBe('Miss')
  })

  it('requires an opportunity, a non-best move and the full inaccuracy threshold', () => {
    expect(displayGrade(reply)).toBe('Mistake')
    expect(displayGrade(reply, { ...previous, displayGrade: 'Inaccuracy' })).toBe('Mistake')
    expect(displayGrade({ ...reply, label: 'Best', uci: reply.bestMoveUci }, previous)).toBe('Best')
    expect(displayGrade({ ...reply, label: 'Inaccuracy', winAfter: 55 }, previous)).toBe('Miss')
    expect(displayGrade({ ...reply, label: 'Inaccuracy', winAfter: 55.1 }, previous)).toBe('Inaccuracy')
  })

  it('uses the mover’s pre-gift chances and a five-point tolerance at the boundary', () => {
    const opponent = { ...previous, winBefore: 40 }
    expect(displayGrade({ ...reply, winAfter: 55 }, opponent)).toBe('Miss')
    expect(displayGrade({ ...reply, winAfter: 54.9 }, opponent)).toBe('Mistake')
    expect(displayGrade({ ...reply, label: 'Blunder', winAfter: 15 }, opponent)).toBe('Blunder')
  })

  it('distinguishes a returned win from a collapse and preserves the raw label', () => {
    const missed = { ...reply, label: 'Blunder' as const, winBefore: 90, winAfter: 60 }
    expect(displayGrade(missed, { ...previous, winBefore: 35 })).toBe('Miss')
    expect(displayGrade(missed, { ...previous, winBefore: 34 })).toBe('Blunder')
    expect(missed.label).toBe('Blunder')
  })

  it('identifies a missed forced mate only when still winning and no mate remains', () => {
    const missed = { ...reply, evalBefore: mate, label: 'Good' as const, winBefore: 100, winAfter: 95 }
    expect(displayGrade(missed)).toBe('Miss')
    expect(displayGrade({ ...missed, evalAfter: mate, winAfter: 100 })).toBe('Good')
    expect(displayGrade({ ...missed, label: 'Blunder', winAfter: 50 })).toBe('Blunder')
    expect(displayGrade({ ...missed, winBefore: 0 })).toBe('Good')
    expect(displayGrade({ ...missed, uci: missed.bestMoveUci, label: 'Best' })).toBe('Best')
  })
})
