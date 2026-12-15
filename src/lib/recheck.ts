import { DEPTH_DEEP, DEPTH_STANDARD, DROP_LIMITS } from './config'
import type { DisplayGrade, Label } from './classify'

/** C5 critical-move recheck policy (V14_CONTRACTS.md section 5). Pure: no engine,
 * no timing. analysis.ts asks it which positions to search on to the recheck depth
 * before they become final.
 *
 * Which position is rechecked. Position i is the result *after* move i and *before*
 * move i+1. A move's grade depends on both of its positions: the drop is
 * win(before) - win(after), and the best move, the runner-up for Great and Brilliant
 * and the "Best was ..." suggestion all come from the position before. So a critical
 * move rechecks both of its positions:
 *   - position i is rechecked if move i (into it) is critical, judged with the final
 *     position i-1 and this position's preset-depth result. A move that matches
 *     the best move is graded Best, Great or Brilliant from the position before it
 *     alone, so it never rechecks the position after it. Or
 *   - if move i+1 (out of it) is critical, judged with this position's preset result
 *     and position i+1's preset result, or
 *   - if its own search was capped by the per-position budget (C2).
 *
 * Grades never change on screen. Grades are published as a contiguous prefix, and
 * move i is graded the moment position i becomes final. So position i becomes final
 * only when position i-1 is final, position i+1 has its preset result (or i is the
 * last position), and any recheck it needs has finished. That holds publication back
 * by at most one position. Each position is rechecked at most once and a rechecked
 * result is never revised, so the process always ends, and a grade is only ever
 * computed from final positions.
 */

/** How close (in win percentage points) a non-best move's drop must be to a grade
 * boundary to count as a close call. The contract asks for 2. */
export const BOUNDARY_MARGIN = 2
/** Extra plies for a recheck. Standard 18 goes to DEPTH_DEEP (22). */
export const RECHECK_EXTRA = DEPTH_DEEP - DEPTH_STANDARD

/** Grades whose consequences are large enough to confirm deeper. */
export const CRITICAL_GRADES: ReadonlySet<DisplayGrade | Label> = new Set([
  'Mistake',
  'Miss',
  'Blunder',
  'Great',
  'Brilliant',
])
/** Drop thresholds between Excellent, Good, Inaccuracy and Mistake (and Book,
 * which allows a drop up to the inaccuracy limit). */
export const BOUNDARIES = [DROP_LIMITS.excellent, DROP_LIMITS.good, DROP_LIMITS.inaccuracy] as const

/** The fields of a graded move (types.ts ReviewedPly) the policy needs. */
export interface GradedMove {
  uci: string
  bestMoveUci: string
  label: Label
  displayGrade?: DisplayGrade
  winBefore: number
  winAfter: number
}

export type CriticalReason = 'grade' | 'boundary'
export type RecheckReason = 'capped' | `into-${CriticalReason}` | `out-${CriticalReason}`

/** Is this graded move critical, and why. Forced moves never are. */
export function criticalMove(
  move: GradedMove,
  margin = BOUNDARY_MARGIN,
): CriticalReason | undefined {
  if (move.label === 'Forced') return
  if (CRITICAL_GRADES.has(move.label) || (move.displayGrade && CRITICAL_GRADES.has(move.displayGrade)))
    return 'grade'
  // The best move is graded by identity, not by its drop. Its grade can only
  // change if a deeper search prefers another move, which no margin predicts.
  if (move.uci === move.bestMoveUci) return
  const drop = Math.max(0, move.winBefore - move.winAfter)
  if (BOUNDARIES.some((limit) => Math.abs(drop - limit) <= margin)) return 'boundary'
}

/** Depth for a recheck at this preset, or undefined when the preset is already at
 * least as deep (the Deep preset). */
export function recheckDepth(preset: number): number | undefined {
  const target = Math.min(DEPTH_DEEP, preset + RECHECK_EXTRA)
  return target > preset ? target : undefined
}

export interface RecheckInput {
  /** The search stopped at the per-position budget (C2). */
  capped?: boolean
  /** Move i, graded with the final position i-1 and this position's current result.
   * Absent for the starting position. */
  into?: GradedMove
  /** Move i+1, graded with this position's current result and position i+1's preset
   * result. Absent for the last position or when the next position is terminal and
   * needs no search (its result cannot change, but move i+1 can still be critical, so
   * pass it whenever it can be graded). */
  out?: GradedMove
}

export interface RecheckOptions {
  margin?: number
  /** 'both' (default) rechecks both positions of a critical move. 'after' only the
   * position after it, for comparison in the accuracy simulation. */
  sides?: 'both' | 'after'
}

/** Should this position be searched on to the recheck depth before it is final? */
export function recheckReason(input: RecheckInput, options: RecheckOptions = {}): RecheckReason | undefined {
  const { margin = BOUNDARY_MARGIN, sides = 'both' } = options
  if (input.capped) return 'capped'
  // The grade of a move that matches the best move does not depend on the position
  // after it, so only the position before it (the out rule) is worth rechecking.
  const into =
    input.into && input.into.uci !== input.into.bestMoveUci && criticalMove(input.into, margin)
  if (into) return `into-${into}`
  const out = sides === 'both' && input.out && criticalMove(input.out, margin)
  if (out) return `out-${out}`
}

/** The same decision, run in game order over results that are already known, as
 * analysis.ts makes it while publishing. Used by the accuracy simulation and the
 * tests. `grade(i, before, after, previous)` grades move i (1-based ply).
 * `preset[i]` is position i at the preset depth (or terminal), `deep(i)` its
 * recheck result. Returns the final positions and which ones were rechecked. */
export function planRechecks<P, M extends GradedMove>(
  preset: readonly P[],
  deep: (index: number) => P,
  grade: (index: number, before: P, after: P, previous: M | undefined) => M,
  options: RecheckOptions & { capped?: (position: P) => boolean; terminal?: (index: number) => boolean } = {},
) {
  const final: P[] = []
  const moves: M[] = []
  const reasons: (RecheckReason | undefined)[] = []
  for (let i = 0; i < preset.length; i++) {
    const current = preset[i]!
    const terminal = options.terminal?.(i) ?? false
    const into = i ? grade(i, final[i - 1]!, current, moves[i - 2]) : undefined
    const out =
      i + 1 < preset.length ? grade(i + 1, current, preset[i + 1]!, into) : undefined
    const reason = terminal
      ? undefined
      : recheckReason({ capped: options.capped?.(current), into, out }, options)
    reasons[i] = reason
    final[i] = reason ? deep(i) : current
    if (i) moves[i - 1] = grade(i, final[i - 1]!, final[i]!, moves[i - 2])
  }
  return { final, moves, reasons }
}
