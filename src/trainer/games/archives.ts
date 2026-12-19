// Reads recent finished games from public archives the extension already has host
// access to. Called only from a user-triggered refresh. No live game pages.
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { recentGames } from '../../lib/chesscom-api'
import { REQUEST_TIMEOUT_MS } from '../../lib/config'
import { parseGameUrl } from '../../lib/game-id'
import { parsePgn } from '../../lib/pgn'
import { gameFor, KEEP_PLIES, type Game } from './report'

/** Games read per account and refresh. */
export const MAX_FETCH = 100
const DAYS = 62

/** The current and previous Chess.com month, newest first. */
export async function chesscomGames(username: string, now = Date.now()): Promise<Game[]> {
  const seconds = Math.floor(now / 1000)
  const archive = await recentGames(username, seconds - DAYS * 86_400, seconds)
  const games: Game[] = []
  for (const item of archive) {
    if (games.length >= MAX_FETCH) break
    const ref = parseGameUrl(item.url)
    if (!ref) continue
    let parsed
    try {
      parsed = parsePgn(item.pgn)
    } catch {
      continue
    }
    const game = gameFor(parsed, username, 'chesscom:' + ref.gameId, item.end_time * 1000)
    if (game) games.push(game)
  }
  return games
}

const LICHESS_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,29}$/
export function validLichessName(name: string) {
  return LICHESS_NAME.test(name.trim())
}

const finished = new Set(['mate', 'resign', 'stalemate', 'timeout', 'draw', 'outoftime'])

interface LichessGame {
  id?: unknown
  variant?: unknown
  status?: unknown
  initialFen?: unknown
  moves?: unknown
  lastMoveAt?: unknown
  createdAt?: unknown
  players?: { white?: { user?: { name?: unknown } }; black?: { user?: { name?: unknown } } }
}

/** Converts one record of the Lichess user game export (NDJSON) to a cached game. */
export function lichessGame(record: LichessGame, username: string): Game | undefined {
  const name = username.trim().toLowerCase()
  if (typeof record.id !== 'string' || !/^[a-zA-Z0-9]{8}$/.test(record.id)) return
  if (record.variant !== 'standard' || !finished.has(String(record.status))) return
  if (record.initialFen !== undefined && record.initialFen !== DEFAULT_POSITION) return
  if (typeof record.moves !== 'string' || !record.moves.trim()) return
  const white = String(record.players?.white?.user?.name ?? '').toLowerCase() === name
  const black = String(record.players?.black?.user?.name ?? '').toLowerCase() === name
  if (white === black) return
  const board = new Chess()
  const moves: string[] = []
  try {
    for (const san of record.moves.trim().split(/\s+/).slice(0, KEEP_PLIES)) moves.push(board.move(san).lan)
  } catch {
    return
  }
  const end = Number(record.lastMoveAt ?? record.createdAt)
  return {
    id: 'lichess:' + record.id,
    color: white ? 'w' : 'b',
    moves,
    ...(Number.isFinite(end) && end > 0 && { end }),
  }
}

/** The latest finished games of a Lichess account from its public export. */
export async function lichessGames(username: string): Promise<Game[]> {
  const name = username.trim()
  if (!validLichessName(name)) throw new Error('Enter a valid Lichess username.')
  const query = `?max=${MAX_FETCH}&finished=true&moves=true&clocks=false&evals=false&opening=false&literate=false`
  const response = await fetch('https://lichess.org/api/games/user/' + encodeURIComponent(name.toLowerCase()) + query, {
    headers: { Accept: 'application/x-ndjson' },
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (response.status === 404) throw new Error('Lichess username not found.')
  if (response.status === 429) throw new Error('Lichess is rate limiting requests. Please try again later.')
  if (!response.ok) throw new Error(`Lichess returned HTTP ${response.status}. Try again later.`)
  const games: Game[] = []
  for (const text of (await response.text()).split('\n')) {
    if (!text.trim()) continue
    let record: LichessGame
    try {
      record = JSON.parse(text) as LichessGame
    } catch {
      continue
    }
    const game = lichessGame(record, name)
    if (game) games.push(game)
  }
  return games
}
