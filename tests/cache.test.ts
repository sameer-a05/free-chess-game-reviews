import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getReview, listReviews, pgnId, saveReview } from '../src/lib/cache'
import { CACHE_BYTES, CACHE_MAX_GAMES, CACHE_VERSION } from '../src/lib/config'
import type { Review } from '../src/lib/types'
import { annotate } from '../src/lib/types'
import { parsePgn } from '../src/lib/pgn'

const game = parsePgn('1. e4 1-0')
const before = { depth: 18, scoreType: 'cp' as const, score: 10, bestMoveUci: 'e2e4', pv: ['e2e4'] }
const after = { ...before, bestMoveUci: 'e7e5', pv: ['e7e5'] }
const review: Review = {
  ...game,
  depth: 18,
  plies: [annotate(game.plies[0]!, before, after)],
  accuracy: { white: 100, black: 0 },
}

describe('review cache', () => {
  let data: Record<string, unknown>
  beforeEach(() => {
    data = { username: 'Alice' }
    vi.stubGlobal('browser', {
      storage: {
        local: {
          get: async (key: string | null) => (key === null ? { ...data } : { [key]: data[key] }),
          set: async (updates: object) => Object.assign(data, updates),
          remove: async (keys: string[]) => keys.forEach((k) => delete data[k]),
        },
      },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('uses SHA-256 for pasted games, separate from site IDs', async () => {
    expect(await pgnId('abc')).toBe(
      'pgn-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
    expect(await pgnId('1. d4 1-0')).not.toBe(await pgnId('1. e4 1-0'))
  })

  it('coordinates writes and replaces the old depth without duplicating the game', async () => {
    const request = vi.fn(async (_lock: string, write: () => Promise<void>) => write())
    vi.stubGlobal('navigator', { locks: { request } })
    expect(await getReview('42')).toBeUndefined()
    await saveReview('42', review)
    expect(await getReview('42')).toMatchObject(review)
    await saveReview('42', { ...review, depth: 22 })
    expect(request).toHaveBeenCalledTimes(2)
    expect(data['review:42']).toMatchObject({
      version: CACHE_VERSION,
      createdAt: expect.any(Number),
      depth: 22,
    })
    expect(await listReviews()).toHaveLength(1)
  })

  it('ignores obsolete and incomplete records and removes them on the next save', async () => {
    data['review:expired'] = { ...review, createdAt: 1, version: 1 }
    data['review:partial'] = { version: CACHE_VERSION }
    expect(await getReview('expired')).toBeUndefined()
    expect(await listReviews()).toEqual([])
    await saveReview('42', review)
    expect(Object.keys(data).sort()).toEqual(['review:42', 'username'])
  })

  it('upgrades 1.2.1 reviews in memory without rerunning Stockfish, changing raw scores or evicting them', async () => {
    const old = parsePgn('1. e4 e5 1-0')
    const plies = old.plies.map((move, i) => {
      const ply = annotate(move, i === 0 ? before : after, after)
      delete ply.displayGrade
      delete ply.openingName
      return ply
    })
    const legacy = { ...review, plies, createdAt: 1, version: 2 }
    data['review:old'] = legacy
    const restored = await getReview('old')
    expect(restored).toMatchObject({ ...legacy, version: 3 })
    expect(restored?.plies.map((ply) => ply.displayGrade)).toEqual(['Book', 'Book'])
    expect(restored?.plies.map((ply) => ply.label)).toEqual(['Best', 'Best'])
    expect(plies[0]?.displayGrade).toBeUndefined()
    expect(await listReviews()).toEqual([restored])
    await saveReview('new', review)
    expect(data['review:old']).toEqual(legacy)
    expect(await getReview('old')).toEqual(restored)
    expect(await listReviews()).toHaveLength(2)
  })

  it('falls back to reanalysis when a v2 raw score is missing and keeps the pasted PGN', async () => {
    const { previousPgn } = await import('../src/lib/cache')
    const pgn = '1. e4 1-0'
    const id = await pgnId(pgn)
    data['review:' + id] = {
      ...review, createdAt: 1, version: 2, pgn,
      plies: [{ ...review.plies[0], evalAfter: undefined }],
    }
    expect(await getReview(id)).toBeUndefined()
    expect(await listReviews()).toEqual([])
    await saveReview('new', review)
    expect(await previousPgn(id)).toBe(pgn)
  })

  it('evicts by timestamp, independent of insertion order, and preserves settings', async () => {
    for (let i = CACHE_MAX_GAMES; i > 0; i--) {
      data['review:' + i] = { ...review, version: CACHE_VERSION, createdAt: i }
    }
    await saveReview('new', { ...review, depth: 22 })
    expect(await getReview('1')).toBeUndefined()
    expect(await getReview('2')).toBeDefined()
    const list = await listReviews()
    expect(list).toHaveLength(CACHE_MAX_GAMES)
    expect(list[0]?.depth).toBe(22)
    expect(data.username).toBe('Alice')
  })

  it('counts UTF-8 bytes and settings toward the budget', async () => {
    data['review:old'] = { ...review, version: CACHE_VERSION, createdAt: 1 }
    // Reserve space for a single new record, plus small keys and timestamps.
    const one = new TextEncoder().encode(JSON.stringify(review)).length
    data.setting = 'é'.repeat(Math.floor((CACHE_BYTES - one - 450) / 2))
    await saveReview('new', review)
    expect(await getReview('old')).toBeUndefined()
    expect(await getReview('new')).toBeDefined()
    expect(data.setting).toBeDefined()
  })

  it('preserves previous games when a single new game cannot fit', async () => {
    await saveReview('old', review)
    await expect(
      saveReview('new', { ...review, headers: { Event: 'x'.repeat(CACHE_BYTES) } }),
    ).rejects.toThrow('large')
    expect(await getReview('old')).toBeDefined()
  })
})
it('recovers a previously analyzed PGN only when the digest still matches', async () => {
  const { previousPgn } = await import('../src/lib/cache')
  const pgn = '1. e4 1-0'
  vi.stubGlobal('browser', {
    storage: { local: { get: async (key: string) => ({ [key]: { version: 0, pgn } }) } },
  })
  try {
    expect(await previousPgn(await pgnId(pgn))).toBe(pgn)
    expect(await previousPgn(await pgnId('1. d4 1-0'))).toBeUndefined()
  } finally {
    vi.unstubAllGlobals()
  }
})
