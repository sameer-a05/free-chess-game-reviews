import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { parsePgn } from '../../src/lib/pgn'
import type { Color, Pack } from '../../src/trainer/types'
import { gameFor, matchGame, reportFor } from '../../src/trainer/games/report'

function example(name: string, color: Color, ...paths: string[]): Pack {
  const pack: Pack = { color, name, id: name, nodes: {} }
  const position = (board: Chess) => board.fen().split(' ').slice(0, 4).join(' ')
  for (const path of paths) {
    const board = new Chess()
    for (const san of path.split(' ')) {
      const node = pack.nodes[position(board)] ??= { moves: [] }
      const uci = board.move(san).lan
      const next = position(board)
      if (!node.moves.some(e => e.uci === uci))
        node.moves.push({ san, uci, next, tag: 'main', weight: 1 })
      pack.nodes[next] ??= { moves: [] }
    }
  }
  return pack
}
const vienna = example('Vienna', 'w', 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 Qe2 Nxc3 dxc3')
const alapin = example('Alapin', 'w', 'e4 c5 c3 d5 exd5 Qxd5 d4')
const kid = example('King’s Indian', 'b', 'd4 Nf6 Nf3 g6 c4 Bg7 Nc3 d6 e4 O-O Be2 e5', 'Nf3 Nf6 d4 g6')
const packs = [alapin, vienna, kid]

function pgn(moves: string, color: Color = 'w') {
  return parsePgn('[White "' + (color === 'w' ? 'Owner' : 'Rival') + '"]\n[Black "' +
    (color === 'b' ? 'Owner' : 'Rival') + '"]\n\n' + moves + ' 1-0')
}
const game = (id: string, moves: string, color: Color = 'w') => gameFor(pgn(moves, color), 'OWNER', id)!

describe('Practice this line', () => {
  it('opens the active owner decision, resolving the common e4 prefix by reply', () => {
    const record = pgn('1.e4 e5 2.Nc3 Nf6 3.Bc4')
    expect(matchGame(record, ' owner ', packs)).toMatchObject({
      title: 'Vienna',
      message: 'You left your repertoire on move 3 (played 3.Bc4, your line is 3.f4).',
      path: ['e2e4', 'e7e5', 'b1c3', 'g8f6'],
    })
    expect(matchGame(record, '', packs)).toBeUndefined()
    expect(matchGame(record, 'spectator', packs)).toBeUndefined()
    expect(matchGame(pgn('1.e4 e6'), 'Owner', packs)).toBeUndefined()
    expect(matchGame(pgn('1.d4'), 'Owner', packs)).toBeUndefined()
  })

  it('uses Black move numbers and drops the last played move at a leaf', () => {
    expect(matchGame(pgn('1.d4 Nf6 2.Nf3 e6', 'b'), 'Owner', packs)).toMatchObject({
      message: 'You left your repertoire on move 2 (played 2...e6, your line is 2...g6).',
      path: ['d2d4', 'g8f6', 'g1f3'],
    })
    const end = matchGame(pgn('1.e4 c5 2.c3 d5 3.exd5 Qxd5 4.d4', 'w'), 'Owner', packs)
    expect(end?.path).toHaveLength(6)
    expect(end?.message).toBe('You followed your repertoire to the end of the line on move 4.')
  })

  it('detects an opponent deviation, even one that later transposes', () => {
    const result = matchGame(pgn('1.d4 Nf6 2.c4 g6 3.Nf3', 'b'), 'Owner', packs)
    expect(result?.message).toBe('Your opponent left your repertoire on move 2 (played 2.c4).')
    expect(result?.path).toEqual(['d2d4', 'g8f6'])
  })
})

describe('Finished game report', () => {
  it('uses each game once, separates sides and counts exactly six full moves as covered', () => {
    const complete = '1.e4 e5 2.Nc3 Nf6 3.f4 d5 4.fxe5 Nxe4 5.Nf3 Be7 6.Qe2 Nxc3'
    const games = [
      game('1', complete), game('1', complete), game('2', complete.split(' Nxc3')[0]!),
      game('3', complete + ' 7.bxc3'), game('4', '1.d4 Nf6 2.Nf3 g6 3.c4 Bg7 4.Nc3 d6 5.e4 O-O 6.Be2 e5', 'b'),
      game('5', '1.d4 d5', 'b'),
    ]
    const report = reportFor(games, packs)
    // Game 2 ended in book before move 6, which still counts as staying in the repertoire.
    expect(report.coverage).toEqual({
      w: { total: 3, covered: 3, early: 0, outside: 0 },
      b: { total: 2, covered: 1, early: 1, outside: 0 },
    })
    expect(report.owner).toHaveLength(2)
    expect(report.due.map(({ uci, id }) => [uci, id])).toEqual([['d2c3', '3'], ['g8f6', '5']])
  })

  it('ranks missing first replies separately and ignores play beyond a genuine leaf', () => {
    const report = reportFor([
      game('1', '1.e4 d5'), game('2', '1.e4 e6'), game('3', '1.e4 e6 2.d4'),
      game('4', '1.e4 c5 2.c3 Nf6'), game('5', '1.e4 c5 2.c3 d5 3.exd5 Qxd5 4.d4 cxd4'),
      game('6', '1.c4', 'b'),
    ], packs)
    expect(report.gaps.map(d => [d.played.san, d.count])).toEqual([['e6', 2], ['d5', 1], ['c4', 1]])
    expect(report.gaps[0]?.replies).toEqual({ d2d4: 1 })
    expect(report.coverage).toEqual({
      w: { total: 5, covered: 1, early: 1, outside: 3 },
      b: { total: 1, covered: 0, early: 0, outside: 1 },
    })
    expect(report.opponents.map(d => d.played.san)).toEqual(['Nf6'])
    expect(report.due).toHaveLength(0)
  })

  it('merges transposed departures and respects edited and disabled moves', () => {
    const report = reportFor([game('1', '1.Nf3 Nf6 2.d4 g6 3.e3', 'b'),
      game('2', '1.d4 Nf6 2.Nf3 g6 3.e3', 'b')], packs)
    expect(report.opponents.map(d => d.count)).toEqual([2])
    const changed = example('Personal', 'w', 'e4 c5 c3', 'e4 c5 Nf3', 'e4 e5')
    const choice = Object.values(changed.nodes).find(n => n.moves[0]?.san === 'c3')!
    choice.moves[0]!.inactive = true
    Object.values(changed.nodes).find(n => n.moves[0]?.san === 'c5')!.moves[1]!.disabled = true
    const updated = reportFor([game('1', '1.e4 c5 2.c3'), game('2', '1.e4 e5')], [changed])
    expect(updated.owner[0]?.expected?.san).toBe('Nf3')
    expect(updated.gaps[0]?.played.san).toBe('e5')
  })
})
