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
  request.clear = () => {
    if (pending !== undefined) cancel(timer)
    pending = undefined
  }
  return request
}
