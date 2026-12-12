import { AUTO_ARRIVAL_SECONDS, AUTO_GRACE_SECONDS, AUTO_HISTORY_LIMIT } from './config'
import type { GameRef } from './game-id'

export type Target = GameRef | 'online'
export type Watch = { target: Target; since: number; expires: number }
export type WatchState = {
  username: string
  watches: Watch[]
  opened: string[]
  nextCheck: number
}

export function watchState(username: string, previous?: WatchState): WatchState {
  return previous?.username === username ? previous : { username, watches: [], opened: [], nextCheck: 0 }
}

// All timestamps are Unix seconds. A redirect to a game page can occur just after
// the final move. Without a game ID, only accept games ending during this visit.
export function updateWatches(state: WatchState, now: number, target?: Target) {
  state.watches = state.watches.filter((w) => w.expires > now)
  if (!target || (target !== 'online' && state.opened.includes(target.gameId))) return
  const expires = now + AUTO_GRACE_SECONDS
  const existing = state.watches.find((w) =>
    target === 'online'
      ? w.target === target
      : w.target !== 'online' && w.target.gameId === target.gameId,
  )
  if (existing) existing.expires = expires
  else
    state.watches.push({
      target,
      since: target === 'online' ? now : now - AUTO_ARRIVAL_SECONDS,
      expires,
    })
}

export function matchesWatch(state: WatchState, ref: GameRef, ended: number) {
  if (state.opened.includes(ref.gameId)) return false
  return state.watches.some(({ target, since, expires }) => {
    if (ended < since || ended > expires) return false
    if (target === 'online') return ref.gameType === 'live'
    return (
      target.gameId === ref.gameId &&
      (target.gameType === 'unknown' || ref.gameType === 'unknown' || target.gameType === ref.gameType)
    )
  })
}

export function markOpened(state: WatchState, gameId: string) {
  state.watches = state.watches.filter((w) => w.target === 'online' || w.target.gameId !== gameId)
  state.opened = [...state.opened.filter((id) => id !== gameId), gameId].slice(-AUTO_HISTORY_LIMIT)
}
