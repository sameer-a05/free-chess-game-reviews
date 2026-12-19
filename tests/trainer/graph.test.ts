import { expect, it } from 'vitest'
import {
  ROOT,
  active,
  candidates,
  cards,
  emptyHistory,
  key,
  lines,
  nodeAt,
  pathTo,
  pickLine,
  progress,
  togglePack,
  walk,
} from '../../src/trainer/lib'
import { add, fixture, uci } from './logic-fixture'

const free = { dueFirst: false, mainOnly: false, includeRare: true }

it('shares an Alapin card across transpositions but retains both routes', () => {
  const pack = fixture()
  const first = add(pack, 'e4 c5 c3 e6 d4 d5 e5 Nc6')
  const second = add(pack, 'e4 c5 c3 d5 e5 e6 d4 Nc6', 'sideline')
  add(pack, 'e4 c5 c3 e6 d4 d5 e5 Nc6 Nf3')
  expect(first.last).toBe(second.last)
  expect(cards(pack).filter((pos) => pos === first.last)).toHaveLength(1)
  expect(lines(pack).map((l) => l.path)).toEqual([first, second].map(({ path }) => [...path, 'g1f3']))
  expect(pathTo(pack, first.last + ' 13 24')).toEqual(first.path)
  expect(nodeAt(pack, second.path)).toBe(nodeAt(pack, first.path))
  expect(nodeAt(pack, ['e2e5'])).toBeUndefined()
  expect(pathTo(pack, 'missing')).toBeUndefined()
  expect(key(ROOT + ' 3 35')).toBe(ROOT)
  expect(key(ROOT.replace('KQkq', '-'))).not.toBe(ROOT)
  expect(key(ROOT.replace(' -', ' c6'))).not.toBe(ROOT)
})

it('samples local reply weights independently of descendant counts', () => {
  const pack = fixture()
  add(pack, 'e4 e5 Nf3 Nc6 Bc4', 'main', 70)
  add(pack, 'e4 e5 Nf3 Nf6 d4', 'sideline', 30)
  add(pack, 'e4 c5 c3', 'sideline', 30)
  const pick = (r: number) => pickLine([pack], emptyHistory(), free, 0, () => r)?.path
  expect(pick(0.48)?.[3]).toBe('b8c6')
  expect(pick(0.5)?.[3]).toBe('g8f6')
  expect(pick(0.69)?.[1]).toBe('e7e5')
  expect(pick(0.71)?.[1]).toBe('c7c5')
})

it('filters rare replies and inactive branches, honors main first and keeps traps available', () => {
  const pack = fixture()
  add(pack, 'e4 c5 c3', 'sideline', 1)
  add(pack, 'e4 e5 Nf3', 'main', 100)
  add(pack, 'e4 f5 exf5', 'trap', 0)
  const h = emptyHistory()
  expect(lines(pack)[0]!.path[1]).toBe('e7e5')
  expect(pickLine([pack], h, free, 0, () => 0.999)?.path[1]).toBe('f7f5')
  for (const opts of [{ mainOnly: true }, { includeRare: false }]) {
    expect(pickLine([pack], h, { ...free, ...opts }, 0, () => 0.999)?.path[1]).toBe('e7e5')
  }
  const first = nodeAt(pack, ['e2e4'])!
  first.moves[0]!.disabled = true
  first.moves[2]!.inactive = true
  expect(active(first).map((e) => e.uci)).toEqual(['e7e5'])
  // With every reply switched off, 1.e4 itself is still a card: the line ends after it.
  first.moves[1]!.disabled = true
  expect(lines(pack).map((l) => l.path)).toEqual([['e2e4']])
  expect(cards(pack)).toEqual([ROOT])
  pack.nodes[ROOT]!.moves[0]!.disabled = true
  expect(lines(pack)).toEqual([])
  expect(cards(pack)).toEqual([])
  expect(pickLine([pack], h, free)).toBeUndefined()
})

it('switching off an edge removes only what lies beyond it', () => {
  const pack = fixture()
  add(pack, 'e4 c5 c3 d5')
  add(pack, 'e4 e5 Nf3')
  const c5 = walk(pack, uci('e4 c5'))!
  const total = (p: typeof pack) =>
    candidates(p, free).reduce((n, c) => n + c.weight, 0)
  expect(cards(pack)).toHaveLength(3)

  // The only reply after 2.c3 goes: the 2.c3 card stays and its line ends after 2.c3.
  const noReply = togglePack(pack, uci('e4 c5 c3 d5'), false)
  expect(cards(noReply).sort()).toEqual(cards(pack).sort())
  expect(lines(noReply).map((l) => l.path)).toContainEqual(uci('e4 c5 c3'))
  expect(pathTo(noReply, c5)).toEqual(uci('e4 c5'))
  expect(progress(noReply, emptyHistory()).total).toBe(3)
  expect(total(noReply)).toBeCloseTo(1)

  // The owner's own move goes: 1...c5 and the 1.e4 prompt before it stay, the 2.c3 card goes.
  const noMove = togglePack(pack, uci('e4 c5 c3'), false)
  expect(cards(noMove).sort()).toEqual([ROOT, walk(pack, uci('e4 e5'))!].sort())
  expect(lines(noMove).map((l) => l.path)).toContainEqual(uci('e4 c5'))
  expect(candidates(noMove, free).find((c) => c.path[1] === 'c7c5')?.prompts).toEqual([
    { key: ROOT, uci: 'e2e4' },
  ])
  expect(total(noMove)).toBeCloseTo(1)
})

it('under mainOnly a main move whose replies are all non-main ends its line there', () => {
  const pack = fixture()
  const main = add(pack, 'e4 e5 Nf3')
  add(pack, 'e4 e5 Nf3 Nc6 Bb5', 'sideline', 30)
  add(pack, 'e4 c5 c3', 'sideline', 30)
  const mainOnly = { ...free, mainOnly: true }
  const found = candidates(pack, mainOnly)
  expect(found.map((c) => c.path)).toEqual([main.path])
  expect(found[0]!.prompts.map((p) => p.uci)).toEqual(['e2e4', 'g1f3'])
  expect(found[0]!.weight).toBeCloseTo(1)
  expect(pickLine([pack], emptyHistory(), mainOnly, 0, () => 0.999)?.path).toEqual(main.path)
})

it('uses the correct side and ignores study branches with no owner prompt', () => {
  const pack = fixture('b')
  const { last } = add(pack, 'e4')
  expect(cards(pack)).toEqual([])
  expect(pickLine([pack], emptyHistory(), free)).toBeUndefined()
  add(pack, 'e4 c6')
  expect(cards(pack)).toEqual([last])
})
