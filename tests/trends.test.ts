import { describe, expect, it } from 'vitest'
import { parsePgn } from '../src/lib/pgn'
import { summarize, trends } from '../src/lib/trends'
import { annotate, type Review } from '../src/lib/types'

const game = parsePgn('[White "Alex"]\n[Black "Lou"]\n\n1. e4 e5 1-0')
const position = { depth: 18, scoreType: 'cp' as const, score: 10, bestMoveUci: 'd2d4', pv: ['d2d4'] }
const white = {
  ...annotate(game.plies[0]!, position, position),
  label: 'Blunder' as const,
  note: 'Missed win',
}
const black = {
  ...annotate(game.plies[1]!, { ...position, bestMoveUci: 'c7c5' }, position),
  label: 'Blunder' as const,
}
const review: Review = {
  ...game,
  plies: [white, black],
  depth: 18,
  timeClass: 'blitz',
  accuracy: { white: 90, black: 60 },
}

describe('local review trends', () => {
  it('filters summaries by matching player on either side and skips unrelated games', () => {
    const second = {
      ...review,
      headers: { White: 'Guest', Black: 'Alex' },
      accuracy: { white: 10, black: 85.1 },
    }
    const data = trends([review, second, { ...review, headers: {} }], ' aLeX ')
    expect(data.games).toBe(2)
    expect(data.classes).toEqual([{ name: 'Blitz', accuracy: 87.6, count: 2 }])
    expect(data.phases.Opening).toBe(2)
    expect(data.types).toEqual({ 'Missed win': 1, Other: 1 })
    expect(trends([review], 'nobody').games).toBe(0)
  })

  it('uses both sides if unnamed, counts games once and reuses stored summaries', () => {
    const cached = { ...review, summary: summarize(review), plies: [] }
    const result = trends([cached, { ...review, timeClass: 'bullet', plies: [white] }], '')
    expect(result.games).toBe(2)
    expect(result.classes).toEqual([
      { name: 'Blitz', accuracy: 75, count: 1 },
      { name: 'Bullet', accuracy: 90, count: 1 },
    ])
    expect(result.types).toEqual({ 'Missed win': 2, Other: 1 })
  })

  it.each([
    ['60+1', 'Bullet'],
    ['100+2', 'Blitz'],
    ['300', 'Blitz'],
    ['400+5', 'Rapid'],
    ['600', 'Rapid'],
    ['1/86400', 'Daily'],
    ['?', 'Unknown'],
  ])('estimates %s as %s', (clock, name) => {
    expect(
      summarize({ ...review, timeClass: undefined, headers: { TimeControl: clock } }).timeClass,
    ).toBe(name)
  })

  it('uses the position before the move for phase and counts only blunders', () => {
    const result = trends(
      [
        {
          ...review,
          plies: [
            { ...white, fenBefore: white.fenBefore.replace(/1$/, '10') },
            { ...white, fenBefore: white.fenBefore.replace(/1$/, '11') },
            { ...white, fenBefore: '3k4/8/8/8/8/8/4P3/3K4 w - - 0 35' },
            { ...black, label: 'Mistake' },
          ],
        },
      ],
      '',
    )
    expect(result.phases).toEqual({ Opening: 1, Middlegame: 1, Endgame: 1 })
    expect(result.types).toEqual({ 'Missed win': 3 })
  })

  it('prefers decisive mate patterns over missed wins and detects material loss', () => {
    const mate = { ...position, scoreType: 'mate' as const, score: 2 }
    const result = trends(
      [
        {
          ...review,
          plies: [
            { ...white, evalBefore: mate, winBefore: 100 },
            { ...black, evalAfter: mate, winAfter: 0 },
            { ...black, fenBefore: '4k3/8/8/8/8/6b1/8/4K3 b - - 0 1', uci: 'g3f2' },
            { ...black, bestSan: 'Qxe4' },
          ],
        },
      ],
      '',
    )
    expect(result.types).toEqual({
      'Missed mate': 1,
      'Allows mate': 1,
      'Hanging material': 1,
      'Missed capture': 1,
    })
  })
})
