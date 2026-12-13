import { AUTO_LOOKBACK_SECONDS, AUTO_INTERVAL_SECONDS, AUTO_RETRY_SECONDS } from './config'
import { recentGames, RateLimitError } from './chesscom-api'
import { parseGameUrl } from './game-id'
import { parsePgn } from './pgn'
import { openReview } from './review-tabs'
import {
  markOpened,
  matchesWatch,
  updateWatches,
  watchState,
  type Target,
  type WatchState,
} from './watch'

export const AUTO_ALARM = 'auto-review'
const seconds = () => Math.floor(Date.now() / 1000)

async function enabledUsername() {
  const { username, autoReview } = await browser.storage.local.get(['username', 'autoReview'])
  return autoReview === false || !username ? '' : String(username).trim().toLowerCase()
}

async function persist(state: WatchState) {
  await browser.storage.session.set({ autoState: state })
  if (!state.watches.length) await browser.alarms.clear(AUTO_ALARM)
  else if (!(await browser.alarms.get(AUTO_ALARM))) {
    await browser.alarms.create(AUTO_ALARM, { periodInMinutes: AUTO_INTERVAL_SECONDS / 60 })
  }
}

async function tick(target?: Target) {
  const username = await enabledUsername()
  if (!username) {
    await browser.alarms.clear(AUTO_ALARM)
    await browser.storage.session.remove('autoState')
    return
  }
  const saved = await browser.storage.session.get('autoState')
  const state = watchState(username, saved.autoState as WatchState | undefined)
  const now = seconds()
  if (target && target !== 'online' && (await alreadyReviewed(target.gameId)))
    markOpened(state, target.gameId)
  updateWatches(state, now, target)
  if (!state.watches.length || now < state.nextCheck) return persist(state)
  // Save before fetching so a suspended worker can recover on the next alarm.
  state.nextCheck = now + AUTO_INTERVAL_SECONDS
  await persist(state)
  const since = Math.max(
    now - AUTO_LOOKBACK_SECONDS,
    Math.min(...state.watches.map((w) => w.since)),
  )
  try {
    const ids = new Set(
      state.watches.flatMap((w) => (w.target === 'online' ? [] : [w.target.gameId])),
    )
    const requestedAt = Date.now()
    const games = await recentGames(username, since, now, ids)
    const fetchMs = Date.now() - requestedAt
    for (const game of games) {
      const ref = parseGameUrl(game.url)
      if (!ref) continue
      if (game.end_time < since || !matchesWatch(state, ref, game.end_time)) {
        if (ids.has(ref.gameId) && !state.opened.includes(ref.gameId)) {
          // The archive already contains this ID from a previous game session.
          markOpened(state, ref.gameId)
          await persist(state)
        }
        continue
      }
      if (!(await alreadyReviewed(ref.gameId))) {
        // Fail closed on incomplete, malformed or unsupported PGNs. Nothing is
        // opened or analyzed until both the archive and the scoresheet agree.
        try {
          parsePgn(game.pgn)
        } catch {
          continue
        }
        if ((await enabledUsername()) !== username) return
        await openReview(
          {
            pgn: game.pgn,
            url: game.url,
            timeClass: game.time_class,
            fetchMs,
            // Time from the recorded finish to the successful poll, including any alarm delay.
            archiveWaitMs: Math.max(0, requestedAt - game.end_time * 1000),
          },
          false,
        )
      }
      markOpened(state, ref.gameId)
      await persist(state)
    }
  } catch (error) {
    const retry =
      error instanceof RateLimitError ? Math.ceil(error.retryAfterMs / 1000) : AUTO_RETRY_SECONDS
    state.nextCheck = seconds() + Math.max(AUTO_INTERVAL_SECONDS, retry)
    await persist(state)
  }
}

async function alreadyReviewed(id: string) {
  if (await browser.storage.local.getBytesInUse('review:' + id)) return true
  const key = 'opened:' + id
  return !!(await browser.storage.session.get(key))[key]
}

// Serialize alarms and navigation across every Chess.com tab, including workers
// awakened after a quiet period. An alarm never starts a watch on its own.
let queue = Promise.resolve()
export function checkGames(target?: Target) {
  return afterChecks(() => tick(target))
}
export function afterChecks(action: () => Promise<void>) {
  queue = queue.then(action).catch(() => {
    console.warn('Could not check for finished games.')
  })
  return queue
}
