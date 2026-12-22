// Local snapshot of recent finished games for the repertoire report.
// Archive traffic happens only in refresh(), which the owner starts with a button.
import { getUsername } from '../../lib/storage'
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

export async function loadSnapshot(): Promise<Snapshot> {
  const value = (await browser.storage.local.get(STORAGE))[STORAGE] as Partial<Snapshot> | undefined
  return { ...value, games: Array.isArray(value?.games) ? value.games : [] }
}

async function save(snapshot: Snapshot) {
  await browser.storage.local.set({ [STORAGE]: snapshot })
}

export async function accounts(snapshot?: Snapshot) {
  const chesscom = (await getUsername()).trim()
  const lichess = (snapshot ?? (await loadSnapshot())).lichess?.trim() ?? ''
  return { chesscom, lichess }
}

/** Saves the optional Lichess username, or clears it together with its stored games. No network. */
export async function setLichess(name: string): Promise<Snapshot> {
  const value = name.trim()
  if (value && !validLichessName(value)) throw new Error('Enter a valid Lichess username.')
  return locked(STORAGE, async () => {
    const snapshot = await loadSnapshot()
    if (value) snapshot.lichess = value
    else {
      delete snapshot.lichess
      delete snapshot.accounts?.lichess
      snapshot.games = snapshot.games.filter((g) => !g.id.startsWith('lichess:'))
    }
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
  const previous = await loadSnapshot()
  const { chesscom, lichess } = await accounts(previous)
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
    const latest = await loadSnapshot()
    // Keep older cached games of the same accounts; drop games of a changed account.
    const same = (site: 'chesscom' | 'lichess', name: string) =>
      !!name && latest.accounts?.[site]?.toLowerCase() === name.toLowerCase()
    const kept = latest.games.filter((g) =>
      g.id.startsWith('chesscom:') ? same('chesscom', chesscom) : same('lichess', lichess),
    )
    // Cleared or changed while this check ran: the old account's games are not stored again.
    const outdated = !!lichess && latest.lichess?.toLowerCase() !== lichess.toLowerCase()
    const byId = new Map<string, Game>()
    for (const game of [...fetched, ...kept].filter((g) => !outdated || !g.id.startsWith('lichess:'))) if (!byId.has(game.id)) byId.set(game.id, game)
    const games = [...byId.values()].sort((a, b) => (b.end ?? 0) - (a.end ?? 0)).slice(0, MAX_GAMES)
    const next: Snapshot = {
      // The Lichess setting as saved now (setLichess may have run in another tab).
      ...(latest.lichess && { lichess: latest.lichess }),
      accounts: { ...(chesscom && { chesscom }), ...(lichess && !outdated && { lichess }) },
      updated: now,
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
