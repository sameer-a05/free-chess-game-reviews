// Content pipeline: the PGN compiler (scripts/trainer/build.mjs) and the validator
// (scripts/trainer/validate.mjs). Small fixtures only; the real sample is never read here.
import { describe, expect, it } from 'vitest'
import { compile, extractPopularity, fenKey, parsePgn, serializePack, serializePopularity, START } from '../../scripts/trainer/build.mjs'
import type { Popularity } from '../../scripts/trainer/build.mjs'
import { ENGINE_NAME, crossPackErrors, validatePack } from '../../scripts/trainer/validate.mjs'
import type { EngineRecord } from '../../scripts/trainer/validate.mjs'
import { Chess } from 'chess.js'
import type { Pack } from '../../src/trainer/types'

const HEAD = '[PackId "t"]\n[PackName "Test"]\n[PackColor "w"]\n[Scope "e2e4 c7c5"]\n\n'

const keyAfter = (...sans: string[]) => {
  const c = new Chess()
  for (const s of sans) c.move(s)
  return fenKey(c.fen())
}
const AFTER_C3 = keyAfter('e4', 'c5', 'c3')
const AFTER_D4 = keyAfter('e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4')

const BASE =
  HEAD +
  '1.e4 {Take the center.} c5 2.c3 {Prepare d4.} d5 (2...Nf6 3.e5 {[%tag main] Kick the knight.} {Plan: Chase the knight and build a center.}) ' +
  '3.exd5 {Trade.} Qxd5 4.d4 {Build the center.} {Plan: Develop quickly and castle.} *'

/** Engine records that pass for every owner move of a compiled pack. */
function passing(pack: Pack, loss: Record<string, number> = {}): Record<string, EngineRecord> {
  const out: Record<string, EngineRecord> = {}
  for (const [key, node] of Object.entries(pack.nodes)) {
    if (key.split(' ')[1] !== pack.color) continue
    for (const e of node.moves) {
      const k = `${key}|${e.uci}`
      out[k] = { engine: ENGINE_NAME, depth: 20, best: e.uci, bestCp: 30, moveCp: 30 - (loss[e.san] ?? 0) }
    }
  }
  return out
}

/** Default sample: a little data at the first opponent position after the Scope (required). */
const SOME_DATA: Popularity = { [AFTER_C3]: { d7d5: 9 } }

function check(pgn: string, opts: { popularity?: Popularity | null; engine?: Record<string, EngineRecord>; exceptions?: Record<string, string>; json?: string } = {}) {
  const popularity = opts.popularity === null ? undefined : (opts.popularity ?? SOME_DATA)
  const built = compile(pgn, { popularity })
  return validatePack({
    id: 't',
    pgn,
    json: opts.json ?? serializePack(built.pack),
    popularity,
    engine: opts.engine ?? passing(built.pack),
    exceptions: opts.exceptions ?? {},
  })
}

describe('PGN parsing', () => {
  it('reads headers, comments, variations and ignores numbers and NAGs', () => {
    const { headers, line, problems } = parsePgn('[PackId "x"]\n1.e4! {a} e5 $1 (1...c5 2.Nf3) 2.Nf3 *')
    expect(problems).toEqual([])
    expect(headers.PackId).toBe('x')
    expect(line.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3'])
    expect(line[0]!.comments).toEqual(['a'])
    expect(line[1]!.vars[0]!.map((m) => m.san)).toEqual(['c5', 'Nf3'])
  })
  it('reports unbalanced variations', () => {
    expect(parsePgn('1.e4 (1.d4 d5').problems.join()).toMatch(/not closed/)
  })
})

describe('compiler', () => {
  it('is deterministic and keys positions by four FEN fields', () => {
    const a = serializePack(compile(BASE).pack)
    const b = serializePack(compile(BASE).pack)
    expect(a).toBe(b)
    const pack = compile(BASE).pack
    expect(Object.keys(pack.nodes)).toEqual(Object.keys(pack.nodes).sort())
    expect(pack.nodes[START]!.moves[0]!.uci).toBe('e2e4')
    for (const key of Object.keys(pack.nodes)) expect(key.split(' ')).toHaveLength(4)
    expect(JSON.parse(a)).toEqual(pack)
  })

  it('stores tags, ideas, plans and popularity weights', () => {
    const pop = { [AFTER_C3]: { d7d5: 60, g8f6: 40, e7e6: 5 } }
    const pack = compile(BASE, { popularity: pop }).pack
    const replies = pack.nodes[AFTER_C3]!.moves
    expect(replies.map((e) => [e.san, e.weight, e.tag])).toEqual([
      ['d5', 60, 'main'],
      ['Nf6', 40, 'sideline'],
    ])
    const c3 = pack.nodes[keyAfter('e4', 'c5')]!.moves[0]!
    expect(c3.weight).toBe(105) // games that continued after 2.c3
    expect(c3.idea).toBe('Prepare d4.')
    expect(pack.nodes[keyAfter('e4', 'c5', 'c3', 'Nf6')]!.moves[0]!.tag).toBe('main')
    expect(pack.nodes[AFTER_D4]!.plan).toBe('Develop quickly and castle.')
  })

  it('merges transpositions into one node', () => {
    const pgn =
      HEAD +
      '1.e4 {a} c5 2.c3 {b} e6 3.d4 {c} d5 4.e5 {d} {Plan: French Advance.} ' +
      '(4.exd5 {[%inactive] e} {Plan: Open game.}) *'
    const french =
      HEAD +
      '1.e4 {a} c5 2.c3 {b} e6 3.d4 {c} d5 4.e5 {d} Nc6 5.Nf3 {e} {Plan: Advance.} *'
    const viaD5 = HEAD + '1.e4 {a} c5 2.c3 {b} e6 (2...d5 3.e5 {x} e6 4.d4 {y} Nc6 5.Nf3 {Plan: Advance.}) 3.d4 {c} d5 4.e5 {d} Nc6 5.Nf3 {e} *'
    const merged = compile(viaD5)
    expect(merged.problems).toEqual([])
    const target = keyAfter('e4', 'c5', 'c3', 'e6', 'd4', 'd5', 'e5', 'Nc6')
    const node = merged.pack.nodes[target]!
    expect(node.moves).toHaveLength(1)
    expect(node.moves[0]!.idea).toBe('e')
    expect(merged.pack.nodes[node.moves[0]!.next]!.plan).toBe('Advance.')
    // Nine plies on the main path (ten positions) plus three new positions on the d5 path before it rejoins.
    expect(Object.keys(merged.pack.nodes)).toHaveLength(10 + 3)
    expect(compile(french).problems).toEqual([])
    expect(compile(pgn).problems).toEqual([])
    expect(compile(pgn).pack.nodes[keyAfter('e4', 'c5', 'c3', 'e6', 'd4', 'd5')]!.moves.map((e) => [e.san, !!e.inactive])).toEqual([
      ['e5', false],
      ['exd5', true],
    ])
  })

  it('flags conflicting ideas on a transposed move', () => {
    const pgn = HEAD + '1.e4 {a} c5 2.c3 {b} e6 (2...d5 3.e5 {x} e6 4.d4 {y} Nc6 5.Nf3 {one} {Plan: p}) 3.d4 {c} d5 4.e5 {d} Nc6 5.Nf3 {two} *'
    expect(compile(pgn).problems.join()).toMatch(/different idea/)
  })

  it('extracts the full reply map for opponent positions only', () => {
    const pack = compile(BASE).pack
    const sample: Popularity = { [AFTER_C3]: { e7e6: 3, d7d5: 9 }, [START]: { e2e4: 12 }, 'not/in/pack w - -': { a2a3: 1 } }
    const pop = extractPopularity(pack, sample)
    expect(Object.keys(pop)).toEqual([AFTER_C3])
    expect(Object.keys(pop[AFTER_C3]!)).toEqual(['d7d5', 'e7e6'])
    expect(serializePopularity(pop)).toBe(`{\n${JSON.stringify(AFTER_C3)}:{"d7d5":9,"e7e6":3}\n}\n`)
  })
})

describe('validator', () => {
  it('passes a clean pack', () => {
    const r = check(BASE)
    expect(r.errors).toEqual([])
    expect(r.report.positions).toBe(10)
    expect(r.report.cards).toBe(5)
    expect(r.report.maxDepth).toBe(7)
  })

  it('rejects an illegal move', () => {
    const r = check(HEAD + '1.e4 {a} c5 2.c3 {b} d5 3.exd6 {c} {Plan: p} *')
    expect(r.errors.join('\n')).toMatch(/illegal move/)
  })

  it('rejects an owner move without an idea', () => {
    const r = check(HEAD + '1.e4 {a} c5 2.c3 d5 3.exd5 {c} {Plan: p} *')
    expect(r.errors.join('\n')).toMatch(/c3 has no idea/)
  })

  it('rejects a leaf without a plan', () => {
    const r = check(HEAD + '1.e4 {a} c5 2.c3 {b} d5 3.exd5 {c} *')
    expect(r.errors.join('\n')).toMatch(/leaf without a plan/)
  })

  it('rejects a line that ends on the opponent move', () => {
    const r = check(HEAD + '1.e4 {a} c5 2.c3 {b} d5 3.exd5 {c} Qxd5 *')
    expect(r.errors.join('\n')).toMatch(/ends on the opponent's move/)
  })

  it('rejects two active owner moves at one position', () => {
    const r = check(HEAD + '1.e4 {a} c5 2.c3 {b} d5 3.exd5 {c} {Plan: p} (3.e5 {d} {Plan: q}) *')
    expect(r.errors.join('\n')).toMatch(/2 active owner moves \(exd5, e5\)/)
    const ok = check(HEAD + '1.e4 {a} c5 2.c3 {b} d5 3.exd5 {c} {Plan: p} (3.e5 {[%inactive] d} {Plan: q}) *')
    expect(ok.errors).toEqual([])
  })

  it('rejects transpositions that disagree on the active move', () => {
    const pgn = HEAD + '1.e4 {a} c5 2.c3 {b} e6 (2...d5 3.e5 {x} e6 4.d4 {y} Nc6 5.Nf3 {e} {Plan: p}) 3.d4 {c} d5 4.e5 {d} Nc6 5.Be2 {f} {Plan: q} *'
    expect(check(pgn).errors.join('\n')).toMatch(/2 active owner moves \(Nf3, Be2\)/)
  })

  it('fails coverage below 90% with at least 200 games, passes at 90%', () => {
    const fail = check(BASE, { popularity: { [AFTER_C3]: { d7d5: 120, g8f6: 60, e7e6: 30 } } })
    expect(fail.errors.join('\n')).toMatch(/cover 85\.7% of 210 games/)
    const ok = check(BASE, { popularity: { [AFTER_C3]: { d7d5: 130, g8f6: 60, e7e6: 20 } } })
    expect(ok.errors).toEqual([])
    expect(ok.report.coverage.ok).toBe(1)
    expect(ok.report.coverage.atLeast200).toBe(1)
  })

  it('reports low data below 200 games without failing, but still needs replies with a 5% share', () => {
    const low = check(BASE, { popularity: { [AFTER_C3]: { d7d5: 100, g8f6: 60, e7e6: 7, b7b6: 3 } } })
    expect(low.errors).toEqual([])
    expect(low.report.coverage.lowData).toBe(1)
    expect(low.report.rows.find((r) => r.key === AFTER_C3)!.status).toBe('low data')
    const missing = check(BASE, { popularity: { [AFTER_C3]: { d7d5: 100, g8f6: 60, e7e6: 20 } } })
    expect(missing.errors.join('\n')).toMatch(/low data \(180 games\).*e7e6 11\.1%/)
  })

  it('reports positions without sample data as no data and exempts scope and leaves', () => {
    const r = check(BASE)
    const statuses = Object.fromEntries(r.report.rows.map((x) => [x.line, x.status]))
    expect(statuses['1.e4']).toBe('scope')
    expect(statuses['1.e4 c5 2.c3']).toBe('low data')
    expect(statuses['1.e4 c5 2.c3 d5 3.exd5']).toBe('no data')
    expect(statuses['1.e4 c5 2.c3 d5 3.exd5 Qxd5 4.d4']).toBe('leaf')
  })

  it('fails closed on a missing engine record', () => {
    const pack = compile(BASE).pack
    const engine = passing(pack)
    const c3 = `${keyAfter('e4', 'c5')}|c2c3`
    delete engine[c3]
    const r = check(BASE, { engine })
    expect(r.errors.join('\n')).toMatch(/no depth-20 engine record for c3/)
    const shallow = { ...passing(pack), [c3]: { engine: ENGINE_NAME, depth: 18, best: 'c2c3', bestCp: 0, moveCp: 0 } }
    expect(check(BASE, { engine: shallow }).errors.join('\n')).toMatch(/no depth-20 engine record for c3/)
    const otherEngine = { ...passing(pack), [c3]: { engine: 'Some other engine', depth: 24, best: 'c2c3', bestCp: 0, moveCp: 0 } }
    expect(check(BASE, { engine: otherEngine }).errors.join('\n')).toMatch(/no depth-20 engine record for c3/)
    const noBest = { ...passing(pack), [c3]: { engine: ENGINE_NAME, depth: 20, bestCp: 0, moveCp: 0 } as unknown as EngineRecord }
    expect(check(BASE, { engine: noBest }).errors.join('\n')).toMatch(/no depth-20 engine record for c3/)
  })

  it('fails an owner move more than half a pawn worse unless it has an exception, and flags stale exceptions', () => {
    const pack = compile(BASE).pack
    const k = `${keyAfter('e4', 'c5')}|c2c3`
    const bad = check(BASE, { engine: passing(pack, { c3: 60 }) })
    expect(bad.errors.join('\n')).toMatch(/c3 is 0\.60 pawns worse/)
    const excused = check(BASE, { engine: passing(pack, { c3: 60 }), exceptions: { [k]: 'Established theory.' } })
    expect(excused.errors).toEqual([])
    expect(excused.report.exceptions).toBe(1)
    const stale = check(BASE, { engine: passing(pack, { c3: 50 }), exceptions: { [k]: 'Established theory.' } })
    expect(stale.errors.join('\n')).toMatch(/no longer needed/)
    const orphan = check(BASE, { exceptions: { 'x w - -|a2a3': 'gone' } })
    expect(orphan.errors.join('\n')).toMatch(/not an owner move in the pack/)
  })

  it('requires main lines to continue to a plan', () => {
    const pgn = HEAD + '1.e4 {a} c5 2.c3 {b} d5 (2...Nf6 {[%tag main]} 3.e5 {c} {Plan: p}) 3.exd5 {d} {Plan: q} *'
    expect(check(pgn).errors).toEqual([])
    // 2...e6 is the only reply but it is a sideline, so the main line stops after 2.c3.
    const broken = HEAD + '1.e4 {a} c5 2.c3 {b} e6 {[%tag sideline]} 3.d4 {c} {Plan: p} *'
    expect(check(broken).errors.join('\n')).toMatch(/main line stops here/)
  })

  it('fails when the committed JSON differs from the PGN build', () => {
    const json = serializePack(compile(BASE).pack).replace('Build the center.', 'Edited by hand.')
    expect(check(BASE, { json }).errors.join('\n')).toMatch(/differs from the PGN build/)
  })

  it('limits the Scope exemption to the Scope path, where the pack must play exactly the Scope', () => {
    // A Scope that reaches past 2.c3 would exempt the position after 2.c3, which has two replies.
    const wide = check(BASE.replace('[Scope "e2e4 c7c5"]', '[Scope "e2e4 c7c5 c2c3 d7d5"]'), {
      popularity: { [AFTER_C3]: { d7d5: 100, g8f6: 20, e7e6: 100 } },
    })
    expect(wide.errors.join('\n')).toMatch(/\[Scope\] at 1\.e4 c5 2\.c3 the pack must have exactly one reply \(d5\), found d5, Nf6/)
    expect(wide.errors.join('\n')).toMatch(/cover 54\.5% of 220 games/)
    expect(wide.report.rows.find((r) => r.key === AFTER_C3)!.status).toBe('FAIL')
    // A Scope move that the pack does not play.
    const off = check(BASE.replace('[Scope "e2e4 c7c5"]', '[Scope "e2e4 e7e5"]'))
    expect(off.errors.join('\n')).toMatch(/\[Scope\] move e5 \(e7e5\) at 1\.e4 is not in the pack/)
    // The Scope is printed in the report.
    expect(check(BASE).report.scope).toBe('1.e4 c5')
  })

  it('fails when the popularity file is missing or has no data after the Scope', () => {
    expect(check(BASE, { popularity: null }).errors.join('\n')).toMatch(/t\.popularity\.json is missing/)
    expect(check(BASE, { popularity: {} }).errors.join('\n')).toMatch(/1\.e4 c5 2\.c3: the first opponent position after the Scope has no sample data/)
    expect(check(BASE).errors).toEqual([])
  })
})

describe('[Exclude]', () => {
  const withExclude = (ucis: string) => BASE.replace('[Scope "e2e4 c7c5"]', `[Scope "e2e4 c7c5"]\n[Exclude "${ucis}"]`)
  const AFTER_EXD5 = keyAfter('e4', 'c5', 'c3', 'd5', 'exd5')

  it('removes the excluded replies from the denominator at the first opponent position after the Scope', () => {
    const popularity = { [AFTER_C3]: { d7d5: 130, g8f6: 60, e7e6: 100 } }
    expect(check(BASE, { popularity }).errors.join('\n')).toMatch(/cover 65\.5% of 290 games/)
    const r = check(withExclude('e7e6'), { popularity })
    expect(r.errors).toEqual([])
    const row = r.report.rows.find((x) => x.key === AFTER_C3)!
    expect([row.games, row.covered, row.status]).toEqual([190, 1, 'low data'])
    expect(r.report.exclude).toBe('e6')
  })

  it('fails when the pack plays an excluded reply', () => {
    const r = check(withExclude('g8f6'), { popularity: { [AFTER_C3]: { d7d5: 9 } } })
    expect(r.errors.join('\n')).toMatch(/\[Exclude\] move Nf6 is excluded at 1\.e4 c5 2\.c3 but the pack plays it there/)
  })

  it('has no effect at other positions', () => {
    const popularity: Popularity = { [AFTER_C3]: { d7d5: 9 }, [AFTER_EXD5]: { d8d5: 100, e7e6: 120 } }
    const r = check(withExclude('e7e6'), { popularity })
    expect(r.errors.join('\n')).toMatch(/1\.e4 c5 2\.c3 d5 3\.exd5: replies cover 45\.5% of 220 games/)
  })

  it('lets a Black pack leave out 1.e4 at the start position', () => {
    const pgn = '[PackId "t"]\n[PackName "Test"]\n[PackColor "b"]\n[Exclude "e2e4"]\n\n1.d4 (1.c4 Nf6 {Develop the knight.} {Plan: q}) Nf6 {Develop.} {Plan: p} *'
    const r = check(pgn, { popularity: { [START]: { e2e4: 500, d2d4: 400, c2c4: 50 } } })
    expect(r.errors).toEqual([])
    const row = r.report.rows.find((x) => x.key === START)!
    expect([row.games, row.covered, row.status]).toEqual([450, 1, 'ok'])
    expect(r.report.exclude).toBe('e4')
    // Without the header the same pack fails coverage at the start.
    expect(check(pgn.replace('[Exclude "e2e4"]\n', ''), { popularity: { [START]: { e2e4: 500, d2d4: 400, c2c4: 50 } } }).errors.join('\n')).toMatch(/cover 47\.4% of 950 games/)
    // The data check after the Scope uses the remaining replies.
    expect(check(pgn, { popularity: { [START]: { e2e4: 500 } } }).errors.join('\n')).toMatch(/first opponent position after the Scope has no sample data/)
  })
})

describe('transposition merging', () => {
  // The same moves are reached by 2...e6 3.d4 d5 4.e5 and by 2...d5 3.e5 e6 4.d4 (a sideline).
  const merged = (mainTail: string, sideTail: string) =>
    HEAD +
    `1.e4 {a} c5 2.c3 {b} e6 (2...d5 3.e5 {x} e6 4.d4 {y} Nc6 ${sideTail}) 3.d4 {c} d5 4.e5 {d} Nc6 ${mainTail} *`
  const AT = keyAfter('e4', 'c5', 'c3', 'e6', 'd4', 'd5', 'e5', 'Nc6')
  const BEFORE = keyAfter('e4', 'c5', 'c3', 'e6', 'd4', 'd5', 'e5')

  it('keeps the strongest tag on a merged move', () => {
    const { pack, problems } = compile(merged('5.Nf3 {e} {Plan: p}', '5.Nf3 {Plan: p}'))
    expect(problems).toEqual([])
    // ...Nc6 is main on the 2...e6 path and a sideline on the 2...d5 path: main wins.
    expect(pack.nodes[BEFORE]!.moves.map((e) => [e.san, e.tag])).toEqual([['Nc6', 'main']])
    const trap = compile(merged('5.Nf3 {e} {Plan: p}', '5.Nf3 {[%tag trap]} {Plan: p}'))
    expect(trap.problems).toEqual([])
    expect(trap.pack.nodes[AT]!.moves[0]!.tag).toBe('main')
  })

  it('keeps a move active unless every path marks it inactive', () => {
    const one = compile(merged('5.Nf3 {e} {Plan: p} (5.Be2 {[%inactive] f} {Plan: q})', '5.Be2 {Plan: q}'))
    expect(one.problems).toEqual([])
    expect(one.pack.nodes[AT]!.moves.map((e) => [e.san, !!e.inactive]).sort()).toEqual([
      ['Be2', false],
      ['Nf3', false],
    ])
    const both = compile(merged('5.Nf3 {e} {Plan: p} (5.Be2 {[%inactive] f} {Plan: q})', '5.Nf3 {Plan: p} (5.Be2 {[%inactive]} {Plan: q})'))
    expect(both.problems).toEqual([])
    expect(both.pack.nodes[AT]!.moves.map((e) => [e.san, !!e.inactive]).sort()).toEqual([
      ['Be2', true],
      ['Nf3', false],
    ])
  })

  it('flags conflicting plans for one position', () => {
    expect(compile(merged('5.Nf3 {e} {Plan: one}', '5.Nf3 {Plan: two}')).problems.join()).toMatch(/different plan/)
  })
})

describe('cross-pack check', () => {
  const other = (move: string, id = 'u', color = 'w') =>
    compile(`[PackId "${id}"]\n[PackName "U"]\n[PackColor "${color}"]\n[Scope "e2e4 c7c5"]\n\n1.e4 {a} c5 2.c3 {b} d5 3.exd5 {Trade.} Qxd5 ${move} *`).pack

  it('fails when two packs of the same color play different moves at one position', () => {
    const t = compile(BASE).pack
    const errors = crossPackErrors([t, other('4.Nf3 {x} {Plan: y}')])
    expect(errors).toHaveLength(1)
    expect(errors[0]).toMatch(/packs t and u: different active moves at 1\.e4 c5 2\.c3 d5 3\.exd5 Qxd5 \(t: d4, u: Nf3\)/)
    expect(crossPackErrors([t, other('4.d4 {x} {Plan: y}')])).toEqual([])
    expect(crossPackErrors([t, other('4.Nf3 {x} {Plan: y}')], ['vienna'])).toEqual([])
  })
})

