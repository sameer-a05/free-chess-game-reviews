import { Chess, DEFAULT_POSITION } from 'chess.js'
import { describe, expect, test } from 'vitest'
import { describeMove } from '../src/lib/tactics'

const queen = '5k2/7Q/3p4/p3P1p1/1P2Pq2/6P1/6r1/7K w - - 0 41'

describe('local explanations', () => {
  test('41.Qh6+ illustrates the check and undefended pawn, never the played move or reply', () => {
    const explanation = describeMove(queen, 'h7h6')!
    expect(explanation.arrows).toEqual(['h6f8', 'h6d6'])
    expect(explanation.text).toBe(
      'The queen checks the king and attacks the pawn on d6 at the same time.',
    )
  })
  test('a blocker on f6 prevents the d6 arrow', () => {
    const blocked = queen.replace('3p4', '3p1P2')
    const explanation = describeMove(blocked, 'h7h6')!
    expect(explanation.arrows).toEqual(['h6f8'])
    expect(explanation.text).not.toMatch(/pawn|fork|d6/)
  })
  test('a real pin points to the pinned piece without crossing it', () => {
    const idea = describeMove('4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', 'f1b5')!
    expect(idea.arrows).toEqual(['b5c6'])
    expect(idea.text).toContain('pins the knight')
  })
  test('a pinned attacker cannot take a queen off the pin line', () => {
    const idea = describeMove('4rk2/8/8/8/8/7q/4R3/4K3 w - - 0 1', 'e2e3')!
    expect(idea.arrows).not.toContain('e3h3')
    expect(idea.text).not.toContain('queen')
  })
  test('a knight can fork two pieces without checking', () => {
    const idea = describeMove('1r1q3k/8/8/4N3/8/8/8/K7 w - - 0 1', 'e5c6')!
    expect(idea.arrows).toEqual(['c6d8', 'c6b8'])
    expect(idea.text).toContain('forks')
  })
  test('a revealed check is not an attack by the moved piece', () => {
    const idea = describeMove('4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1', 'e2d3')!
    expect(idea.text).toContain('uncovers a check')
    expect(idea.arrows).toEqual([])
  })
  test('6...Be7 clears a safe kingside castle', () => {
    const idea = describeMove('4kb1r/8/8/8/8/8/8/4K3 b k - 0 6', 'f8e7')!
    expect(idea.arrows).toEqual(['e8g8'])
    expect(idea.text).toContain('kingside castling')
  })
  test.each([
    '4kb1r/8/8/8/8/8/8/4K3 b - - 0 6',
    '4kb1r/8/8/8/8/8/8/4KR2 b k - 0 6',
    '4kbnr/8/8/8/8/8/8/4K3 b k - 0 6',
  ])('no castling arrow without rights, a safe path and empty squares', (fen) => {
    expect(describeMove(fen, 'f8e7')!.arrows).toEqual([])
  })
  test('the Blackburne alternative and the reply belong to different boards', () => {
    const board = new Chess()
    board.loadPgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 *')
    expect(describeMove(board.fen(), 'c4f7')?.move.san).toBe('Bxf7+')
    expect(describeMove(board.fen(), 'g5g2')).toBeUndefined()
    board.move('Nxf7')
    expect(describeMove(board.fen(), 'g5g2')?.target).toBe('rook on h1')
    expect(describeMove(board.fen(), 'c4f7')).toBeUndefined()
  })
  test('a quiet move has no automatic attack or fork', () => {
    const quiet = describeMove(DEFAULT_POSITION, 'a2a3')!
    expect(quiet.arrows).toEqual([])
    expect(quiet.text).not.toContain('fork')
    expect(describeMove(DEFAULT_POSITION, 'e2e4')?.text).toContain('bishop and queen')
  })
  test('suggestions must be legal coordinate moves, including promotions', () => {
    expect(describeMove(DEFAULT_POSITION, 'e2e6')).toBeUndefined()
    expect(describeMove(DEFAULT_POSITION, 'e4')).toBeUndefined()
    expect(describeMove(DEFAULT_POSITION, 'e2e4q')).toBeUndefined()
    const promotion = describeMove('7k/P7/8/8/8/8/8/6K1 w - - 0 1', 'a7a8q')!
    expect(promotion.text).toContain('queen')
    expect(promotion.arrows).toEqual(['a8h8'])
  })
})
