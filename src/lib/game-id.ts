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
  return { gameId: match[2]!, gameType: gameType === 'live' || gameType === 'daily' ? gameType : 'unknown' }
}
