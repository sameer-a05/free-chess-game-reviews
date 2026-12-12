import { describe, expect, it } from 'vitest'
import { parsePgn } from '../src/lib/pgn'
import { Variation, sanLine } from '../src/lib/variation'

const game = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0')
const promotion = parsePgn('[SetUp "1"]\n[FEN "8/P7/4k3/8/8/8/8/4K3 w - - 0 47"]\n\n47. a8=Q 1-0')

describe('what-if variation', () => {
  it('branches from an arbitrary position without changing the reviewed game', () => {
    const snapshot = structuredClone(game)
    const line = new Variation(game, 1)
    expect(line.fen).toBe(game.plies[0]!.fenAfter)
    expect(line.plies).toEqual([])
    expect(line.play('c7c5')).toMatchObject({
      ply: 2,
      color: 'b',
      san: 'c5',
      uci: 'c7c5',
      legalMoveCount: 20,
      fenBefore: game.plies[0]!.fenAfter,
      fenAfter: line.fen,
    })
    line.play('g1f3')
    line.seek(0)
    line.play('e7e6')
    expect(line.cursor).toBe(1)
    expect(line.plies.map((move) => move.san)).toEqual(['e6'])
    expect(game).toEqual(snapshot)
  })

  it('clamps the cursor and keeps future moves when retracing the same line', () => {
    const line = new Variation(game, 0)
    line.play('d2d4')
    const second = line.play('d7d5')
    line.seek(-1)
    expect(line.fen).toBe(game.initialFen)
    expect(line.cursor).toBe(0)
    line.play('d2d4')
    line.plies.pop()
    line.seek(20)
    expect(line.cursor).toBe(2)
    expect(line.fen).toBe(second.fenAfter)
    line.seek(1.9)
    expect(line.cursor).toBe(1)
  })

  it('rejects invalid moves before discarding a continuation', () => {
    const line = new Variation(game, 0)
    line.play('d2d4')
    line.seek(0)
    for (const move of ['0000', '--', 'e4', 'e2e4q', 'e7e5', 'a1a8', 'e1e1']) {
      expect(() => line.play(move)).toThrow('Illegal')
    }
    expect(line.cursor).toBe(0)
    expect(line.plies).toHaveLength(1)
    expect(line.fen).toBe(game.initialFen)
  })

  it('preserves castling and en passant rights at the branch root', () => {
    const castle = new Variation(game, game.plies.length)
    expect(castle.play('e1g1').san).toBe('O-O')
    const ep = new Variation(parsePgn('1. e4 a6 2. e5 d5 1-0'), 4)
    const captured = ep.play('e5d6')
    expect(captured.san).toBe('exd6')
    ep.seek(0)
    expect(ep.fen).toContain(' d6 ')
    ep.seek(1)
    expect(ep.fen).toBe(captured.fenAfter)
  })

  it('requires explicit promotion and handles underpromotion draws', () => {
    const line = new Variation(promotion, 0)
    expect(() => line.play('a7a8')).toThrow('Illegal')
    expect(line.play('a7a8n')).toMatchObject({ san: 'a8=N', terminal: 'draw' })
    expect(() => line.play('e6e5')).toThrow('ended')
    line.seek(0)
    expect(line.play('a7a8q').san).toBe('a8=Q')
    expect(line.terminal).toBeUndefined()
  })

  it('can branch where the players chose to continue instead of claiming a draw', () => {
    const continued = parsePgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 1-0')
    const line = new Variation(continued, 8)
    expect(line.terminal).toBeUndefined()
    expect(line.play('d2d4').san).toBe('d4')
    line.seek(0)
    expect(line.play('b1c3').san).toBe('Nc3')
    const fifty = parsePgn('[SetUp "1"]\n[FEN "6kr/8/8/8/8/8/3P4/R3K3 w - - 100 60"]\n\n60. d4 1-0')
    const alternative = new Variation(fifty, 0)
    expect(sanLine(alternative.fen, ['d2d3'])).toEqual(['d3'])
    expect(alternative.play('d2d3').terminal).toBeUndefined()
  })

  it('detects repetition spanning the original game and the new moves', () => {
    const original = parsePgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 e5 1-0')
    const line = new Variation(original, 7)
    expect(line.play('f6g8').terminal).toBe('draw')
    line.seek(0)
    expect(line.terminal).toBeUndefined()
    line.seek(1)
    expect(line.terminal).toBe('draw')
    line.seek(0)
    expect(line.play('e7e5').terminal).toBeUndefined()
  })

  it('stops on checkmate and stalemate, including at an already terminal root', () => {
    const mate = parsePgn('1. f3 e5 2. g4 Qh4# 0-1')
    const line = new Variation(mate, 3)
    expect(line.play('d8h4')).toMatchObject({ san: 'Qh4#', terminal: 'checkmate' })
    expect(() => line.play('a2a3')).toThrow('ended')
    expect(new Variation(mate, 4).terminal).toBe('checkmate')
    const ending = parsePgn('[SetUp "1"]\n[FEN "7k/8/5KQ1/8/8/8/8/8 w - - 0 1"]\n\n1. Qg7# 1-0')
    expect(new Variation(ending, 0).play('g6f7').terminal).toBe('stalemate')
  })

  it.each([-1, 0.5, 7, NaN])('rejects an invalid root %s', (base) => {
    expect(() => new Variation(game, base)).toThrow(RangeError)
  })
})

describe('engine line notation', () => {
  it('shows SAN up to the first illegal or null move', () => {
    expect(sanLine(game.initialFen, ['e2e4', 'e7e5', 'g1f3', 'a8a1', 'b8c6'])).toEqual([
      'e4',
      'e5',
      'Nf3',
    ])
    expect(sanLine(game.initialFen, ['e2e4', '--', 'g1f3'])).toEqual(['e4'])
    expect(sanLine('broken', ['e2e4'])).toEqual([])
    expect(sanLine(promotion.initialFen, ['a7a8r'])).toEqual(['a8=R'])
  })
})
