import { describe, expect, it, vi } from 'vitest'
import { readFileSync, statSync } from 'node:fs'
import { Chess } from 'chess.js'
import {
  reviewNavigation,
  soundFor,
  soundGate,
  SOUND_EVENTS,
  type SoundEvent,
} from '../src/lib/sound-events'
import { parsePgn } from '../src/lib/pgn'

type SoundMove = { san: string }
// @ts-expect-error The generator is a plain Node script without type declarations.
import { SOUNDS, wav, pcm, RATE } from '../scripts/sounds.mjs'

/** The PCM samples of a WAV file (copied, so the alignment is always right). */
const int16 = (file: Buffer, length: number) =>
  new Int16Array(new Uint8Array(file).buffer, 44, length)

/** Play `moves` (SAN) from `fen` and classify the last one as chess.js reports it. */
function last(moves: string[], fen?: string) {
  const board = new Chess(fen)
  let move
  for (const san of moves) move = board.move(san)
  return soundFor(move!, board.isGameOver())
}

describe('soundFor', () => {
  it('classifies a quiet move', () => {
    expect(last(['e4'])).toBe('move')
    expect(last(['Nf3'])).toBe('move')
  })
  it('classifies captures, including en passant', () => {
    expect(last(['e4', 'd5', 'exd5'])).toBe('capture')
    const ep = new Chess()
    for (const san of ['e4', 'a6', 'e5', 'd5']) ep.move(san)
    const move = ep.move('exd6')
    expect(move.flags).toContain('e')
    expect(soundFor(move)).toBe('capture')
    // From SAN alone (a recorded Ply has no flags).
    expect(soundFor({ san: 'exd6' })).toBe('capture')
  })
  it('classifies castling on both sides', () => {
    const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'
    expect(last(['O-O'], fen)).toBe('castle')
    expect(last(['O-O-O'], fen)).toBe('castle')
    expect(last(['a3', 'O-O'], fen)).toBe('castle')
    expect(last(['a3', 'O-O-O'], fen)).toBe('castle')
    expect(soundFor({ san: 'O-O-O' })).toBe('castle')
  })
  it('lets check win over capture and castling', () => {
    expect(last(['e4', 'f5', 'Qh5+'])).toBe('check')
    // Bxf7+ captures and checks.
    expect(last(['e4', 'e5', 'Bc4', 'Nc6', 'Bxf7+'])).toBe('check')
    // Castling that gives check: the rook lands on f1 facing the king on f8.
    expect(last(['O-O+'], '5k2/8/8/8/8/8/8/4K2R w K - 0 1')).toBe('check')
  })
  it('classifies promotion, with check winning over it', () => {
    expect(last(['a8=Q'], '7k/P7/8/8/8/8/8/K7 w - - 0 1')).toBe('check')
    expect(last(['a8=N'], '7k/P6p/8/8/8/8/8/K7 w - - 0 1')).toBe('promote')
    expect(last(['bxa8=Q'], 'r6k/1P6/7p/8/8/8/8/K7 w - - 0 1')).toBe('check')
    expect(last(['bxa8=B'], 'r6k/1P6/7p/8/8/8/8/K7 w - - 0 1')).toBe('promote')
    expect(soundFor({ san: 'e8=Q' })).toBe('promote')
    expect(soundFor({ san: 'e8=Q+' })).toBe('check')
  })
  it('plays the game end for mate, stalemate, draws and the final position', () => {
    expect(last(['f3', 'e5', 'g4', 'Qh4#'])).toBe('end')
    expect(soundFor({ san: 'Qh4#' })).toBe('end')
    // Stalemate: Qc7 leaves the a8 king without a move.
    expect(last(['Qc7'], 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1')).toBe('end')
    expect(soundFor({ san: 'Kf2', terminal: 'draw' })).toBe('end')
    // A resignation or agreed draw: the last recorded move ends the game.
    expect(soundFor({ san: 'Nf3' }, true)).toBe('end')
    expect(soundFor({ san: 'exd5' }, true)).toBe('end')
  })
  it('classifies every move of a recorded game from its SAN', () => {
    const game = parsePgn(readFileSync('tests/fixtures/blackburne.pgn', 'utf8'))
    const events = game.plies.map((p, i) => soundFor(p, i === game.plies.length - 1))
    expect(events).toEqual([
      'move',
      'move',
      'move',
      'move',
      'move',
      'move',
      'capture',
      'move',
      'capture',
      'capture',
      'move',
      'check',
      'move',
      'end',
    ])
  })
})

/** A throttle on a fake clock, logging [event, status, time]. */
function harness() {
  let time = 0
  const timers: { at: number; fn: () => void }[] = []
  const log: [SoundEvent, string, number][] = []
  const gate = soundGate(
    (event, status) => log.push([event, status, time]),
    80,
    () => time,
    (fn, ms) => timers.push({ at: time + ms, fn }),
    () => timers.splice(0),
  )
  /** Move the clock on, running each timer at its due time. */
  const advance = (ms: number) => {
    const until = time + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      if (!timers.length || timers[0]!.at > until) break
      const timer = timers.shift()!
      time = timer.at
      timer.fn()
    }
    time = until
  }
  return { gate, log, advance }
}

describe('soundGate', () => {
  it('plays spaced requests at once', () => {
    const { gate, log, advance } = harness()
    gate('move')
    advance(100)
    gate('capture')
    expect(log).toEqual([
      ['move', 'played', 0],
      ['capture', 'played', 100],
    ])
  })
  it('coalesces a burst: one sound per 80 ms and the latest wins', () => {
    const { gate, log, advance } = harness()
    gate('move')
    for (const event of ['capture', 'castle', 'move', 'check'] as const) {
      advance(10)
      gate(event)
    }
    expect(log.filter((l) => l[1] === 'played')).toEqual([['move', 'played', 0]])
    advance(40)
    const played = log.filter((l) => l[1] === 'played')
    expect(played).toEqual([
      ['move', 'played', 0],
      ['check', 'played', 80],
    ])
    expect(log.filter((l) => l[1] === 'dropped').map((l) => l[0])).toEqual([
      'capture',
      'castle',
      'move',
    ])
  })
  it('can be cleared: a waiting sound is dropped and never plays', () => {
    const { gate, log, advance } = harness()
    gate('move')
    gate('end')
    gate.clear()
    gate.clear()
    advance(200)
    expect(log).toEqual([
      ['move', 'played', 0],
      ['end', 'dropped', 0],
    ])
    // The gap still counts from the last sound played.
    gate('capture')
    expect(log.at(-1)).toEqual(['capture', 'played', 200])
  })
  it('uses real timers by default', () => {
    vi.useFakeTimers()
    const log: string[] = []
    const gate = soundGate((event, status) => log.push(event + ' ' + status))
    gate('move')
    gate('capture')
    vi.advanceTimersByTime(100)
    expect(log).toEqual(['move played', 'capture played'])
    vi.useRealTimers()
  })
})

describe('reviewNavigation', () => {
  const game = parsePgn(readFileSync('tests/fixtures/blackburne.pgn', 'utf8'))
  const { plies } = game
  /** The review on a fake clock: `go(n)` shows main-line position n, `trial(line, n)` a trial. */
  function review() {
    const h = harness()
    const rules = reviewNavigation(plies.length, h.gate, h.gate.clear)
    const go = (n: number) => rules.navigated(undefined, n, plies[n - 1])
    const trial = (line: { plies: SoundMove[] }, n: number) =>
      rules.navigated(line, n, line.plies[n - 1])
    go(0) // The first report only records where the review starts.
    h.advance(1000)
    return { ...h, rules, go, trial }
  }
  const played = (log: [SoundEvent, string, number][]) =>
    log.filter((l) => l[1] === 'played').map((l) => l[0])

  it('plays a step forward and stays silent on jumps and steps back', () => {
    const { log, advance, go } = review()
    go(1)
    advance(100)
    go(2)
    advance(100)
    go(1)
    advance(100)
    go(0)
    advance(100)
    go(9)
    advance(100)
    expect(log).toEqual([
      ['move', 'played', 1000],
      ['move', 'played', 1100],
    ])
  })
  it('cancels a pending step when the board jumps away within 80 ms', () => {
    const { log, advance, go } = review()
    go(1)
    advance(30)
    go(2) // Waits for the gap.
    advance(20)
    go(0) // Home: the board is no longer on move 2.
    advance(200)
    expect(log).toEqual([
      ['move', 'played', 1000],
      ['move', 'dropped', 1050],
    ])
  })
  it('cancels a pending step on a step back, a graph jump or End', () => {
    const back = review()
    back.go(6) // A jump: silent.
    back.advance(100)
    back.go(7) // 4. Nxe5, a capture
    back.advance(10)
    back.go(8)
    back.advance(10)
    back.go(7) // A step back while 4... Qg5 still waits.
    back.advance(200)
    expect(back.log).toEqual([
      ['capture', 'played', 1100],
      ['move', 'dropped', 1120],
    ])

    const graph = review()
    graph.go(1)
    graph.advance(10)
    graph.go(2)
    graph.rules.quiet()
    graph.go(3) // Even the graph's next point is a jump.
    graph.advance(200)
    expect(played(graph.log)).toEqual(['move'])

    const end = review()
    end.go(1)
    end.advance(10)
    end.go(2)
    end.rules.end()
    end.go(plies.length)
    end.advance(200)
    expect(end.log).toEqual([
      ['move', 'played', 1000],
      ['move', 'dropped', 1010],
      ['end', 'played', 1080],
    ])
  })
  it('keeps the pending sound when the same position is shown again', () => {
    // Holding Right through the end of the game: the last steps arrive within
    // the gap, then Right at the final position reports it again.
    const { log, advance, go, rules } = review()
    go(plies.length - 1)
    advance(100)
    go(plies.length)
    advance(10)
    go(plies.length)
    rules.end()
    go(plies.length) // End when already there adds nothing.
    advance(200)
    expect(log).toEqual([['end', 'played', 1100]])
    const again = review()
    again.go(plies.length - 2)
    again.advance(100)
    again.go(plies.length - 1)
    again.advance(10)
    again.go(plies.length)
    again.advance(10)
    again.go(plies.length)
    again.advance(200)
    expect(played(again.log)).toEqual(['move', 'end'])
  })
  it('plays trial moves, including the first one from the main line', () => {
    const { log, advance, go, trial } = review()
    go(2) // A jump: silent.
    advance(100)
    const line = { plies: [{ san: 'd4' }, { san: 'exd4' }] }
    trial(line, 1)
    advance(100)
    trial(line, 2)
    advance(100)
    trial(line, 1)
    advance(100)
    trial(line, 2)
    advance(100)
    go(2) // Resume: a jump back to the game.
    advance(100)
    expect(played(log)).toEqual(['move', 'capture', 'capture'])
  })
})

describe('bundled sounds', () => {
  it('has one original sound per event, small, unclipped and click-free', () => {
    let total = 0
    for (const event of SOUND_EVENTS) {
      const file = readFileSync('public/sounds/' + event + '.wav')
      total += statSync('public/sounds/' + event + '.wav').size
      expect(file.toString('ascii', 0, 4)).toBe('RIFF')
      expect(file.readUInt32LE(24)).toBe(RATE)
      const samples = int16(file, (file.length - 44) / 2)
      const peak = Math.max(...samples.map(Math.abs))
      expect(peak, event + ' peak').toBeLessThan(32767 * 0.9)
      expect(peak, event + ' level').toBeGreaterThan(32767 * 0.3)
      const mean = samples.reduce((s, v) => s + v, 0) / samples.length
      expect(Math.abs(mean), event + ' DC offset').toBeLessThan(20)
      expect(Math.abs(samples[0]!), event + ' start').toBeLessThanOrEqual(1)
      expect(Math.abs(samples[samples.length - 1]!), event + ' end').toBeLessThanOrEqual(1)
    }
    expect(total).toBeLessThan(150 * 1024)
  })
  it('is reproducible from scripts/sounds.mjs', () => {
    for (const event of SOUND_EVENTS) {
      const file = readFileSync('public/sounds/' + event + '.wav')
      const rendered = (SOUNDS as Record<string, () => Float64Array>)[event]!()
      expect(wav(rendered).length).toBe(file.length)
      const expected = pcm(rendered) as Int16Array
      const samples = int16(file, expected.length)
      // Allow one step of rounding difference between Node versions.
      let worst = 0
      for (let i = 0; i < expected.length; i++)
        worst = Math.max(worst, Math.abs(samples[i]! - expected[i]!))
      expect(worst, event).toBeLessThanOrEqual(1)
    }
  })
})
