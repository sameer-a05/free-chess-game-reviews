import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { sacrifices } from '../src/lib/exchange'

function check(fen: string, uci: string) {
  const board = new Chess(fen)
  const legalMoveCount = board.moves().length
  const move = board.move(uci)
  return sacrifices({
    legalMoveCount,
    ply: 1,
    color: move.color,
    fenBefore: fen,
    fenAfter: move.after,
    uci,
    san: move.san,
  })
}

describe('static exchange check', () => {
  it('recognizes a bishop offered for a pawn with check', () => {
    expect(check('4k3/5p2/8/7B/8/8/8/4K3 w - - 0 1', 'h5f7')).toBe(true)
  })
  it('recognizes an undefended sacrifice by Black', () => {
    expect(check('4k3/8/8/8/8/6b1/8/4K3 b - - 0 1', 'g3f2')).toBe(true)
  })
  it('deducts the value already captured', () => {
    expect(check('4k3/5n2/8/6N1/8/8/8/4K3 w - - 0 1', 'g5f7')).toBe(false)
    expect(check('4k3/5q2/8/6N1/8/8/8/4K3 w - - 0 1', 'g5f7')).toBe(false)
  })
  it('allows a defense that restores material and accounts for a second attacker', () => {
    // White plays Nd5. After ...Bxd5 Rxd5 the exchange is even, unless ...Rxd5 follows.
    expect(check('7k/8/4b3/8/8/2N5/8/3R3K w - - 0 1', 'c3d5')).toBe(false)
    expect(check('3r3k/8/4b3/8/8/2N5/8/3R3K w - - 0 1', 'c3d5')).toBe(true)
  })
  it('ignores a capture by an absolutely pinned pawn', () => {
    expect(check('4k3/8/4p3/8/8/2N5/8/4R2K w - - 0 1', 'c3d5')).toBe(false)
  })
  it('includes en passant replies', () => {
    expect(check('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1', 'e2e4')).toBe(true)
  })
  it('credits promotion when a promoted piece is immediately recaptured', () => {
    expect(check('r1k5/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7b8q')).toBe(true)
    expect(check('rk6/1P6/8/8/8/8/8/4K3 w - - 0 1', 'b7a8q')).toBe(false)
  })
})
