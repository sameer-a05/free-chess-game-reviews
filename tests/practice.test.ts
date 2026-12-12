import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parsePgn } from '../src/lib/pgn'
import { correct, targets } from '../src/lib/practice'
import type { ReviewedPly } from '../src/lib/types'
import type { Search } from '../src/lib/engine'

const { analyze, dispose } = vi.hoisted(() => ({
  analyze: vi.fn<(fen: string, depth: number) => Promise<Search>>(),
  dispose: vi.fn<() => void>(),
}))
vi.mock('../src/lib/engine', () => ({
  Engine: class {
    analyze = analyze
    dispose = dispose
  },
}))

const game = parsePgn('[White "Alex"]\n[Black "Bob"]\n\n1. e4 e5 2. Nf3 1-0')
const evaluation = { depth: 18, scoreType: 'cp' as const, score: 0, bestMoveUci: 'd2d4', pv: ['d2d4'] }
const white: ReviewedPly = {
  ...game.plies[0]!,
  label: 'Mistake',
  winBefore: 52,
  winAfter: 40,
  moveAccuracy: 58,
  bestMoveUci: 'd2d4',
  bestSan: 'd4',
  evalBefore: evaluation,
  evalAfter: evaluation,
}
const black: ReviewedPly = {
  ...white,
  ...game.plies[1]!,
  label: 'Blunder',
  winAfter: 25,
  bestMoveUci: 'c7c5',
  bestSan: 'c5',
}
const signal = new AbortController().signal

describe('practice mode', () => {
  beforeEach(() => vi.resetAllMocks())

  it('selects only the player’s mistakes and blunders, falling back to both sides', () => {
    const moves: ReviewedPly[] = [white, black, { ...white, ...game.plies[2]!, label: 'Inaccuracy' }]
    expect(targets(game, moves, ' aLeX ')).toEqual([white])
    expect(targets(game, moves, 'bob')).toEqual([black])
    expect(targets(game, moves, 'guest')).toEqual([white, black])
    expect(targets(game, moves, '')).toEqual([white, black])
  })

  it('recognizes the best move, the original mistake and illegal moves without a search', async () => {
    expect(await correct(white, 'd2d4', signal)).toBe(true)
    expect(await correct(white, 'e2e4', signal)).toBe(false)
    expect(await correct(white, 'e2e5', signal)).toBe(false)
    expect(analyze).not.toHaveBeenCalled()
  })

  it.each([
    [white, 'c2c4'],
    [black, 'e7e6'],
  ] as const)(
    'checks $0.color alternatives from the original mover’s perspective',
    async (move, uci) => {
      analyze.mockResolvedValueOnce(evaluation).mockResolvedValueOnce({ ...evaluation, score: 1 })
      expect(await correct(move, uci, signal)).toBe(true) // exactly two percentage points
      expect(await correct(move, uci, signal)).toBe(false) // a slight edge for the opponent
      expect(analyze).toHaveBeenCalledWith(expect.any(String), 18)
      expect(dispose).toHaveBeenCalledTimes(2)
    },
  )

  it('handles checkmate and stalemate directly', async () => {
    const position = { ...white, fenBefore: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1', winBefore: 100 }
    expect(await correct(position, 'g6g7', signal)).toBe(true)
    expect(await correct(position, 'g6f7', signal)).toBe(false)
    expect(await correct({ ...position, winBefore: 51 }, 'g6f7', signal)).toBe(true)
    expect(analyze).not.toHaveBeenCalled()
  })

  it('terminates a pending search on cancellation and prevents a late result', async () => {
    const controller = new AbortController()
    analyze.mockResolvedValueOnce(evaluation)
    const result = correct(white, 'c2c4', controller.signal)
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    await expect(correct(white, 'd2d4', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('releases the worker after a failed search', async () => {
    analyze.mockRejectedValueOnce(new Error('timeout'))
    await expect(correct(white, 'c2c4', signal)).rejects.toThrow('timeout')
    expect(dispose).toHaveBeenCalledOnce()
  })
})
