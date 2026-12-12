import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { findGame, lastGame, validateUsername, type ArchiveGame } from '../src/lib/chesscom-api'
import { RETRY_MS } from '../src/lib/config'

// Three unmodified game records from https://api.chess.com/pub/player/hikaru/games/2024/01
const sample: { games: ArchiveGame[] } = JSON.parse(
  readFileSync(new URL('./fixtures/archive-sample.json', import.meta.url), 'utf8'),
)
const mockFetch = vi.fn<typeof fetch>()
const player = 'https://api.chess.com/pub/player/hikaru'

describe('public finished game archive', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-31T23:30:00Z'))
    vi.stubGlobal('fetch', mockFetch.mockReset())
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('looks up a real, finished game by exact ID and normalizes the player name', async () => {
    mockFetch.mockResolvedValueOnce(Response.json(sample))
    expect(await findGame(' Hikaru ', '100122095751')).toEqual(sample.games[1])
    expect(mockFetch).toHaveBeenCalledExactlyOnceWith(
      player + '/games/2025/01',
      expect.objectContaining({ credentials: 'omit', redirect: 'error' }),
    )
  })

  it('looks in the preceding UTC month including over a year boundary', async () => {
    mockFetch
      .mockResolvedValueOnce(Response.json({ games: [sample.games[0]] }))
      .mockResolvedValueOnce(Response.json(sample))
    expect(await findGame('HIKARU', '100122095751')).toEqual(sample.games[1])
    expect(mockFetch.mock.calls.map(([url]) => url)).toEqual([
      player + '/games/2025/01',
      player + '/games/2024/12',
    ])
  })

  it('ignores a suffix collision, missing archive and unfinished entry', async () => {
    mockFetch
      .mockResolvedValueOnce(
        Response.json({
          games: [
            ...sample.games,
            { ...sample.games[0], url: 'https://www.chess.com/game/live/5751', end_time: 0 },
          ],
        }),
      )
      .mockResolvedValueOnce(new Response('', { status: 404 }))
    expect(await findGame('Hikaru', '5751')).toBeNull()
  })

  it('rejects a game with nonstandard rules', async () => {
    mockFetch.mockResolvedValueOnce(
      Response.json({ games: [{ ...sample.games[1], rules: 'chess960' }] }),
    )
    await expect(findGame('Hikaru', '100122095751')).rejects.toThrow('Only standard chess is supported.')
  })

  it('selects the latest end time regardless of archive order', async () => {
    mockFetch
      .mockResolvedValueOnce(Response.json({ games: [] }))
      .mockResolvedValueOnce(Response.json({ games: [...sample.games].reverse() }))
    expect(await lastGame('Hikaru')).toEqual(sample.games[2])
  })

  it('validates a username against the profile endpoint', async () => {
    mockFetch
      .mockResolvedValueOnce(Response.json({ username: 'Hikaru' }))
      .mockResolvedValueOnce(new Response('', { status: 404 }))
    expect(await validateUsername('Hikaru')).toBe('Hikaru')
    expect(mockFetch.mock.calls[0]?.[0]).toBe(player)
    await expect(validateUsername('unknown')).rejects.toThrow('not found')
  })

  it.each(['', '../foo', 'alice?a=1', 'bob#frag', 'x%2F', 'bad name'])(
    'rejects unsafe username %s',
    async (name) => {
      await expect(validateUsername(name)).rejects.toThrow('valid')
      expect(mockFetch).not.toHaveBeenCalled()
    },
  )

  it('backs off once, then lets the next queued request proceed', async () => {
    mockFetch
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(Response.json(sample))
    const first = expect(lastGame('A')).rejects.toThrow('rate limiting')
    const second = lastGame('Hikaru')
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await first
    expect(await second).toEqual(sample.games[2])
    expect(mockFetch).toHaveBeenCalledTimes(3)
  })
})
