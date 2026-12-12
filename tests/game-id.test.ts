import { describe, expect, it } from 'vitest'
import { parseGameUrl } from '../src/lib/game-id'

describe('Chess.com game URLs', () => {
  it.each([
    ['/game/live/123', 'live'],
    ['/game/daily/123/', 'daily'],
    ['/game/123', 'unknown'],
    ['/analysis/game/live/123?tab=analysis#42', 'live'],
    ['/analysis/game/daily/123/#2', 'daily'],
  ])('accepts %s', (path, gameType) => {
    expect(parseGameUrl('https://www.chess.com' + path)).toEqual({ gameId: '123', gameType })
  })

  it.each([
    '/play/online',
    '/play/online?return=/game/live/123',
    '/',
    '/member/alice',
    '/game/live/12abc',
    '/game/live/123/other',
    '/game/live/',
    '/analysis/game/123',
    '/game/960/123',
    '/x/game/daily/123',
    '/games/123',
  ])('ignores %s', (path) => {
    expect(parseGameUrl('https://www.chess.com' + path)).toBeNull()
  })

  it.each([
    'invalid',
    'http://www.chess.com/game/live/123',
    'https://www.chess.com.example/game/live/123',
    'https://example.org/game/live/123',
    'https://www.chess.com@evil.example/game/daily/123',
  ])('rejects untrusted URL %s', (value) => expect(parseGameUrl(value)).toBeNull())
})
