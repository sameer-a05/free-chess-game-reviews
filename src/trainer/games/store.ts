// Local snapshot of recent finished games for the repertoire report.
// Archive traffic happens only in refresh(), which the owner starts with a button.
import { dueToday } from '../lib'
import { locked } from '../lib/storage'
import type { Pack } from '../types'
import { chesscomGames, lichessGames, validLichessName } from './archives'
import { reportFor, type Game, type Report } from './report'

export const STORAGE = 'trainer.games.v1'
/** Cached games across both sites, newest first. */
export const MAX_GAMES = 200

export interface Snapshot {
  /** Lichess username, if the owner added one in the report. */
  lichess?: string
  /** Accounts the cached games belong to. */
  accounts?: { chesscom?: string; lichess?: string }
  updated?: number
  games: Game[]
}

const samePlayer = (a?: string, b?: string) => !!a && a.toLowerCase() === b?.toLowerCase()

// Only show games owned by the currently configured player for their site. This
// also handles older snapshots left behind by a username change in the popup.
function filterAccounts(snapshot: Snapshot, account: { chesscom: string; lichess: string }) {
  const cached = snapshot.accounts
  const keepChess = samePlayer(cached?.chesscom, account.chesscom)
  const keepLichess = samePlayer(cached?.lichess, account.lichess)
  snapshot.games = snapshot.games.filter((game) =>
    game.id.startsWith('chesscom:') ? keepChess : game.id.startsWith('lichess:') && keepLichess,
  )
  if (!keepChess) delete cached?.chesscom
  if (!keepLichess) delete cached?.lichess
  if (!keepChess && !keepLichess) delete snapshot.updated
  return snapshot
}

/** Read the username and report in one storage operation so the labels match the games. */
export async function loadReport() {
  const data = await browser.storage.local.get([STORAGE, 'username'])
  const value = data[STORAGE] as Partial<Snapshot> | undefined
  const account = {
    chesscom: typeof data.username === 'string' ? data.username.trim() : '',
    lichess: typeof value?.lichess === 'string' ? value.lichess.trim() : '',
  }
  const snapshot = filterAccounts({ ...value, games: Array.isArray(value?.games) ? value.games : [] }, account)
  return { snapshot, account }
}

export async function loadSnapshot(): Promise<Snapshot> {
  return (await loadReport()).snapshot
}

async function save(snapshot: Snapshot) {
  await browser.storage.local.set({ [STORAGE]: snapshot })
}

/** Saves the optional Lichess username, or clears it together with its stored games. No network. */
export async function setLichess(name: string): Promise<Snapshot> {
  const value = name.trim()
  if (value && !validLichessName(value)) throw new Error('Enter a valid Lichess username.')
  return locked(STORAGE, async () => {
    const { snapshot, account } = await loadReport()
    if (value) snapshot.lichess = value
    else delete snapshot.lichess
    filterAccounts(snapshot, { ...account, lichess: value })
    await save(snapshot)
    return snapshot
  })
}

export class NoAccountError extends Error {
  constructor() {
    super('Save your Chess.com username in the extension popup, or add a Lichess username below, to compare your games with your repertoire.')
    this.name = 'NoAccountError'
  }
}

export interface Refreshed {
  snapshot: Snapshot
  report: Report
  /** Archive problems that did not stop the refresh, in plain words. */
  warnings: string[]
}

const failure = (site: string, e: unknown) =>
  site + ': ' + (e instanceof Error ? e.message : 'could not read recent games. Please retry.')

/** Reads recent games, stores a bounded snapshot and marks the owner's departures due. */
export async function refresh(packs: Pack[], now = Date.now()): Promise<Refreshed> {
  const { account: { chesscom, lichess } } = await loadReport()
  if (!chesscom && !lichess) throw new NoAccountError()
  const warnings: string[] = []
  const fetched: Game[] = []
  let read = 0
  if (chesscom) {
    try {
      fetched.push(...(await chesscomGames(chesscom, now)))
      read++
    } catch (e) {
      warnings.push(failure('Chess.com', e))
    }
  }
  if (lichess) {
    try {
      fetched.push(...(await lichessGames(lichess)))
      read++
    } catch (e) {
      warnings.push(failure('Lichess', e))
    }
  }
  if (!read) throw new Error(warnings.join(' '))
  // Merge into the snapshot as it is now (another tab may have refreshed meanwhile), under a
  // lock so two tabs never overwrite each other's games.
  const snapshot = await locked(STORAGE, async () => {
    const { snapshot: latest, account } = await loadReport()
    // An old request must never replace a newer player's games, even when the
    // other site is still linked to the original account.
    const acceptChess = samePlayer(chesscom, account.chesscom)
    const acceptLichess = samePlayer(lichess, account.lichess)
    if (!acceptChess && !acceptLichess) return latest
    const byId = new Map(latest.games.map((g) => [g.id, g]))
    for (const game of fetched) {
      if (game.id.startsWith('chesscom:') ? acceptChess : acceptLichess) byId.set(game.id, game)
    }
    const games = [...byId.values()].sort((a, b) => (b.end ?? 0) - (a.end ?? 0)).slice(0, MAX_GAMES)
    const next: Snapshot = {
      ...latest,
      accounts: {
        ...latest.accounts,
        ...(acceptChess && { chesscom }),
        ...(acceptLichess && { lichess }),
      },
      updated: Math.max(latest.updated ?? 0, now),
      games,
    }
    await save(next)
    return next
  })
  const games = snapshot.games
  const report = reportFor(games, packs)
  await dueToday(report.due)
  return { snapshot, report, warnings }
}
