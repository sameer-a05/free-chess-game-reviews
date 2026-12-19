import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  OVERLAY_PREFIX,
  ROOT,
  edit,
  exportPgn,
  importPgn,
  lines,
  loadPacks,
  mergePgn,
  nodeAt,
  parsePgn,
  resetPack,
  toggleLine,
  validatePack,
  walk,
} from '../../src/trainer/lib'
import type { Pack } from '../../src/trainer/types'
import { add, alapin, deepFreeze, fixture, memoryStorage, uci } from './logic-fixture'

let storage: ReturnType<typeof memoryStorage>
let base: Pack

beforeEach(() => {
  storage = memoryStorage()
  vi.stubGlobal('navigator', {})
  base = deepFreeze(alapin())
})
afterEach(() => vi.unstubAllGlobals())

/** A pack with every kind of personal edit on top of the bundled data. */
async function edited() {
  await loadPacks([base])
  const afterC3 = uci('e4 c5 c3')
  await edit(base, uci('e4 c5 c3 e6 d4 d5'), 'e4d5', 'Trade and play against the isolated pawn.')
  await edit(base, afterC3, 'g7g6')
  await edit(base, [...afterC3, 'g7g6'], 'd2d4', 'Take the centre while Black fianchettoes.')
  await edit(base, [...afterC3, 'g7g6', 'd2d4'], 'c5d4')
  await edit(base, [...afterC3, 'g7g6'], 'g1f3', 'Develop first.')
  await edit(base, uci('e4 c5 c3 d5 exd5 Qxd5'), 'd2d4', 'A rewritten idea for 4.d4.')
  await edit(base, uci('e4 c5 c3 Nf6 e5'), 'f6d5')
  return toggleLine(base, uci('e4 c5 c3 Nf6 e5 Nd5 d4 Nc6'), false)
}

it('exports tags, numbered moves, variations, ideas, plans and markers', async () => {
  const pack = await edited()
  const pgn = exportPgn(pack)
  expect(pgn).toMatch(/^\[Event "White · vs Sicilian: Alapin"\]\n/)
  expect(pgn).toContain('[White "Repertoire"]\n[Black "Opponent"]\n[Result "*"]\n[FCRPack "alapin"]\n\n')
  expect(pgn).toMatch(/\n\n1\. e4 \{e4 keeps the Alapin plan going\.\} 1\.\.\. c5 2\. c3 \{/)
  const flat = pgn.replace(/\s+/g, ' ')
  expect(flat).toContain('( 2. Nf3 {[%fcr inactive] The Open Sicilian move order, kept as an alternative.} )')
  expect(flat).toContain('( 4... Nc6 {[%fcr disabled]} 5. Nf3')
  expect(flat).toContain('5. Nf3 {Nf3 keeps the Alapin plan going.} {Plan: Develop and castle.} *')
  expect(pgn.trimEnd().endsWith('*')).toBe(true)
  expect(pgn.split('\n').every((line) => line.length <= 79 || !line.includes(' '))).toBe(true)
  // The transposed position after 5...Nc6 / 5...cxd4 is written out once: the main line
  // stops at 5...Nc6 because the 4...Nc6 variation already continued from there.
  expect(flat).toContain('5... cxd4 6. cxd4')
  expect(flat).toContain('5... Nc6 ) ( 2... e6')
  expect(flat.match(/\d\.+ cxd4/g)!.length).toBe(4)
})

it('round-trips: export, reset, import gives the identical effective pack', async () => {
  const pack = await edited()
  const pgn = exportPgn(pack)
  await resetPack('alapin')
  expect((await loadPacks([base]))[0]).toBe(base)
  const imported = await importPgn(base, pgn)
  expect(imported).toEqual(pack)
  expect((await loadPacks([base]))[0]).toEqual(pack)
  expect(exportPgn(imported)).toBe(pgn)
  // Importing the same file again changes nothing.
  expect(await importPgn(imported, pgn)).toEqual(pack)
  // And the bundled pack itself round-trips with no stored overlay.
  await resetPack('alapin')
  expect(await importPgn(base, exportPgn(base))).toEqual(base)
  expect(storage.data[`${OVERLAY_PREFIX}alapin`]).toBeUndefined()
})

it('round-trips a Black repertoire with move numbers for Black', async () => {
  const kid: Pack = { ...fixture('b'), id: 'kid', name: 'Black · King’s Indian' }
  add(kid, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5')
  add(kid, 'd4 Nf6 Bf4 g6 e3 Bg7', 'sideline', 30)
  add(kid, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O', 'sideline', 20)
  for (const [pos, node] of Object.entries(kid.nodes)) {
    if (pos.split(' ')[1] === 'b') for (const e of node.moves) e.idea = `Play ${e.san}.`
  }
  deepFreeze(kid)
  await loadPacks([kid])
  const pack = await edit(kid, uci('d4 Nf6 Bf4 g6 e3 Bg7'), 'g1f3')
  const pgn = exportPgn(pack)
  expect(pgn).toContain('[White "Opponent"]\n[Black "Repertoire"]')
  expect(pgn).toMatch(/\n\n1\. d4 Nf6 \{Play Nf6\.\} 2\. c4 \( 2\. Bf4 g6 \{Play g6\.\}/)
  expect(pgn).toContain(') 2... g6 {Play g6.} 3. Nc3')
  await resetPack('kid')
  expect(await importPgn(kid, pgn)).toEqual(pack)
})

it('imports an ordinary PGN line: clocks, NAGs, castling with zeros, results, several games', async () => {
  await loadPacks([base])
  const pgn = `[Event "Club study"]
[Site "https://example.org"]
[Result "*"]

1. e4 {[%clk 0:05:00]} 1... c5 2. c3 $1 Nf6 3. e5 Nd5 4. d4 cxd4 5. Nf3 Nc6 6. cxd4 d6 7. Bc4!
{Hit the knight and keep the bishop active.} (7. Qb3?! {A queen move, kept for reference.})
7... Nb6 8. Bb5 {Plan: Pin the knight and keep the e5 pawn.} *

[Event "Second chapter"]
[Result "1-0"]

1. e4 c5 2. c3 g6 3. d4 cxd4 4. cxd4 d5 5. e5 Nc6 6. Nc3 0-0?? ; line comment
7. Nf3 1-0`
  // 6...0-0 is illegal for Black here (the bishop and knight are still at home).
  await expect(importPgn(base, pgn)).rejects.toThrow('6...O-O is not a legal move.')
  const fixed = pgn.replace(
    '6. Nc3 0-0?? ; line comment\n7. Nf3 1-0',
    '6. Nc3 Bg7 7. Nf3 Nh6 8. Bb5 0-0 ; line comment\n9. O-O 1-0',
  )
  const pack = await importPgn(base, fixed)
  const at7 = nodeAt(pack, uci('e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6'))!
  expect(at7.moves.map((e) => [e.san, !!e.inactive, e.idea])).toEqual([
    ['Bc4', false, 'Hit the knight and keep the bishop active.'],
    ['Qb3', true, 'A queen move, kept for reference.'],
  ])
  expect(nodeAt(pack, uci('e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5'))!.plan).toBe(
    'Pin the knight and keep the e5 pawn.',
  )
  // A clock comment is not an idea, and the bundled idea for 1.e4 survives.
  expect(pack.nodes[ROOT]!.moves[0]!.idea).toBe('e4 keeps the Alapin plan going.')
  const long = uci('e4 c5 c3 g6 d4 cxd4 cxd4 d5 e5 Nc6 Nc3 Bg7 Nf3 Nh6 Bb5 O-O O-O')
  expect(lines(pack).some((l) => l.path.join() === long.join())).toBe(true)
  expect(validatePack(pack, true)).toEqual([])
})

it('rejects invalid imports without storing anything', async () => {
  await loadPacks([base])
  const reject = (pgn: string, message: string) =>
    expect(importPgn(base, pgn)).rejects.toThrow(message)
  await reject('1. e4 c5 2. c3 Ke7', '2...Ke7 is not a legal move.')
  await reject('[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]\n\n1. Kb2 *', 'standard position')
  await reject('[FCRPack "vienna"]\n\n1. e4 e5 *', 'another repertoire (vienna)')
  await reject('1. e4 c5 (1... e5 2. Nc3 *', 'closing bracket')
  await reject('1. e4 c5 ) *', 'no variation')
  await reject('( 1. d4 ) *', 'before any move')
  await reject('1. e4 {unfinished', 'closing brace')
  await reject('[Event "Empty"]\n\n*', 'No moves')
  // Two different answers for the same position, reached by transposition.
  await reject(
    '1. e4 c5 2. c3 Nf6 3. e5 Nd5 4. d4 cxd4 (4... Nc6 5. Nf3 cxd4 6. Bc4) 5. Nf3 Nc6 6. cxd4 *',
    'Two different repertoire moves for one position: 6.Bc4 and 6.cxd4',
  )
  // A loop back to an earlier position is refused.
  const loopy = fixture()
  add(loopy, 'Nf3 Nf6')
  expect(() => mergePgn(loopy, '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 *')).toThrow('loops back')
  await reject('1. e4 c5 2. c3 {[%fcr inactive]} *', 'Every move at 2.c3 is marked inactive.')
  await reject(
    '1. e4 c5 2. c3 {[%fcr inactive]} (2. Nf3) *',
    'No repertoire move is given at 2.Nf3: it appears only as a variation.',
  )
  expect(storage.local.set).not.toHaveBeenCalled()
  expect(walk(base, uci('e4 c5 c3'))).toBeDefined()
})

it('parses comments, escapes and variations into positions', () => {
  const parsed = parsePgn(
    '[Event "A \\"quoted\\" name"]\n[FCRPack "alapin"]\n{Plan: Start here.} 1. e4 (1. d4 {[%fcr disabled] Queen pawn.}) 1... c5 {[%eval 0.3]} *',
  )
  expect(parsed.pack).toBe('alapin')
  expect(parsed.plans.get(ROOT)).toBe('Start here.')
  const root = parsed.nodes.get(ROOT)!
  expect(root.get('e2e4')).toMatchObject({ main: true, inactive: false, disabled: false })
  expect(root.get('d2d4')).toMatchObject({ main: false, disabled: true, idea: 'Queen pawn.' })
  const reply = [...parsed.nodes.values()][1]!.get('c7c5')!
  expect(reply.idea).toBeUndefined()
  expect(reply.ply).toBe(1)
})

it('accepts a SetUp tag whose FEN is the standard start position', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const parsed = parsePgn(`[SetUp "1"]\n[FEN "${start}"]\n\n1. e4 c5 *`)
  expect(parsed.nodes.get(ROOT)?.get('e2e4')?.main).toBe(true)
  expect(parsePgn('[SetUp "1"]\n\n1. e4 *').nodes.size).toBe(1)
  expect(() => parsePgn(`[FEN "${start.replace('KQkq', 'Kk')}"]\n\n1. e4 *`)).toThrow('standard position')
  // A later game's custom FEN is still refused.
  expect(() => parsePgn(`[FEN "${start}"]\n\n1. e4 *\n\n[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]\n\n1. Kb2 *`)).toThrow(
    'standard position',
  )
})
