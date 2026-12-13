import { expect, it } from 'vitest'
import { parsePgn } from '../src/lib/pgn'
import { opening } from '../src/lib/opening'
import { annotate, forDisplay, gradeCounts, type ReviewedPly } from '../src/lib/types'
import { DISPLAY_GRADES } from '../src/lib/classify'

// Keep all evaluations level here to exercise only book continuity and display precedence.
function line(pgn: string) {
  const moves: ReviewedPly[] = []
  for (const ply of parsePgn(pgn + ' 1-0').plies) {
    const pos = { depth: 18, scoreType: 'cp' as const, score: 0, bestMoveUci: ply.uci, pv: [ply.uci] }
    moves.push(annotate(ply, pos, pos, moves.at(-1)))
  }
  return moves
}

it('shows one Book grade and keeps the underlying best move on 1.e4', () => {
  expect(line('1.e4')[0]).toMatchObject({
    displayGrade: 'Book',
    label: 'Best',
    openingName: "B00 · King's Pawn Game",
  })
})

it('matches the Italian Game through an unnamed opening prefix and a transposition', () => {
  const direct = line('1.e4 e5 2.Nf3 Nc6 3.Bc4')
  const alternate = line('1.e4 e5 2.Bc4 Nc6 3.Nf3')
  expect(grades(direct)).toEqual(Array(5).fill('Book'))
  expect(grades(alternate)).toEqual(Array(5).fill('Book'))
  expect(direct[4]!.openingName).toBe('C50 · Italian Game')
  expect(alternate[4]!.openingName).toBe(direct[4]!.openingName)
  expect(alternate[3]!.openingName).toBe(alternate[2]!.openingName)
})

function grades(moves: ReviewedPly[]) {
  return moves.map((move) => move.displayGrade)
}

it('recognizes the Sicilian and book lines beyond eight half-moves', () => {
  expect(opening(parsePgn('1.e4 c5 0-1').plies[1]!)).toContain('Sicilian Defense')
  const moves = line('1.e4 e5 2.Nf3 Nc6 3.Bb5 a6 4.Ba4 Nf6 5.O-O Be7')
  expect(moves[9]).toMatchObject({ displayGrade: 'Book', openingName: 'C84 · Ruy Lopez: Closed' })
})

it('stays out of book after an unlisted reply even when a position transposes back', () => {
  const moves = line('1.d4 h5 2.e4')
  expect(opening(moves[1]!)).toBeUndefined()
  expect(opening(moves[2]!)).toBeDefined()
  expect(grades(moves)).toEqual(['Book', 'Best', 'Best'])
  expect(moves[2]!.openingName).toBeUndefined()
})

it('keeps a named trap in the coach text but exposes the damage and ends the chain', () => {
  const [first, reply] = line('1.e4 e5')
  const costly = forDisplay({ ...first!, label: 'Mistake', bestMoveUci: 'd2d4', winAfter: 39 })
  expect(costly.displayGrade).toBe('Mistake')
  expect(costly.openingName).toContain("King's Pawn Game")
  expect(forDisplay(reply!, costly).displayGrade).toBe('Best')
  expect(forDisplay({ ...costly, winAfter: 40 }).displayGrade).toBe('Book')
  expect(forDisplay({ ...first!, label: 'Forced' }).displayGrade).toBe('Forced')
})

it('keeps 4.Nxe5 out of book in the Blackburne Shilling trap when it loses winning chances', () => {
  const moves = line('1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxe5')
  const mistake = annotate(
    moves[6]!,
    { ...moves[6]!.evalBefore, bestMoveUci: 'f3d4', score: 145 },
    { ...moves[6]!.evalAfter, score: -80 },
    moves[5],
  )
  expect(['Mistake', 'Blunder']).toContain(mistake.displayGrade)
})

it('reconciles each side with exactly ten categories, forced and pending moves', () => {
  const moves = line('1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxe5')
  const partial: ReviewedPly[] = [
    moves[0]!,
    { ...moves[1]!, displayGrade: 'Forced' },
    { ...moves[2]!, displayGrade: 'Miss' },
    moves[3]!,
    moves[4]!,
  ]
  expect(gradeCounts(partial, moves, 'w')).toMatchObject({
    counts: { Book: 2, Miss: 1, Blunder: 0 }, forced: 0, pending: 1,
  })
  expect(gradeCounts(partial, moves, 'b')).toMatchObject({
    counts: { Book: 1, Miss: 0, Best: 0 }, forced: 1, pending: 1,
  })
  for (const color of ['w', 'b'] as const) {
    const { counts, forced, pending } = gradeCounts(partial, moves, color)
    expect(Object.keys(counts)).toEqual(DISPLAY_GRADES)
    expect(Object.values(counts).reduce((sum, n) => sum + n, forced + pending))
      .toBe(moves.filter((m) => m.color === color).length)
  }
})
