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

export class RateLimitError extends Error {
  constructor(readonly retryAfterMs: number) {
    super('Chess.com is rate limiting requests. Please try again later.')
    this.name = 'RateLimitError'
  }
}

type Mode = 'manual' | 'automatic'

async function request<T>(url: string, mode: Mode): Promise<T | null> {
  for (const retry of [false, true]) {
    const response = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      cache: mode === 'automatic' ? 'no-cache' : 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (response.status === 404) return null
    if (response.status === 429) {
      if (retry) break
      const after = response.headers.get('Retry-After') || ''
      const wait = /^\d+$/.test(after) ? Number(after) * 1000 : Date.parse(after) - Date.now()
      const delay = Number.isFinite(wait) && wait > 0 ? wait : RETRY_MS
      // A service worker can be suspended mid-delay. Let the caller reschedule.
      if (mode === 'automatic') throw new RateLimitError(delay)
      await new Promise((resolve) => setTimeout(resolve, Math.max(RETRY_MS, delay)))
      continue
    }
    if (!response.ok) throw new Error(`Chess.com returned HTTP ${response.status}. Try again later.`)
    return (await response.json()) as T
  }
  throw new Error('Chess.com is rate limiting requests. Please try again later.')
}

// Serialize lookups across the popup, automatic checks and review tabs.
// Also use a local queue for environments without Web Locks.
let pending: Promise<void> = Promise.resolve()
function read<T>(url: string, mode: Mode = 'manual'): Promise<T | null> {
  const run = () => request<T>(url, mode)
  const result = pending.then(async () =>
    typeof browser !== 'undefined' && globalThis.navigator?.locks
      ? await navigator.locks.request('chesscom-pubapi', run)
      : await run(),
  )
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

async function monthlyGames(profile: string, month: Date, mode: Mode): Promise<ArchiveGame[]> {
  const path = month.toISOString().slice(0, 7).replace('-', '/')
  const archive = await read<{ games: ArchiveGame[] }>(profile + '/games/' + path, mode)
  if (!archive) return []
  if (!Array.isArray(archive.games)) throw new Error('Invalid response from the game archive.')
  return archive.games
}

async function lookup(username: string, id?: string): Promise<ArchiveGame | null> {
  const profile = profileUrl(username)
  const now = new Date()
  for (const offset of [0, 1]) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1))
    let match: ArchiveGame | null = null
    for (const game of await monthlyGames(profile, month, 'manual')) {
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

/** Poll the current and, at a UTC boundary, previous archive. Both bounds are Unix seconds. */
export async function recentGames(
  username: string,
  since: number,
  now: number,
  knownIds?: ReadonlySet<string>,
): Promise<ArchiveGame[]> {
  const profile = profileUrl(username)
  const name = username.trim().toLowerCase()
  const end = new Date(now * 1000)
  if (!Number.isFinite(since) || !Number.isFinite(end.getTime()) || since > now) return []

  const matches = new Map<string, ArchiveGame>()
  for (const offset of [0, 1]) {
    const month = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - offset, 1))
    for (const game of await monthlyGames(profile, month, 'automatic')) {
      if (!Number.isInteger(game?.end_time) || game.end_time <= 0 || game.end_time > now) continue
      // Include an older watched ID so the caller can stop polling for it.
      if (game.end_time < since && !knownIds?.size) continue
      if (game.rules !== 'chess' || typeof game.pgn !== 'string' || !game.pgn.trim()) continue
      if (
        ![game.white, game.black].some(
          (side) => typeof side?.username === 'string' && side.username.toLowerCase() === name,
        )
      )
        continue
      const ref = parseGameUrl(game.url)
      if (!ref || (game.end_time < since && !knownIds?.has(ref.gameId))) continue
      const previous = matches.get(ref.gameId)
      if (!previous || game.end_time > previous.end_time) matches.set(ref.gameId, game)
    }
    if (since * 1000 >= month.getTime()) break
  }
  return [...matches.values()].sort((a, b) => b.end_time - a.end_time)
}
