// The explanation checker (scripts/trainer/advice.mjs): how it reads a text, where it places the
// moves and what it reports. The engine is a small table here; the real records are checked by
// npm run trainer:validate.
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { checkAdvice, mentions, readText, texts, type Answer, type Query } from '../../scripts/trainer/advice.mjs'
import { compile, fenKey } from '../../scripts/trainer/build.mjs'
import { ENGINE_NAME } from '../../scripts/trainer/validate.mjs'

const HEAD = '[PackId "t"]\n[PackName "Test"]\n[PackColor "w"]\n\n'
const after = (...sans: string[]) => {
  const c = new Chess()
  for (const s of sans) c.move(s)
  return fenKey(c.fen())
}
const uci = (key: string, san: string) => new Chess(key + ' 0 1').move(san).lan
const written = (text: string) => mentions(text).map((m) => (m.side === 'b' ? '...' : '') + m.san)

/** Reads the plan of the last position of a line. `engine` answers a position or a move in it. */
function plan(line: string[], text: string, engine: (q: Query) => Answer | undefined = () => undefined, color: 'w' | 'b' = 'w') {
  const path = line.map((_, i) => after(...line.slice(0, i)))
  path.push(after(...line))
  const it = readText({ kind: 'plan', at: '', text, color, before: path.at(-2), after: path.at(-1)!, path, sans: line })
  let step = it.next()
  while (!step.done) {
    const q = step.value
    const legal = new Chess(q.key + ' 0 1').moves({ verbose: true })
    step = it.next(engine(q) ?? { best: legal[0]!.lan, cp: 0 })
  }
  return step.value
}

describe('reading moves in a text', () => {
  it('takes dots as Black, no dots as White, and alternates in an unbroken run', () => {
    expect(written('After ...dxe5 dxe5 Nd5, Ne4 avoids the trade.')).toEqual(['...dxe5', 'dxe5', '...Nd5', 'Ne4'])
    expect(written('Bxf7+ Kxf7 Ng5+ is strong.')).toEqual(['Bxf7', '...Kxf7', 'Ng5'])
  })
  it('tells a pawn move from the name of a square', () => {
    expect(written('The knight on f3 guards e5 and d4.')).toEqual([])
    expect(written('If d5, play ...e5 against the d4-e5 chain.')).toEqual(['d5', '...e5'])
    expect(written('Play Nf3 or f4, then b3.')).toEqual(['Nf3', 'f4', 'b3'])
  })
  it('reads a knight route as two moves', () => {
    expect(written('Play Re1, then Nf1-g3.')).toEqual(['Re1', 'Nf1', 'Ng3'])
  })
})

describe('placing moves', () => {
  const italian = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  it('follows a line the text spells out', () => {
    const [a, b] = plan(italian, 'If ...Nd4, Nxd4 wins time.')
    expect(a).toMatchObject({ san: 'Nd4', side: 'b', status: 'legal', on: after(...italian) })
    expect(b).toMatchObject({ san: 'Nxd4', board: 'exact', on: after(...italian, 'Nd4') })
  })
  it('plays the best reply before the first step of a plan', () => {
    const best = uci(after(...italian), 'Nf6')
    const [d3] = plan(italian, 'Play d3 and castle.', (q) => (!q.uci && q.key === after(...italian) ? { best, cp: 0 } : undefined))
    expect(d3).toMatchObject({ san: 'd3', board: 'reply', reply: 'Nf6', on: after(...italian, 'Nf6') })
  })
  it('lets the opponent pass for later steps and counts castling as a step', () => {
    const items = plan(italian, 'Castle, then Re1, d3 and Nbd2, then Nf1-g3.')
    expect(items.map((i) => i.status)).toEqual(['legal', 'legal', 'legal', 'legal', 'legal'])
    expect(items[0]).toMatchObject({ san: 'Re1', board: 'free' })
  })
  it('accepts a move already played, and one that needs a preparing move', () => {
    expect(plan(italian, "Black's ...Nc6 guards the pawn.")[0]).toMatchObject({ status: 'played' })
    expect(plan(italian, 'Later Ba3 is an idea.')[0]).toMatchObject({ status: 'later' })
  })
  it('reports a move that cannot be played', () => {
    expect(plan(italian, 'Then Qh8 wins.')[0]).toMatchObject({ status: 'illegal' })
    expect(plan(italian, 'White cannot play Qh8 here.')[0]).toMatchObject({ status: 'impossible' })
  })
})

describe('judging moves', () => {
  const line = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']
  const here = after(...line, 'Nf6')
  const scores = (move: string, best: number, mine: number) => (q: Query) =>
    q.key !== here ? undefined : q.uci === uci(here, move) ? { cp: mine } : { best: uci(here, 'd3'), cp: best }
  it('allows 1.5 pawns and flags more', () => {
    expect(plan(line, 'If ...Nf6, play Ng5.', scores('Ng5', 50, -100))[1]).not.toHaveProperty('fault')
    expect(plan(line, 'If ...Nf6, play Ng5.', scores('Ng5', 50, -101))[1]!.fault).toContain('1.5 pawns worse')
  })
  it('flags a move that allows mate, and not a win that stays a win', () => {
    expect(plan(line, 'If ...Nf6, play Ng5.', scores('Ng5', -990, -99990))[1]!.fault).toBe('allows a forced mate')
    expect(plan(line, 'If ...Nf6, play Ng5.', scores('Ng5', 99990, 1200))[1]).not.toHaveProperty('fault')
  })
  it('does not judge a move the text warns against', () => {
    for (const t of ['If ...Nf6, Ng5 is a mistake.', 'If ...Nf6, do not play Ng5.', 'If ...Nf6, Ng5 loses a piece.'])
      expect(plan(line, t, scores('Ng5', 50, -900))[1]).toMatchObject({ exempt: true })
  })
  it('judges the answer when the text calls the opponent move bad, and a move that "would" work', () => {
    for (const t of ['The move ...Nf6 loses a pawn to Ng5.', 'If ...Nf6, Ng5 would hit f7.', 'Against ...Nf6 play Ng5.'])
      expect(plan(line, t, scores('Ng5', 50, -900))[1], t).toMatchObject({ judged: true, fault: expect.stringContaining('9.5 pawns') })
  })
  it('rejects advice to play a move that is already on the board', () => {
    expect(plan(line, 'Play Nf3 and castle.')[0]).toMatchObject({ status: 'played', fault: 'has already been played' })
  })
  it('does not take castling by the opponent for a step of the plan', () => {
    const best = uci(after(...line), 'Nf6')
    const reply = (q: Query) => (!q.uci && q.key === after(...line) ? { best, cp: 0 } : undefined)
    expect(plan(line, 'Black will find it hard to castle. Play d3.', reply)[0]).toMatchObject({ san: 'd3', board: 'reply' })
    expect(plan(line, 'White can castle. Play d3.', reply)[0]).toMatchObject({ san: 'd3', board: 'free' })
  })
  it('judges a later step against the position before it, not against the best use of a free move', () => {
    const [, , step] = plan(line, 'If ...Nf6, play d3 and Bxf7.', (q) => (q.uci === 'c4f7' ? { cp: -300 } : q.uci ? { cp: 0 } : undefined))
    expect(step).toMatchObject({ san: 'Bxf7', board: 'free' })
    expect(step!.fault).toContain('3.0 pawns worse off')
  })
})

describe('checking a pack', () => {
  const { pack } = compile(HEAD + '1.e4 {Open lines for the bishop and queen.} e5 2.Nf3 {Attack e5.} {Plan: If ...Nc6, play Bb5.} *')
  const next = after('e4', 'e5', 'Nf3', 'Nc6')
  const file = (mine: number) => ({ engine: ENGINE_NAME, depth: 20, records: { [next]: ['d2d4', 40] as [string, number], [`${next}|f1b5`]: mine } })
  const text = texts(pack).find((t) => t.kind === 'plan')!.text
  const at = texts(pack).find((t) => t.kind === 'plan')!.at

  it('reads ideas and plans, and passes sound advice', () => {
    expect(texts(pack)).toHaveLength(3)
    expect(checkAdvice(pack, file(30))).toMatchObject({ errors: [], report: { texts: 3, moves: 2, judged: 1, illegal: 0, engine: 0 } })
  })
  it('fails without records, or with records from another engine or depth', () => {
    expect(checkAdvice(pack).errors[0]).toContain('no depth-20 engine records')
    expect(checkAdvice(pack, { ...file(30), depth: 18 }).errors).toHaveLength(1)
  })
  it('reports a finding, and accepts it only with a reviewed reason for exactly this text', () => {
    const found = checkAdvice(pack, file(-200))
    expect(found.errors[0]).toContain('but Bb5 is 2.4 pawns worse than the best move')
    expect(checkAdvice(pack, file(-200), [{ at, text, move: 'Bb5', reason: 'checked' }])).toMatchObject({ errors: [], report: { reviewed: 1 } })
    expect(checkAdvice(pack, file(-200), [{ at, text, move: 'Bb5', reason: ' ' }]).errors).toHaveLength(2)
    expect(checkAdvice(pack, file(30), [{ at, text, move: 'Bb5', reason: 'checked' }]).errors[0]).toContain('no longer needed')
  })
})
