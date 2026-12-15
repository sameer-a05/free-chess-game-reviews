import { describe, expect, it } from 'vitest'
import {
  BOUNDARY_MARGIN,
  criticalMove,
  planRechecks,
  recheckDepth,
  recheckReason,
  type GradedMove,
} from '../src/lib/recheck'
import { classify } from '../src/lib/classify'

function move(winBefore: number, winAfter: number, played = 'e2e4', best = 'd2d4'): GradedMove {
  const { label } = classify({ legalMoveCount: 20, uci: played, bestMoveUci: best, winBefore, winAfter })
  return { uci: played, bestMoveUci: best, label, winBefore, winAfter }
}

describe('criticalMove', () => {
  it('marks Mistake, Blunder, Miss, Great and Brilliant as critical grades', () => {
    expect(criticalMove(move(60, 45))).toBe('grade') // Mistake
    expect(criticalMove(move(60, 30))).toBe('grade') // Blunder
    expect(criticalMove({ ...move(60, 59), displayGrade: 'Miss' })).toBe('grade')
    expect(criticalMove({ ...move(60, 60, 'd2d4'), label: 'Great' })).toBe('grade')
    expect(criticalMove({ ...move(60, 60, 'd2d4'), label: 'Brilliant' })).toBe('grade')
  })

  it('marks close calls near the Excellent, Good and Inaccuracy limits', () => {
    expect(criticalMove(move(60, 57.5))).toBe('boundary') // drop 2.5, near 2
    expect(criticalMove(move(60, 54))).toBe('boundary') // drop 6, near 5
    expect(criticalMove(move(60, 51))).toBe('boundary') // drop 9, near 10
  })

  it('leaves clear grades alone', () => {
    expect(criticalMove(move(60, 52.5), 1)).toBeUndefined() // drop 7.5
    expect(criticalMove(move(60, 52.5))).toBe('boundary') // within the default margin of 5 and 10
    expect(criticalMove(move(60, 60, 'd2d4'))).toBeUndefined() // Best
    expect(criticalMove({ ...move(60, 30), label: 'Forced' })).toBeUndefined()
  })

  it('uses the contract margin of 2 by default', () => {
    expect(BOUNDARY_MARGIN).toBe(2)
    expect(criticalMove(move(60, 47.9), 1)).toBeUndefined() // drop 12.1 Mistake? no: label decides
  })
})

describe('recheckReason', () => {
  it('rechecks a capped search first', () => {
    expect(recheckReason({ capped: true, into: move(60, 30) })).toBe('capped')
  })

  it('rechecks the position after a critical move', () => {
    expect(recheckReason({ into: move(60, 30) })).toBe('into-grade')
  })

  it('rechecks the position before a critical move', () => {
    expect(recheckReason({ into: move(60, 60, 'd2d4'), out: move(60, 30) })).toBe('out-grade')
    expect(recheckReason({ out: move(60, 30) }, { sides: 'after' })).toBeUndefined()
  })

  it('never rechecks the position after a best move, whose grade depends only on the position before', () => {
    const great = { ...move(60, 60, 'd2d4'), label: 'Great' as const }
    expect(recheckReason({ into: great })).toBeUndefined()
    expect(recheckReason({ out: great })).toBe('out-grade')
  })

  it('needs nothing for quiet good moves', () => {
    expect(recheckReason({ into: move(60, 59.9), out: move(40, 40, 'a2a3', 'a2a3') })).toBeUndefined()
  })
})

describe('recheckDepth', () => {
  it('goes from Standard to Deep, Quick by the same four plies, and Deep not at all', () => {
    expect(recheckDepth(18)).toBe(22)
    expect(recheckDepth(12)).toBe(16)
    expect(recheckDepth(22)).toBeUndefined()
  })
})

describe('planRechecks', () => {
  // Positions are White win chances. Every move is a non-best move by White's
  // opponent alternately; grading uses the mover's perspective.
  type P = { win: number; deep?: boolean }
  const grade = (i: number, before: P, after: P): GradedMove => {
    const white = i % 2 === 1
    const winBefore = white ? before.win : 100 - before.win
    const winAfter = white ? after.win : 100 - after.win
    return move(winBefore, winAfter)
  }

  it('rechecks both positions of a blunder, and only those', () => {
    const preset: P[] = [{ win: 50 }, { win: 50 }, { win: 50 }, { win: 20 }, { win: 20 }, { win: 20 }]
    const deep = (i: number) => ({ ...preset[i]!, deep: true })
    const { reasons, final } = planRechecks(preset, deep, grade)
    // Move 3 (White, position 2 -> 3) drops 30 points.
    expect(reasons).toEqual([undefined, undefined, 'out-grade', 'into-grade', undefined, undefined])
    expect(final.map((p) => Boolean(p.deep))).toEqual([false, false, true, true, false, false])
  })

  it('grades every move only from final positions, never from a replaced preset result', () => {
    // The preset result of position 2 makes move 2 look like a blunder; the deeper
    // result shows it was fine. The published grade must use the deeper result.
    const preset: P[] = [{ win: 50 }, { win: 50 }, { win: 90 }, { win: 50 }]
    const deep = (i: number) => (i === 2 ? { win: 50, deep: true } : { ...preset[i]!, deep: true })
    const { moves, final } = planRechecks(preset, deep, grade)
    expect(final[2]).toEqual({ win: 50, deep: true })
    expect(moves[1]!.label).toBe('Excellent')
  })

  it('does not recheck terminal positions', () => {
    const preset: P[] = [{ win: 50 }, { win: 10 }]
    const { reasons } = planRechecks(preset, (i) => preset[i]!, grade, { terminal: (i) => i === 1 })
    expect(reasons).toEqual(['out-grade', undefined])
  })
})
