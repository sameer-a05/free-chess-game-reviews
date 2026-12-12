import { describe, expect, it } from 'vitest'
import { AUTO_ARRIVAL_SECONDS, AUTO_GRACE_SECONDS, AUTO_HISTORY_LIMIT } from '../src/lib/config'
import { playTarget } from '../src/lib/game-id'
import { watchState, updateWatches, markOpened, matchesWatch } from '../src/lib/watch'

const url = 'https://www.chess.com'
const live = { gameType: 'live', gameId: '1234' } as const
const daily = { gameType: 'daily', gameId: '1234' } as const
const now = 2_000_000

describe('automatic game selection', () => {
  it('only watches supported Chess.com play and game URLs', () => {
    expect(playTarget(url + '/play/online/?foo=1')).toBe('online')
    expect(playTarget(url + '/game/live/1234#end')).toEqual(live)
    expect(playTarget(url + '/game/daily/1234')).toEqual(daily)
    expect(playTarget(url + '/game/1234')).toEqual({ ...live, gameType: 'unknown' })
    for (const other of [
      url + '/analysis/game/live/1234',
      url + '/member/user',
      url + '/play/computer',
      url + '/game/live/1234/x',
      'https://www.chess.com.example.com/play/online',
      'https://lichess.org/abcdef56',
      'bad',
    ]) {
      expect(playTarget(other)).toBeUndefined()
    }
  })
  it('matches only the requested ID and permits a short post-game redirect', () => {
    const s = watchState('name')
    updateWatches(s, now, live)
    expect(matchesWatch(s, live, now - AUTO_ARRIVAL_SECONDS)).toBe(true)
    expect(matchesWatch(s, live, now - AUTO_ARRIVAL_SECONDS - 1)).toBe(false)
    expect(matchesWatch(s, daily, now)).toBe(false)
    expect(matchesWatch(s, { ...live, gameId: '12345' }, now)).toBe(false)
  })
  it('tracks new live finishes from the lobby with no older result or daily match', () => {
    const s = watchState('name')
    updateWatches(s, now, 'online')
    updateWatches(s, now + 60, 'online')
    expect(s.watches).toHaveLength(1)
    expect(matchesWatch(s, live, now - 1)).toBe(false)
    expect(matchesWatch(s, live, now + 1)).toBe(true)
    expect(matchesWatch(s, daily, now + 1)).toBe(false)
    markOpened(s, live.gameId)
    updateWatches(s, now + 90, live)
    expect(matchesWatch(s, live, now + 90)).toBe(false)
    expect(matchesWatch(s, { ...live, gameId: '2345' }, now + 90)).toBe(true)
    expect(s.watches).toHaveLength(1)
  })
  it('stops late checks, starts a fresh visit and isolates different users', () => {
    const s = watchState('name')
    updateWatches(s, now, 'online')
    updateWatches(s, now + AUTO_GRACE_SECONDS)
    expect(s.watches).toHaveLength(0)
    updateWatches(s, now + AUTO_GRACE_SECONDS + 1, 'online')
    expect(matchesWatch(s, live, now)).toBe(false)
    expect(watchState('name', s)).toBe(s)
    expect(watchState('different', s).watches).toHaveLength(0)
  })
  it('keeps only a bounded list of handled IDs after the last tab leaves', () => {
    const s = watchState('name')
    for (let i = 0; i <= AUTO_HISTORY_LIMIT; i++) {
      updateWatches(s, now, { ...live, gameId: String(i) })
      markOpened(s, String(i))
    }
    expect(s.watches).toHaveLength(0)
    expect(s.opened).toHaveLength(AUTO_HISTORY_LIMIT)
    expect(s.opened).not.toContain('0')
  })
})
