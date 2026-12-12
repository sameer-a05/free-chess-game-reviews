export type GameType = 'live' | 'daily' | 'unknown'

export interface GameRef {
  gameId: string
  gameType: GameType
}

/** Keep the ID as a string so matching never loses precision. */
export function parseGameUrl(value: string): GameRef | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.origin !== 'https://www.chess.com' || url.username || url.password) return null

  const match = /^\/(?:(?:analysis\/)?game\/(live|daily)\/|game\/)(\d+)\/?$/.exec(url.pathname)
  if (!match) return null
  const gameType = match[1]
  return {
    gameId: match[2]!,
    gameType: gameType === 'live' || gameType === 'daily' ? gameType : 'unknown',
  }
}

// Use only the public 8-character identifier. Never forward a private player suffix.
export function parseLichessUrl(value: string) {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.origin !== 'https://lichess.org' || url.username || url.password) return null
  const match = /^\/(?:game\/)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black))?\/?$/.exec(
    url.pathname,
  )
  if (
    !match ||
    [
      'analysis',
      'training',
      'practice',
      'features',
      'password',
      'calendar',
      'insights',
      'streamer',
      'chess960',
      'tutor',
      'chessbas',
      'keyboard',
      'classroo',
    ].includes(match[1]!)
  )
    return null
  return { gameId: 'li-' + match[1], gameType: 'lichess' as const }
}

export const siteGame = (url: string) => parseGameUrl(url) ?? parseLichessUrl(url)

// Never start automatic lookups for analysis pages, spectator sites or arbitrary links.
// The play lobby can remain at this URL throughout a game. It gets no injected UI.
export function playTarget(url: string): GameRef | 'online' | undefined {
  if (!URL.canParse(url)) return
  const parsed = new URL(url)
  if (parsed.origin !== 'https://www.chess.com' || parsed.username || parsed.password) return
  if (/^\/play\/online\/?$/.test(parsed.pathname)) return 'online'
  if (parsed.pathname.startsWith('/game/')) return parseGameUrl(url) ?? undefined
}
