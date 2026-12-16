import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import {
  assemble,
  gamePositions,
  itemProblems,
  parseGame,
  pickEndgames,
  pickPuzzles,
  PUZZLE_RULES,
  quietVerdict,
  stableBest,
  tablebaseItem,
  type Candidate,
  type TablebaseResponse,
} from './accuracy/build/select.mjs'

// The accuracy fixture's build rules, on small hand-made samples (the real source
// files are large downloads that stay out of Git). The rows and games below are
// made up for the tests; only their format follows the Lichess files.

const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags'
const row = (id: string, fen: string, moves: string, rating: number, themes: string, deviation = 75, popularity = 95, plays = 1000) =>
  [id, fen, moves, rating, deviation, popularity, plays, themes, 'https://lichess.org/abcdefgh#10', ''].join(',')
const SCHOLAR = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3'
const BLACKBURNE = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
const BACK_RANK = '6k1/5ppp/8/8/8/8/1R6/R5K1 b - - 0 1'

describe('pickPuzzles', () => {
  const csv = [
    HEADER,
    row('aaaaa', SCHOLAR, 'g8f6 h5f7', 900, 'mate mateIn1 oneMove opening'),
    row('bbbbb', BLACKBURNE, 'f3e5 d8g5 e5f7 g5g2 h1f1 g2e4 c4e2 d4f3', 1400, 'advantage fork opening long'),
    row('ccccc', BACK_RANK, 'g8h8 a1a8', 1000, 'mate mateIn1 oneMove endgame backRankMate'),
    row('ddddd', BLACKBURNE, 'f3e5 d8g5', 2900, 'advantage'), // above the top band
    row('eeeee', BLACKBURNE, 'f3e5 d8g5', 1500, 'advantage', 120), // rating too uncertain
    row('fffff', BLACKBURNE, 'e1e3 d8g5', 1500, 'advantage'), // illegal first move
    'ggggg,' + SCHOLAR + ',g8f6 h5f7,950,75,95,1000,mate mateIn1', // cut off by the truncated download
  ].join('\n')

  it('answers from the solver position, after the opponent move, and records where it came from', () => {
    const { items, skipped } = pickPuzzles(csv)
    expect(items.map((p) => p.id)).toEqual(['puzzle-aaaaa', 'puzzle-ccccc', 'puzzle-bbbbb'])
    const fork = items.find((p) => p.id === 'puzzle-bbbbb')!
    expect(fork.answers).toEqual(['d8g5'])
    expect(fork.prev).toEqual({ fen: BLACKBURNE, uci: 'f3e5' })
    expect(new Chess(fork.fen).turn()).toBe('b')
    expect(fork.rating).toBe(1400)
    expect(fork.source).toContain('https://lichess.org/training/bbbbb')
    expect(skipped).toEqual({ malformed: 1, illegal: 1, filtered: 1 })
    for (const item of items) expect(itemProblems(item), item.id).toEqual([])
  })

  it('accepts every checkmate in a mate-in-one, as Lichess does', () => {
    const { items } = pickPuzzles(csv)
    expect(items.find((p) => p.id === 'puzzle-aaaaa')!.answers).toEqual(['h5f7'])
    expect(items.find((p) => p.id === 'puzzle-ccccc')!.answers.sort()).toEqual(['a1a8', 'b2b8'])
  })

  it('fills each rating band up to its quota and caps mate puzzles per band', () => {
    const { items, perBand } = pickPuzzles(csv, { ...PUZZLE_RULES, perBand: 1, maxMatesPerBand: 1 })
    // 900 and 1000 share the 800-1049 band: only the first is kept.
    expect(items.map((p) => p.id)).toEqual(['puzzle-aaaaa', 'puzzle-bbbbb'])
    expect(perBand.slice(0, 3)).toEqual([1, 0, 1])
  })
})

// A made-up but legal game that reaches seven pieces at ply 78, with Lichess-style
// clock comments.
const ENDGAME_SANS =
  'f3 b6 Nc3 h6 f4 c5 Kf2 Nc6 a4 f5 Kf3 c4 Kf2 g5 fxg5 hxg5 Kg3 Rxh2 Kxh2 a6 g4 f4 Ra3 Na7 Rb3 f3 Nxf3 cxb3 Nxg5 bxc2 Qxc2 Nf6 Nh7 Nxh7 Qxh7 Qc7+ Kg1 Qxc3 Qf5 Qd4+ e3 Qxg4+ Qxg4 d6 Bxa6 Bxa6 Qg2 e5 Qf2 Nc8 Qxf8+ Kxf8 b4 Ra7 d4 Be2 dxe5 Ke7 b5 Bxb5 exd6+ Kxd6 axb5 Rb7 Rh3 Ne7 Rh2 Kc7 Rd2 Nc8 Kg2 Ra7 Rd8 Kxd8 Kg1 Ra5 Kg2 Rxb5 Kf1 Re5 Kg2 Rxe3 Bd2 Re1 Bxe1'.split(' ')

function pgn(sans: string[], tags: Record<string, string>, result = '*') {
  const head = Object.entries({ Event: 'Rated Blitz game', ...tags, Result: result })
    .map(([k, v]) => `[${k} "${v}"]`)
    .join('\n')
  const moves = sans.map((san, i) => (i % 2 ? `${Math.floor(i / 2) + 1}... ` : `${i / 2 + 1}. `) + san + ' { [%clk 0:02:59] }').join(' ')
  return head + '\n\n' + moves + ' ' + result + '\n\n'
}

function benchmarkSans(name: string) {
  const game = new Chess()
  game.loadPgn(readFileSync(`tests/fixtures/benchmark/${name}.pgn`, 'utf8'))
  return game.history()
}

describe('gamePositions', () => {
  const strong = { WhiteElo: '1900', BlackElo: '2010', TimeControl: '180+2' }

  it('reads tags and moves, drops comments, and rejects a game cut off before its result', () => {
    const text = pgn(['e4', 'e5', 'Nf3'], { Site: 'https://lichess.org/x1' }, '1-0')
    expect(parseGame(text)).toEqual({ tags: expect.objectContaining({ Site: 'https://lichess.org/x1', Result: '1-0' }), sans: ['e4', 'e5', 'Nf3'] })
    expect(parseGame(text.slice(0, text.indexOf(' 1-0')))).toBeUndefined()
  })

  it('takes one quiet middlegame position per strong game, between plies 27 and 56', () => {
    const sans = benchmarkSans('80')
    const text = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((id) => pgn(sans, { Site: 'https://lichess.org/' + id, ...strong }, '1-0')).join('')
    const { quiet, endgames } = gamePositions(text)
    expect(endgames).toEqual([])
    expect(quiet.length).toBeGreaterThan(0)
    for (const c of quiet) {
      const ply = Number(c.id.split('-').pop())
      expect(ply).toBeGreaterThanOrEqual(27)
      expect(ply).toBeLessThanOrEqual(56)
      const before = new Chess(c.prev.fen)
      const move = before.move(c.prev.uci)
      expect(before.fen()).toBe(c.fen)
      expect(move.captured).toBeUndefined()
      expect(before.inCheck()).toBe(false)
      expect(new Chess(c.fen).moves({ verbose: true }).map((m) => m.lan)).toContain(c.next)
      expect(c.source).toBe('https://lichess.org/' + c.id.split('-')[1] + '#' + ply)
    }
  })

  it('skips weaker, faster, short and cut-off games for the quiet sample', () => {
    const sans = benchmarkSans('80')
    const text = [
      pgn(sans, { Site: 'https://lichess.org/w1', ...strong, BlackElo: '1700' }, '1-0'),
      pgn(sans, { Site: 'https://lichess.org/w2', ...strong, TimeControl: '60+0' }, '1-0'),
      pgn(benchmarkSans('40'), { Site: 'https://lichess.org/w3', ...strong }, '1-0'),
      pgn(sans, { Site: 'https://lichess.org/w4', ...strong }, '1-0').slice(0, 900),
    ].join('')
    const { quiet, skipped } = gamePositions(text)
    expect(quiet).toEqual([])
    expect(skipped.incomplete).toBe(1)
    expect(skipped.filtered).toBe(1)
  })

  it('takes an endgame position shortly after the game first has seven pieces or fewer', () => {
    const text = pgn(ENDGAME_SANS, { Site: 'https://lichess.org/e1', WhiteElo: '1500', BlackElo: '1600', TimeControl: '300+0' }, '0-1')
    const { quiet, endgames } = gamePositions(text)
    expect(quiet).toEqual([])
    expect(endgames).toHaveLength(1)
    const [c] = endgames
    const ply = Number(c!.id.split('-').pop())
    expect(ply).toBeGreaterThanOrEqual(78)
    expect(ply).toBeLessThanOrEqual(81)
    expect(c!.fen.split(' ')[0]!.replace(/[^a-zA-Z]/g, '').length).toBeLessThanOrEqual(7)
    expect(c!.fen.split(' ')[2]).toBe('-')
  })
})

describe('tablebase answers', () => {
  const candidate: Candidate = {
    id: 'game-e1-80',
    elo: 1500,
    fen: '8/8/8/8/8/8/8/8 w - - 0 1',
    prev: { fen: '', uci: '' },
    source: 'https://lichess.org/e1#80',
  }
  const tb = (category: string, moves: [string, string][]): TablebaseResponse => ({
    category,
    moves: moves.map(([uci, category]) => ({ uci, category })),
  })

  it('keeps every move that holds the best outcome, read from the other side', () => {
    const win = tb('win', [['a1a2', 'loss'], ['a1b1', 'draw'], ['a1b2', 'win'], ['a1a3', 'win']])
    expect(tablebaseItem(candidate, win).item).toMatchObject({ id: 'endgame-e1-80', answers: ['a1a2'], outcome: 'win', legalMoves: 4 })
    const draw = tb('draw', [['a1a2', 'draw'], ['a1b1', 'win'], ['a1b2', 'win']])
    expect(tablebaseItem(candidate, draw).item).toMatchObject({ answers: ['a1a2'], outcome: 'draw' })
  })

  it('skips easy, lost, cursed and missing positions', () => {
    expect(tablebaseItem(candidate, tb('win', [['a', 'loss'], ['b', 'loss'], ['c', 'draw']])).reason).toBe('too many moves keep the outcome')
    expect(tablebaseItem(candidate, tb('loss', [['a', 'win'], ['b', 'win']])).reason).toBe('lost whatever is played')
    expect(tablebaseItem(candidate, tb('win', [['a', 'loss'], ['b', 'cursed-win'], ['c', 'win']])).reason).toBe('cursed, blessed or unknown outcome')
    expect(tablebaseItem(candidate, undefined).reason).toBe('no tablebase answer')
  })

  it('balances wins and draws, at most 60% of either', () => {
    const win = tb('win', [['a', 'loss'], ['b', 'win'], ['c', 'win']])
    const draw = tb('draw', [['a', 'draw'], ['b', 'win'], ['c', 'win']])
    const list = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ ...candidate, id: 'game-g' + n, fen: 'fen' + n }))
    const responses: Record<string, TablebaseResponse> = { fen1: win, fen2: win, fen3: win, fen4: win, fen5: win, fen6: draw, fen7: draw }
    const { items, stats } = pickEndgames(list, (fen) => responses[fen], 5)
    expect(stats).toEqual({ win: 3, draw: 2 })
    expect(items.map((i) => i.id)).toEqual(['endgame-g1', 'endgame-g2', 'endgame-g3', 'endgame-g6', 'endgame-g7'])
  })
})

describe('quiet reference rules', () => {
  const START = new Chess().fen()
  const line = (score: number, scoreType: 'cp' | 'mate' = 'cp') => ({ scoreType, score })

  it('keeps a clear, quiet best move in a balanced position', () => {
    expect(quietVerdict(START, { bestmove: 'e2e4', lines: [line(30), line(-20)] })).toBe('ok')
  })

  it('rejects close calls, lopsided evals, mates, single lines and captures', () => {
    expect(quietVerdict(START, { bestmove: 'e2e4', lines: [line(30), line(0)] })).toBe('gap 30')
    expect(quietVerdict(START, { bestmove: 'e2e4', lines: [line(300), line(100)] })).toBe('eval 300')
    expect(quietVerdict(START, { bestmove: 'e2e4', lines: [line(3, 'mate'), line(100)] })).toBe('mate or one line')
    expect(quietVerdict(START, { bestmove: 'e2e4', lines: [line(30)] })).toBe('mate or one line')
    const scandinavian = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2'
    expect(quietVerdict(scandinavian, { bestmove: 'e4d5', lines: [line(60), line(0)] })).toBe('not quiet')
  })

  it('needs the same best move at the last three depths', () => {
    expect(stableBest({ 24: 'e2e4', 25: 'e2e4', 26: 'e2e4' }, 26, 'e2e4')).toBe(true)
    expect(stableBest({ 24: 'd2d4', 25: 'e2e4', 26: 'e2e4' }, 26, 'e2e4')).toBe(false)
  })
})

describe('assemble', () => {
  const { items } = pickPuzzles([HEADER, row('aaaaa', SCHOLAR, 'g8f6 h5f7', 900, 'mate mateIn1 oneMove')].join('\n'))

  it('keeps the fields in a fixed order', () => {
    const [item] = assemble([items])
    expect(Object.keys(item!)).toEqual(['id', 'fen', 'answers', 'category', 'rating', 'themes', 'prev', 'source', 'license'])
  })

  it('refuses duplicate ids and illegal answers', () => {
    expect(() => assemble([items, items])).toThrow(/duplicate id/)
    expect(() => assemble([[{ ...items[0]!, answers: ['e2e4'] }]])).toThrow(/illegal answer e2e4/)
  })
})
