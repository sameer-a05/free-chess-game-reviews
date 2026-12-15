import { Chess } from 'chess.js'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import type { Ply } from '../lib/pgn'
import {
  SOUND_EVENTS,
  soundFor,
  soundGate,
  type SoundEvent,
  type SoundStatus,
} from '../lib/sound-events'
import { connectSoundControls, soundSettings } from './sound-settings'

/** Test log (V14 contract §7). `status` says whether the sound was played,
 * suppressed by mute or dropped by the throttle in favour of a newer sound. */
export type SoundLogEntry = { event: SoundEvent; at: number; status: SoundStatus }
declare global {
  var __fcrSounds: SoundLogEntry[] | undefined
}
const LOG_LIMIT = 200

function log(event: SoundEvent, status: SoundStatus) {
  const list = (globalThis.__fcrSounds ??= [])
  list.push({ event, at: Math.round(performance.now()), status })
  if (list.length > LOG_LIMIT) list.splice(0, list.length - LOG_LIMIT)
}

const buffers = new Map<SoundEvent, AudioBuffer>()
let loading: Promise<void> | undefined
let context: AudioContext | undefined

/** Decode every sound once per tab. Decoding uses an offline context, so no
 * AudioContext starts before the first user gesture (autoplay policy). */
export function preloadSounds() {
  if (loading) return loading
  if (typeof OfflineAudioContext === 'undefined') return (loading = Promise.resolve())
  const decoder = new OfflineAudioContext(1, 1, 22050)
  loading = Promise.all(
    SOUND_EVENTS.map(async (name) => {
      try {
        const response = await fetch('/sounds/' + name + '.wav')
        buffers.set(name, await decoder.decodeAudioData(await response.arrayBuffer()))
      } catch {
        // A missing sound stays silent; the review works without it.
      }
    }),
  ).then(() => {})
  return loading
}

function audio() {
  if (!context && typeof AudioContext !== 'undefined')
    context = new AudioContext({ latencyHint: 'interactive' })
  if (context?.state === 'suspended') void context.resume().catch(() => {})
  return context
}

function output(event: SoundEvent) {
  const buffer = buffers.get(event)
  const { volume } = soundSettings()
  if (!buffer || volume <= 0) return
  const ctx = audio()
  if (!ctx) return
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = volume
  source.connect(gain).connect(ctx.destination)
  source.start()
}

const gate = soundGate((event, outcome) => {
  // Mute can switch on while a throttled sound waits for its turn.
  const status: SoundStatus = outcome === 'played' && soundSettings().muted ? 'muted' : outcome
  log(event, status)
  if (status === 'played') output(event)
})

/** Play one event: throttled to one sound per 80 ms, the latest request wins. */
export function playSound(event: SoundEvent) {
  if (soundSettings().muted) return log(event, 'muted')
  gate(event)
}

/** The sound for a move given as a FEN and a UCI move (Practice). */
export function playMoveSound(fen: string, uci: string) {
  try {
    const board = new Chess(fen)
    const move = board.move(uci)
    playSound(soundFor(move, board.isGameOver()))
  } catch {
    // Not a legal move: nothing to play.
  }
}

function keyAt(api: Api, [x, y]: [number, number]): Key | undefined {
  const bounds = api.state.dom.bounds()
  const file = Math.floor((8 * (x - bounds.left)) / bounds.width)
  const rank = Math.floor((8 * (y - bounds.top)) / bounds.height)
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return
  const white = api.state.orientation === 'white'
  return ('abcdefgh'[white ? file : 7 - file]! + (white ? 8 - rank : rank + 1)) as Key
}

/**
 * chessground only accepts legal destinations, so an "illegal move" is a drag of
 * a movable piece released over another square that is not a legal destination.
 * The piece snaps back and the illegal sound plays. Dropping off the board or
 * back on the start square is a cancel and stays silent. Returns an unwatch function.
 */
export function watchIllegalDrops(api: Api) {
  const ended = (e: MouseEvent | TouchEvent) => {
    const drag = api.state.draggable.current
    if (!drag?.started || drag.newPiece) return
    const point: [number, number] = 'clientX' in e ? [e.clientX, e.clientY] : drag.pos
    const dest = keyAt(api, point)
    if (!dest || dest === drag.orig) return
    const { color, dests } = api.state.movable
    if (color !== 'both' && color !== drag.piece.color) return
    if (dests?.get(drag.orig)?.includes(dest)) return
    playSound('illegal')
  }
  // Capture phase: runs before chessground's own document listener clears the drag.
  document.addEventListener('mouseup', ended, true)
  document.addEventListener('touchend', ended, true)
  return () => {
    document.removeEventListener('mouseup', ended, true)
    document.removeEventListener('touchend', ended, true)
  }
}

/**
 * Sounds for the review tab (plan §2.3). review.ts reports every navigation;
 * this decides whether it was a single step forward (play that move's sound) or
 * a jump (silent). `end()` marks the next navigation as the End key, which plays
 * the game-end sound once on arrival at the final position; `quietly(fn)` wraps
 * a callback whose navigation must stay silent (the graph).
 */
export function reviewSounds(total: number) {
  void preloadSounds()
  const disconnect = connectSoundControls()
  // Start or resume audio inside the first gesture (autoplay policy).
  const unlock = () => {
    if (audio()?.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }
  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('keydown', unlock, true)
  let line: object | undefined
  let at = -1
  let started = false
  let hint: 'end' | 'quiet' | undefined
  return {
    /** `trial` is the trial-line object (undefined on the main line). */
    navigated(trial: object | undefined, cursor: number, ply: Ply | undefined) {
      const before = { line, at }
      const how = hint
      hint = undefined
      line = trial
      at = cursor
      if (!started) return void (started = true)
      if (how === 'quiet' || !ply) return
      // The final position of the recorded game: every reviewed game is finished.
      const gameEnd = !trial && cursor === total
      const forward =
        trial === before.line
          ? cursor === before.at + 1
          : // A move played from the main line starts a fresh trial at its first move.
            trial !== undefined && cursor === 1
      if (forward) playSound(soundFor(ply, gameEnd))
      else if (how === 'end' && gameEnd && (before.line || before.at !== total)) playSound('end')
    },
    end() {
      hint = 'end'
    },
    quietly<A extends unknown[]>(fn: (...args: A) => void) {
      return (...args: A) => {
        hint = 'quiet'
        fn(...args)
      }
    },
    destroy() {
      disconnect()
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    },
  }
}
