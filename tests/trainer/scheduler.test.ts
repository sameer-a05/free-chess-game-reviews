import { afterEach, expect, it, vi } from 'vitest'
import {
  ROOT,
  dueToday,
  emptyHistory,
  isDue,
  loadHistory,
  pickDue,
  pickLine,
  progress,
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
