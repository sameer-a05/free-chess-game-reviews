import type { Ply } from './pgn'

export type SoundEvent = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'end' | 'illegal'
export const SOUND_EVENTS: readonly SoundEvent[] = [
  'move',
  'capture',
  'castle',
  'check',
  'promote',
  'end',
  'illegal',
]
/** At most one sound per this many milliseconds. */
export const SOUND_GAP_MS = 80

/**
 * The one sound for a move. Priority: end > check > promote > capture > castle > move.
 * `flags` are chess.js move flags (c capture, e en passant, p promotion, k/q castling);
 * without them the SAN alone decides. `gameOver` marks the final position of a
 * finished game, which also covers resignations and agreed draws.
 */
export function soundFor(
  move: { san: string; flags?: string; terminal?: Ply['terminal'] },
  gameOver?: boolean,
): SoundEvent {
  const { san, flags = '' } = move
  if (gameOver || move.terminal || san.includes('#')) return 'end'
  if (san.includes('+')) return 'check'
  if (flags.includes('p') || san.includes('=')) return 'promote'
  if (/[ce]/.test(flags) || san.includes('x')) return 'capture'
  if (/[kq]/.test(flags) || san.startsWith('O-O')) return 'castle'
  return 'move'
}

export type SoundStatus = 'played' | 'muted' | 'dropped'

/**
 * Throttle: a request plays at once unless a sound started less than `gap` ms
 * ago. Then it waits for the end of the gap, and a newer request replaces it
 * (the replaced one is reported as dropped). A burst of steps therefore plays
 * its first and its latest sound, never more than one per gap.
 */
export function soundGate(
  emit: (event: SoundEvent, status: 'played' | 'dropped') => void,
  gap = SOUND_GAP_MS,
  now: () => number = () => performance.now(),
  later: (fn: () => void, ms: number) => unknown = setTimeout,
  cancel: (timer: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
) {
  let last = -Infinity
  let pending: SoundEvent | undefined
  let timer: unknown
  function request(event: SoundEvent) {
    if (pending !== undefined) {
      emit(pending, 'dropped')
      pending = event
      return
    }
    const t = now()
    if (t - last >= gap) {
      last = t
      emit(event, 'played')
      return
    }
    pending = event
    timer = later(
      () => {
        const next = pending!
        pending = undefined
        last = now()
        emit(next, 'played')
      },
      last + gap - t,
    )
  }
  /** Cancel a sound still waiting for its turn; it is reported as dropped. */
  request.clear = () => {
    if (pending === undefined) return
    cancel(timer)
    const dropped = pending
    pending = undefined
    emit(dropped, 'dropped')
  }
  return request
}

type SoundMove = Parameters<typeof soundFor>[0]

/**
 * Sound rules for moving around the review (plan §2.3). The review reports every
 * navigation. One step forward on the same line plays that move, and a move
 * played from the main line opens a trial at its first move and plays too. Any
 * other change of position is a jump: silent, and it cancels a sound still
 * waiting in the throttle, so a move's sound never plays over another position.
 * Reporting the same position again (Right at the end of the game) changes
 * nothing, so a pending sound for that position still plays. `end()` marks the
 * next navigation as the End key, which plays the game end once on arrival at
 * the final position; `quiet()` marks it as silent (the graph).
 */
export function reviewNavigation(
  total: number,
  play: (event: SoundEvent) => void,
  cancel: () => void,
) {
  let line: object | undefined
  let at = -1
  let shown: SoundMove | undefined
  let started = false
  let hint: 'end' | 'quiet' | undefined
  return {
    /** `trial` is the trial-line object (undefined on the main line); `ply` the move shown. */
    navigated(trial: object | undefined, cursor: number, ply: SoundMove | undefined) {
      const before = { line, at, ply: shown }
      const how = hint
      hint = undefined
      line = trial
      at = cursor
      shown = ply
      if (!started) return void (started = true)
      if (trial === before.line && cursor === before.at && ply === before.ply) return
      // The final position of the recorded game: every reviewed game is finished.
      const gameEnd = !trial && cursor === total
      const forward =
        how !== 'quiet' &&
        ply !== undefined &&
        (trial === before.line
          ? cursor === before.at + 1
          : // A move played from the main line starts a fresh trial at its first move.
            trial !== undefined && cursor === 1)
      if (forward) return play(soundFor(ply, gameEnd))
      cancel()
      if (how === 'end' && gameEnd && ply) play('end')
    },
    end() {
      hint = 'end'
    },
    quiet() {
      hint = 'quiet'
    },
  }
}
