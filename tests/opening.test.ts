import { expect, it } from 'vitest'
import { parsePgn } from '../src/lib/pgn'
import { opening } from '../src/lib/opening'
import { BOOK_PLIES } from '../src/lib/config'
it('looks up an ECO position by legal state, including a transposition', () => {
  const game = parsePgn('1.e4 e5 2.Nf3 Nc6 3.Bc4 1-0')
  const alternate = parsePgn('1.e4 e5 2.Bc4 Nc6 3.Nf3 1-0')
  expect(opening(game.plies[4]!)).toBe('C50 · Italian Game')
  expect(opening(alternate.plies[4]!)).toBe(opening(game.plies[4]!))
  expect(opening({ ...game.plies[4]!, ply: BOOK_PLIES + 1 })).toBeUndefined()
})
it('recognizes the Sicilian', () => {
  expect(opening(parsePgn('1.e4 c5 0-1').plies[1]!)).toContain('Sicilian Defense')
})
