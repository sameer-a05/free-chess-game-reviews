import { describe, expect, it, vi } from 'vitest'
import { lossInPawns } from '../../src/trainer/play'
import { loadPacks } from '../../src/trainer/lib'
import { memoryStorage } from './logic-fixture'
import { parsePgn } from '../../src/lib/pgn'
import { reportFor, type Game } from '../../src/trainer/games/report'
import { matchGame } from '../../src/trainer/games'
import { extend, suggest, type Check } from '../../src/trainer/games/suggest'
import { OWNER, chesscomGame, packs, vienna } from './games-fixtures'

const game = (id: string, moves: string[]): Game => ({ id, color: 'w', moves })
const french = reportFor(
  [
    game('1', ['e2e4', 'e7e6', 'd2d4', 'd7d5']),
    game('2', ['e2e4', 'e7e6', 'd2d4']),
    game('3', ['e2e4', 'e7e6', 'g1f3']),
  ],
  packs,
).gaps[0]!

describe('Add a line', () => {
  it.each(['w', 'b'] as const)('enforces the half-pawn cutoff before rounding for %s', async (color) => {
    const before = color === 'w' ? 30 : -30
    const checkAt = (after: number): Check => async () => ({ loss: lossInPawns(color, before, after), best: 'Nc3' })
    const signal = new AbortController().signal
    expect((await suggest(french, checkAt(color === 'w' ? -20 : 20), signal)).source).toBe('games')
    expect((await suggest(french, checkAt(color === 'w' ? -21 : 21), signal)).source).toBe('engine')
  })

  it('keeps the owner’s usual move when Stockfish rates it within half a pawn', async () => {
    const check = vi.fn<Check>(async () => ({ loss: 0.2, best: 'd4' }))
    const pick = await suggest(french, check, new AbortController().signal)
    expect(pick).toEqual({ uci: 'd2d4', san: 'd4', loss: 0.2, source: 'games' })
    expect(check).toHaveBeenCalledWith('rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd2d4', expect.anything())
  })

  it('falls back to the engine’s move when the usual move is too weak', async () => {
    const pick = await suggest(french, async () => ({ loss: 0.9, best: 'd4' }), new AbortController().signal)
    expect(pick).toEqual({ uci: 'd2d4', san: 'd4', loss: 0, source: 'engine' })
    const none = { ...french, replies: {} }
    expect(await suggest(none, async () => ({ loss: 0, best: 'Nc3' }), new AbortController().signal)).toMatchObject({
      san: 'Nc3',
      source: 'engine',
    })
  })

  it('explains, without asking the engine, when the uncovered reply leaves no move', async () => {
    const check = vi.fn<Check>(async () => ({ loss: 0, best: 'e4' }))
    const mate = { ...french, path: ['f2f3', 'e7e5', 'g2g4'], played: { ...french.played, uci: 'd8h4', san: 'Qh4#' }, replies: {} }
    await expect(suggest(mate, check, new AbortController().signal)).rejects.toThrow('This reply is checkmate, so there is no move to add.')
    expect(check).not.toHaveBeenCalled()
  })

  it('adds the reply and the owner move to the overlay in one write', async () => {
    const { data, local } = memoryStorage()
    vi.stubGlobal('navigator', {})
    const [base] = await loadPacks([vienna])
    const result = await extend(base!, ['e2e4'], ['e7e6', 'd2d4'])
    expect(result.path).toEqual(['e2e4', 'e7e6', 'd2d4'])
    expect(local.set).toHaveBeenCalledTimes(1)
    expect(Object.keys(data)).toEqual(['trainer.overlay.v1.vienna-game'])
    const after = result.pack.nodes[Object.keys(result.pack.nodes).find((k) => k.startsWith('rnbqkbnr/pppp1ppp/4p3/8/4P3/8'))!]
    expect(after?.moves.map((m) => [m.san, !!m.inactive])).toEqual([['d4', false]])
    expect(vienna.nodes[Object.keys(vienna.nodes)[1]!]!.moves.some((m) => m.san === 'e6')).toBe(false)
    vi.unstubAllGlobals()
  })
})

describe('review page match', () => {
  it('names the pack and the move for a Chess.com archive game', () => {
    const record = chesscomGame(201, 'e4 e5 Nc3 Nf6 f4 d5 Bc4 dxe4', 'w')
    expect(matchGame(parsePgn(record.pgn), OWNER.toUpperCase(), packs)).toEqual({
      title: 'Vienna Game',
      message: 'You left your repertoire on move 4 (played 4.Bc4, your line is 4.fxe5).',
      pack: vienna,
      path: ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5'],
    })
    const other = chesscomGame(202, 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Bg4', 'w')
    expect(matchGame(parsePgn(other.pgn), OWNER, packs)).toMatchObject({
      message: 'Your opponent left your repertoire on move 5 (played 5...Bg4).',
      path: ['e2e4', 'e7e5', 'b1c3', 'g8f6', 'f2f4', 'd7d5', 'f4e5', 'f6e4', 'g1f3'],
    })
    const short = chesscomGame(203, 'e4 e5 Nc3 Nf6 f4', 'w')
    expect(matchGame(parsePgn(short.pgn), OWNER, packs)).toMatchObject({
      message: 'The game stayed in your repertoire until it ended on move 3.',
      path: ['e2e4', 'e7e5', 'b1c3', 'g8f6'],
    })
  })
})
