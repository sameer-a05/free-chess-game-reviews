import { afterEach, expect, it, vi } from 'vitest'
import {
  MAX_CARDS,
  RETRY,
  ROOT,
  candidates,
  cards,
  dueToday,
  ease,
  isNew,
  lines,
  nodeAt,
  replyWeight,
  emptyHistory,
  isDue,
  loadHistory,
  pickDue,
  pickLine,
  progress,
  pruneCards,
  record,
  schedule,
  totalDue,
} from '../../src/trainer/lib'
import { add, fixture, memoryStorage } from './logic-fixture'

const day = 86_400_000
const move = 'e2e4'
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('spaces successful retrievals, caps long intervals, and treats an edited move as new', () => {
  let card = schedule(undefined, move, true, 0)
  expect(card.due).toBe(day)
  expect(schedule(card, move, true, day - 1)).toEqual(card)
  for (const days of [6, 15, 38, 95, 180, 180]) {
    const previous = card.due
    card = schedule(card, move, true, previous)
    expect(card.due - previous).toBe(days * day)
  }
  expect(schedule(card, 'd2d4', true, 50)).toMatchObject({ streak: 1, interval: day, due: day + 50 })
})

it('reschedules a lapse soon, without advancing for a revealed answer', () => {
  const card = schedule(undefined, move, true, 0)
  const lapse = schedule(card, move, false, day)
  expect(lapse).toMatchObject({ due: day + 600_000, streak: 0, lapses: 1 })
  expect(schedule(lapse, move, true, day + 1)).toEqual(lapse)
  expect(schedule(lapse, move, true, lapse.due)).toMatchObject({ interval: day, streak: 1, lapses: 1 })
})

it('picks the most overdue reachable prompt even on rare branches and skips changed answers', () => {
  const pack = fixture()
  add(pack, 'e4 e5 Nf3', 'main', 100)
  add(pack, 'e4 c5 c3', 'sideline', 1)
  const h = emptyHistory()
  expect(pickDue([pack], h)).toBeUndefined()
  const pos = add(pack, 'e4 c5').last
  h.cards[ROOT] = schedule(undefined, move, true, 100)
  h.cards[pos] = schedule(undefined, 'c2c3', false, 0)
  const opts = { dueFirst: true, mainOnly: false, includeRare: true }
  expect(pickLine([pack], h, opts, day * 2, () => 0)?.path[1]).toBe('c7c5')
  expect(pickLine([pack], h, { ...opts, mainOnly: true }, day * 2, () => 0)?.path[1]).toBe('e7e5')
  expect(pickLine([pack], h, { ...opts, dueFirst: false }, day * 2, () => 0)?.path[1]).toBe('e7e5')
  expect(totalDue([pack, pack], h, day * 2)).toBe(2)
  expect(pickDue([pack], h, 600_000)?.path[1]).toBe('c7c5')
  h.cards[pos]!.uci = 'g1f3'
  expect(isDue(h, pos, 'c2c3', day * 2)).toBe(false)
  expect(totalDue([pack], h, day * 2)).toBe(1)
})

it('serializes overlapping writes, keeps progress across reloads and bounds answer history', async () => {
  memoryStorage()
  vi.stubGlobal('navigator', {})
  const pack = fixture()
  add(pack, 'e4 c5 c3')
  const pos = add(pack, 'e4 c5').last
  expect(progress(pack, await loadHistory())).toEqual({ total: 2, due: 0, learned: 0, accuracy: null })
  await Promise.all([record(ROOT, move, true), record(pos, 'c2c3', false)])
  const h = await loadHistory()
  expect(progress(pack, h)).toEqual({ total: 2, due: 0, learned: 1, accuracy: 50 })
  expect(progress(pack, h, h.cards[pos]!.due).due).toBe(1)
  expect(progress(pack, h, h.cards[ROOT]!.due).due).toBe(2)
  h.attempts = Array(500).fill(h.attempts[0])
  await browser.storage.local.set({ 'trainer.history.v1': h })
  const next = await record(ROOT, move, false)
  expect(next.attempts).toHaveLength(500)
  expect(progress(pack, next).accuracy).toBe(98)
})

it('marks real-game departures due once without counting them as failed answers', async () => {
  const { local } = memoryStorage()
  const request = vi.fn(async (_name: string, run: () => Promise<void>) => run())
  vi.stubGlobal('navigator', { locks: { request } })
  vi.useFakeTimers().setSystemTime(120)
  const item = { key: ROOT, uci: move, id: 'game-1' }
  await dueToday([item, item])
  const h = await loadHistory()
  expect(h.attempts).toEqual([])
  expect(isDue(h, ROOT, move)).toBe(true)
  await record(ROOT, move, true)
  await dueToday([item])
  expect(isDue(await loadHistory(), ROOT, move)).toBe(false)
  expect(local.set).toHaveBeenCalledTimes(2)
  await dueToday([{ ...item, id: 'game-2' }])
  expect(isDue(await loadHistory(), ROOT, move)).toBe(true)
  expect(request).toHaveBeenCalledTimes(4)
})

it('grows intervals more slowly for cards that have lapsed, down to the SM-2 floor', () => {
  expect([0, 1, 2, 6, 20].map(ease)).toEqual([2.5, 2.3, 2.1, 1.3, 1.3])
  let card = schedule(undefined, move, false, 0)
  card = schedule(card, move, false, card.due)
  const gaps: number[] = []
  for (let i = 0; i < 4; i++) {
    const before = card.due
    card = schedule(card, move, true, before)
    gaps.push((card.due - before) / day)
  }
  // Two lapses: ease 2.1, so 1, 6, 13, 27 days.
  expect(gaps).toEqual([1, 6, 13, 27])
  expect(card).toMatchObject({ streak: 4, lapses: 2 })
  // A lapse always comes back within the same session.
  expect(schedule(card, move, false, 5).due).toBe(5 + RETRY)
})

it('after due cards, prefers lines that still teach a new card, then falls back to all lines', () => {
  const pack = fixture()
  add(pack, 'e4 e5 Nf3', 'main', 90)
  add(pack, 'e4 c5 c3', 'sideline', 10)
  const h = emptyHistory()
  const opts = { dueFirst: true, mainOnly: false, includeRare: true }
  const e5 = add(pack, 'e4 e5').last
  const c5 = add(pack, 'e4 c5').last
  h.cards[ROOT] = schedule(undefined, move, true, 0)
  h.cards[e5] = schedule(undefined, 'g1f3', true, 0)
  // Nothing is due at noon; only the 2...c5 line still has a new card.
  expect(isNew(h, c5, 'c2c3')).toBe(true)
  expect(pickLine([pack], h, opts, day / 2, () => 0)?.path[1]).toBe('c7c5')
  h.cards[c5] = schedule(undefined, 'c2c3', true, 0)
  expect(pickLine([pack], h, opts, day / 2, () => 0)?.path[1]).toBe('e7e5')
  expect(pickLine([pack], h, opts, day / 2, () => 0.95)?.path[1]).toBe('c7c5')
  // A card learned for another move counts as new again after an edit.
  h.cards[c5]!.uci = 'g1f3'
  expect(pickLine([pack], h, opts, day / 2, () => 0)?.path[1]).toBe('c7c5')
})

it('gives a rare trap a real share when rare lines are included', () => {
  const pack = fixture()
  add(pack, 'e4 e5 Nf3', 'main', 9900)
  add(pack, 'e4 b5 Bxb5', 'trap', 0)
  add(pack, 'e4 a6 d4', 'sideline', 0)
  const trap = nodeAt(pack, ['e2e4'])!.moves.find((e) => e.uci === 'b7b5')!
  expect(replyWeight(trap, 9900)).toBe(495)
  const share = candidates(pack).find((c) => c.path[1] === 'b7b5')!.weight
  expect(share).toBeCloseTo(495 / (9900 + 495 + 1), 6)
  expect(candidates(pack, { dueFirst: false, mainOnly: false, includeRare: false }).map((c) => c.path[1])).toEqual([
    'e7e5',
  ])
})

it('handles several departures from one game in a single call, then ignores that game', async () => {
  memoryStorage()
  vi.stubGlobal('navigator', {})
  vi.useFakeTimers().setSystemTime(1000)
  const pack = fixture()
  const a = add(pack, 'e4 e5 Nf3').last
  await dueToday([
    { key: ROOT, uci: move, id: 'g' },
    { key: a, uci: 'g1f3', id: 'g' },
  ])
  const h = await loadHistory()
  expect(isDue(h, ROOT, move)).toBe(true)
  expect(isDue(h, a, 'g1f3')).toBe(true)
  expect(h.seen).toEqual(['g'])
  await dueToday([{ key: a, uci: 'd2d4', id: 'g' }])
  expect((await loadHistory()).cards[a]!.uci).toBe('g1f3')
  await dueToday([])
})

it('treats a move into a position with no stored node as the end of a line, and tolerates junk history', async () => {
  const pack = fixture()
  pack.nodes[ROOT] = { moves: [{ uci: move, san: 'e4', next: 'missing', tag: 'main', weight: 1 }] }
  expect(lines(pack)).toEqual([{ pack, path: [move] }])
  expect(cards(pack)).toEqual([ROOT])
  const { data } = memoryStorage()
  data['trainer.history.v1'] = { cards: 3, attempts: 'x' }
  expect(await loadHistory()).toEqual(emptyHistory())
})

it('a real-game departure at a learned card resets its streak but keeps lapses and ease', async () => {
  memoryStorage()
  vi.stubGlobal('navigator', {})
  const start = 10 * day
  vi.useFakeTimers().setSystemTime(start)
  const h = emptyHistory()
  h.cards[ROOT] = { uci: move, streak: 3, interval: 14 * day, due: start + 5 * day, lapses: 1 }
  await browser.storage.local.set({ 'trainer.history.v1': h })
  await dueToday([{ key: ROOT, uci: move, id: 'game' }])
  expect((await loadHistory()).cards[ROOT]).toEqual({ ...h.cards[ROOT], due: start, streak: 0 })
  const gaps: number[] = []
  for (let i = 0; i < 3; i++) {
    const before = (await loadHistory()).cards[ROOT]!.due
    vi.setSystemTime(before)
    gaps.push(((await record(ROOT, move, true)).cards[ROOT]!.due - before) / day)
  }
  // One earlier lapse: ease 2.3, so 1, 6, then 14 days.
  expect(gaps).toEqual([1, 6, 14])
  expect((await loadHistory()).cards[ROOT]).toMatchObject({ streak: 3, lapses: 1 })
})

it('bounds stored cards, dropping not-due and least recently reviewed cards first', async () => {
  const card = (due: number, interval: number) => ({ uci: move, streak: 1, interval, due, lapses: 0 })
  const h = emptyHistory()
  h.cards.dueOld = card(10, 5)
  h.cards.oldReview = card(200, 190)
  h.cards.newReview = card(200, 50)
  h.cards.kept = card(150, 145)
  h.cards.recent = card(300, 10)
  pruneCards(h, 100, new Set(['kept']), 3)
  expect(Object.keys(h.cards).sort()).toEqual(['dueOld', 'kept', 'recent'])
  expect(pruneCards(h, 100, new Set(), 3).cards).toHaveProperty('dueOld')
  // When only due cards are left to drop, the oldest goes.
  h.cards.dueNew = card(90, 1)
  pruneCards(h, 100, new Set(['kept', 'recent']), 3)
  expect(Object.keys(h.cards).sort()).toEqual(['dueNew', 'kept', 'recent'])

  memoryStorage()
  vi.stubGlobal('navigator', {})
  const full = emptyHistory()
  for (let i = 0; i < MAX_CARDS; i++) full.cards[`pos ${i} w -`] = card(day * 1000 + i, day)
  await browser.storage.local.set({ 'trainer.history.v1': full })
  const after = await record(ROOT, move, true)
  expect(Object.keys(after.cards)).toHaveLength(MAX_CARDS)
  expect(after.cards[ROOT]?.streak).toBe(1)
  expect(after.cards['pos 0 w -']).toBeUndefined()
})

it('keeps different personal answers at a shared position without duplicating identical ones', async () => {
  memoryStorage()
  vi.stubGlobal('navigator', {})
  vi.useFakeTimers().setSystemTime(1000)
  const first = fixture(), second = fixture()
  add(first, 'e4')
  add(second, 'd4')
  const packs = [first, second, structuredClone(first)]
  const saved = await record(ROOT, 'e2e4', true)
  expect(isNew(saved, ROOT, 'd2d4')).toBe(true)
  await record(ROOT, 'd2d4', false)
  const mixed = await loadHistory()
  expect(progress(first, mixed)).toMatchObject({ learned: 1, accuracy: 100 })
  expect(progress(second, mixed)).toMatchObject({ learned: 0, accuracy: 0 })
  expect(isNew(mixed, ROOT, 'd2d4')).toBe(false)
  vi.advanceTimersByTime(day)
  expect(totalDue(packs, mixed)).toBe(2)
  expect(pickDue(packs, mixed)?.pack).toBe(second)
  await record(ROOT, 'd2d4', true)
  await dueToday([{ key: ROOT, uci: 'd2d4', id: 'new-game' }])
  expect(totalDue(packs, await loadHistory())).toBe(2)
  const next = await record(ROOT, 'e2e4', true)
  expect(next.cards[ROOT]?.interval).toBe(6 * day)
  expect(pickDue(packs, next)?.pack).toBe(second)
  expect(totalDue(packs, next)).toBe(1)
})

it('isolates malformed entries and still persists answers alongside valid progress', async () => {
  const { data } = memoryStorage()
  vi.stubGlobal('navigator', {})
  const card = schedule(undefined, move, true, 123)
  data['trainer.history.v1'] = {
    cards: { [ROOT]: card, invalid: null, broken: { uci: move } },
    attempts: [null], seen: [null, 'game'],
  }
  expect(await loadHistory()).toEqual({ cards: { [ROOT]: card }, attempts: [], seen: ['game'] })
  data['trainer.history.v1'] = { cards: [] }
  await record(ROOT, move, true)
  const reloaded = JSON.parse(JSON.stringify(await loadHistory()))
  expect(reloaded.cards[ROOT].streak).toBe(1)
})
