import { REQUEST_TIMEOUT_MS, RETRY_MS } from './config'
import { parseGameUrl } from './game-id'

type Player = { username: string; rating: number; result: string }
export interface ArchiveGame {
  url: string
  pgn: string
  rules: string
  end_time: number
  time_class: string
  white: Player
  black: Player
}

function profileUrl(username: string) {
  const name = username.trim().toLowerCase()
  if (!/^[a-z0-9_-]+$/.test(name)) throw new Error('Enter a valid Chess.com username.')
  return 'https://api.chess.com/pub/player/' + name
}

async function request<T>(url: string): Promise<T | null> {
  for (const retry of [false, true]) {
    const response = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (response.status === 404) return null
    if (response.status === 429) {
      if (retry) break
      const after = response.headers.get('Retry-After') || ''
      const wait = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()
      await new Promise((resolve) => setTimeout(resolve, Math.max(RETRY_MS, wait || 0)))
      continue
    }
    if (!response.ok) throw new Error(`Chess.com returned HTTP ${response.status}. Try again later.`)
    return (await response.json()) as T
  }
  throw new Error('Chess.com is rate limiting requests. Please try again later.')
}

// Serialize reads in this page, including retries, even when controls are clicked twice.
let pending: Promise<void> = Promise.resolve()
function read<T>(url: string): Promise<T | null> {
  const result = pending.then(() => request<T>(url))
  pending = result.then(
    () => {},
    () => {},
  )
  return result
}

export async function validateUsername(username: string) {
  const data = await read<{ username: string }>(profileUrl(username))
  if (!data?.username) throw new Error('Chess.com username not found.')
  return data.username
}

async function lookup(username: string, id?: string): Promise<ArchiveGame | null> {
  const profile = profileUrl(username)
  const now = new Date()
  for (const offset of [0, 1]) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1))
    const archive = await read<{ games: ArchiveGame[] }>(
      profile + '/games/' + month.toISOString().slice(0, 7).replace('-', '/'),
    )
    if (!archive) continue
    if (!Array.isArray(archive.games)) throw new Error('Invalid response from the game archive.')
    let match: ArchiveGame | null = null
    for (const game of archive.games) {
      if (!game.end_time) continue
      const ref = parseGameUrl(game.url)
      if (!ref || (id !== undefined && ref.gameId !== id)) continue
      if (!match || game.end_time > match.end_time) match = game
    }
    if (!match) continue
    if (match.rules !== 'chess') throw new Error('Only standard chess is supported.')
    if (!match.pgn) throw new Error('This game has no PGN in the archive yet.')
    return match
  }
  return null
}

export function findGame(username: string, gameId: string) {
  return lookup(username, gameId)
}

export function lastGame(username: string) {
  return lookup(username)
}
