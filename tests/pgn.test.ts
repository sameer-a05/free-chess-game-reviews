import { expect, it } from 'vitest'
import { parsePgn } from '../src/lib/pgn'

it('parses the main line, clock values and Chess.com headers', () => {
  const { headers, initialFen, plies } = parsePgn(`[Event "Live Chess"]
[White "Ada"]
[Black "Grace"]
[WhiteElo "1723"]
[BlackElo "1611"]
[Date "2024.10.02"]
[TimeControl "180+2"]
[Termination "Ada won by resignation"]
[Result "1-0"]

1. e4 {[%clk 0:02:59.9]} e5 {[%clk 0:03:00]} 2. Nf3 (2. Nc3) Nc6 1-0`)
  expect(headers).toMatchObject({
    White: 'Ada',
    Black: 'Grace',
    Result: '1-0',
    WhiteElo: '1723',
    TimeControl: '180+2',
  })
  expect(plies).toHaveLength(4)
  expect(plies[0]).toMatchObject({
    ply: 1,
    fenBefore: initialFen,
    color: 'w',
    clock: '0:02:59.9',
    uci: 'e2e4',
    legalMoveCount: 20,
  })
  expect(plies[1]).toMatchObject({ fenBefore: plies[0]!.fenAfter, color: 'b', clock: '0:03:00' })
  expect(plies.at(-1)).toMatchObject({ ply: 4, san: 'Nc6', uci: 'b8c6' })
  expect(plies.at(-1)?.terminal).toBeUndefined()
})

it('keeps a custom position with Black to move and converts promotion to UCI', () => {
  const fen = '7k/8/8/8/8/8/p7/7K b - - 0 24'
  const { initialFen, plies } = parsePgn(`[SetUp "1"]\n[FEN "${fen}"]\n[Result "0-1"]\n\n24... a1=Q+`)
  expect(initialFen).toBe(fen)
  expect(plies[0]).toMatchObject({ ply: 1, fenBefore: fen, uci: 'a2a1q', color: 'b' })
})

it('recognizes checkmate even if the result is omitted', () => {
  const game = parsePgn('1. f3 e5 2. g4 Qh4#')
  expect(game.plies.at(-1)?.terminal).toBe('checkmate')
  expect(game.headers.Result).toBe('0-1')
})

it('detects threefold repetition from the game history', () => {
  const game = parsePgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2')
  expect(game.plies.at(-1)?.terminal).toBe('draw')
  expect(game.plies.at(-2)?.terminal).toBeUndefined()
})

it('identifies a stalemate', () => {
  const game = parsePgn('[SetUp "1"]\n[FEN "7k/5K2/8/8/6Q1/8/8/8 w - - 0 1"]\n\n1. Qg6 1/2-1/2')
  expect(game.plies.at(-1)?.terminal).toBe('stalemate')
})

it.each([
  '1. e4 e5 *',
  '1.e4',
  '[Result "*"]\n\n1. e4 e5 1-0',
  '1-0',
  '1. f3 e5 2. g4 Qh4# 1-0',
  '1. e5 0-1',
  '1. -- 1-0',
  '[Variant "Chess960"]\n\n1. e4 1-0',
  '[SetUp "1"]\n\n1.e4 1-0',
  '[Result "0-1"]\n\n1. e4 1-0',
])('rejects invalid, unfinished or unsupported PGN %s', (pgn) => {
  expect(() => parsePgn(pgn)).toThrow()
})

it('does not consider a claimable repetition to be a finished game', () => {
  expect(() => parsePgn('1.Nf3 Nf6 2.Ng1 Ng8 3.Nf3 Nf6 4.Ng1 Ng8 *')).toThrow(/finished/)
})
