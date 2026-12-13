import { beforeEach, afterEach, it, vi, expect } from 'vitest'
import { AUTO_ALARM, checkGames } from '../src/lib/auto-review'
import { AUTO_GRACE_SECONDS, AUTO_INTERVAL_SECONDS, AUTO_RETRY_SECONDS } from '../src/lib/config'
import type { WatchState } from '../src/lib/watch'

const live = { gameType: 'live', gameId: '1234' } as const
const start = Date.UTC(2026, 3, 10, 12, 0, 0)
const record = {
  url: 'https://www.chess.com/game/live/1234',
  rules: 'chess',
  end_time: start / 1000,
  pgn: '1. f3 e5 2. g4 Qh4# 0-1',
  white: { username: 'Pat' },
  black: { username: 'Kim' },
}
const fixture = () => Response.json({ games: [record] })
let local: { username?: string; autoReview?: boolean }
let session: { autoState?: WatchState } & Record<string, unknown>
const fetcher = vi.fn<typeof fetch>()
const open = vi.fn()
const clear = vi.fn()
const schedule = vi.fn()
function advance(seconds: number) {
  vi.setSystemTime(start + seconds * 1000)
}
beforeEach(() => {
  vi.useFakeTimers()
  advance(0)
  vi.resetAllMocks()
  local = { username: 'Pat' }
  session = {}
  vi.stubGlobal(
    'fetch',
    fetcher.mockImplementation(async () => fixture()),
  )
  vi.stubGlobal('browser', {
    storage: {
      local: { get: async () => ({ ...local }), getBytesInUse: async () => 0 },
      session: {
        get: async () => structuredClone(session),
        set: async (data: object) => Object.assign(session, structuredClone(data)),
        remove: async (k: string) => delete session[k],
      },
    },
    runtime: { getURL: (path: string) => 'chrome-extension://test' + path },
    tabs: { create: open },
    alarms: { create: schedule, get: async () => undefined, clear },
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('stays idle without a saved name and clears watches on opt-out', async () => {
  local = {}
  await checkGames(live)
  local = { username: 'Pat', autoReview: false }
  await checkGames(live)
  expect(fetcher).not.toHaveBeenCalled()
  expect(schedule).not.toHaveBeenCalled()
  expect(clear).toHaveBeenCalledWith(AUTO_ALARM)
  expect(session.autoState).toBeUndefined()
})
it('serializes concurrent page signals and never includes the PGN in a tab URL', async () => {
  await Promise.all([checkGames(live), checkGames(live), checkGames('online')])
  expect(fetcher).toHaveBeenCalledOnce()
  expect(open).toHaveBeenCalledOnce()
  const details = open.mock.calls[0]![0]
  expect(details.active).toBe(false)
  const target = new URL(details.url)
  expect(target.searchParams.get('gameId')).toBe(live.gameId)
  expect(target.searchParams.has('pgn')).toBe(false)
  expect(session['transfer:' + target.searchParams.get('ticket')]).toMatchObject({
    pgn: record.pgn,
    fetchMs: 0,
    archiveWaitMs: 0,
  })
  advance(AUTO_INTERVAL_SECONDS + 1)
  await checkGames()
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(open).toHaveBeenCalledOnce()
})
it('waits for a long Retry-After and retries without any further page signals', async () => {
  fetcher.mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'retry-after': '150' } }),
  )
  await checkGames(live)
  advance(149)
  await checkGames()
  expect(fetcher).toHaveBeenCalledOnce()
  expect(open).not.toHaveBeenCalled()
  advance(150)
  await checkGames()
  expect(open).toHaveBeenCalledOnce()
  const ticket = new URL(open.mock.calls[0]![0].url).searchParams.get('ticket')
  expect(session['transfer:' + ticket]).toMatchObject({ archiveWaitMs: 150000, fetchMs: 0 })
  expect(session.autoState?.watches).toHaveLength(0)
})
it('does not flood a failing API or retry beyond the grace period', async () => {
  fetcher.mockRejectedValueOnce(new Error('offline'))
  await checkGames(live)
  advance(AUTO_RETRY_SECONDS - 1)
  await checkGames()
  advance(AUTO_GRACE_SECONDS)
  await checkGames()
  expect(fetcher).toHaveBeenCalledOnce()
  expect(session.autoState?.watches).toHaveLength(0)
  expect(open).not.toHaveBeenCalled()
})
it('discards an archive response if the username changes during the request', async () => {
  fetcher.mockImplementationOnce(async () => {
    local.username = 'Kim'
    return fixture()
  })
  await checkGames(live)
  await checkGames()
  expect(open).not.toHaveBeenCalled()
  expect(session.autoState?.username).toBe('kim')
  expect(session.autoState?.watches).toHaveLength(0)
})
it('ignores unfinished movetext and opens a completed update on the next check', async () => {
  fetcher.mockResolvedValueOnce(Response.json({ games: [{ ...record, pgn: '1. e4 *' }] }))
  await checkGames(live)
  expect(open).not.toHaveBeenCalled()
  advance(AUTO_INTERVAL_SECONDS)
  await checkGames()
  expect(open).toHaveBeenCalledOnce()
})
it('does not duplicate a manual review already running', async () => {
  session['opened:1234'] = true
  await checkGames(live)
  expect(open).not.toHaveBeenCalled()
})

it('stops checking a historical game without opening it', async () => {
  fetcher.mockResolvedValueOnce(
    Response.json({ games: [{ ...record, end_time: record.end_time - 86400 }] }),
  )
  await checkGames(live)
  advance(AUTO_INTERVAL_SECONDS + 1)
  await checkGames(live)
  expect(fetcher).toHaveBeenCalledOnce()
  expect(session.autoState?.watches).toHaveLength(0)
  expect(open).not.toHaveBeenCalled()
})
