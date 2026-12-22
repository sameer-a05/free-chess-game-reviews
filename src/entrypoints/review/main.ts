import { exportLichess } from '../../lib/lichess'
import '../../ui/shared.css'
import './style.css'
import { DEPTH_STANDARD, NAME } from '../../lib/config'
import { findGame } from '../../lib/chesscom-api'
import type { Transfer } from '../../lib/review-tabs'
import { getUsername } from '../../lib/storage'
import { parsePgn, type ParsedGame } from '../../lib/pgn'
import { parseGameUrl } from '../../lib/game-id'
import { getReview, saveReview, pgnId, previousPgn } from '../../lib/cache'
import { accuracy, type Review } from '../../lib/types'
import { analyze } from '../../lib/analysis'
import { mountReview, type ReviewCursor } from '../../ui/review'
import { brand, element, message, pasteForm } from '../../ui/shared'

const params = new URLSearchParams(location.search)
const gameId = params.get('gameId')
const lichess = gameId?.startsWith('li-')
const app = element('#app')
document.title = NAME

function recovery(reason: string, player?: string) {
  app.innerHTML = `<section class="recovery">${brand}<h1></h1><p role="alert"></p>
    ${lichess ? '<button id="retry">Retry</button>' : gameId ? '<button id="retry">Retry</button><form id="other"><label for="player">Enter a player’s username</label><div class="inline"><input required id="player" autocomplete="off" placeholder="Chess.com username"><button>Find game</button></div></form>' : ''}
    ${pasteForm}</section>`
  element('h1').textContent = gameId ? 'Review game ' + gameId : 'Review a finished game'
  element('[role=alert]').textContent = reason
  if (gameId) {
    element('#retry').onclick = () => void start(player)
    if (!lichess)
      element('#other').onsubmit = (e) => {
        e.preventDefault()
        void start(element<HTMLInputElement>('#player').value.trim())
      }
  }
  element('#paste').onsubmit = (e) => {
    e.preventDefault()
    void start(undefined, element<HTMLTextAreaElement>('#pgn').value)
  }
}

async function takeTransfer(): Promise<Transfer | undefined> {
  const ticket = params.get('ticket')
  if (!ticket) return
  const key = 'transfer:' + ticket
  const payload = (await browser.storage.session.get(key))[key] as Transfer | undefined
  await browser.storage.session.remove(key)
  return payload
}
async function start(player?: string, pgn?: string) {
  app.innerHTML = `<section class="recovery">${brand}<p>Fetching game…</p></section>`
  try {
    const username = await getUsername()
    const transfer = pgn ? { pgn } : await takeTransfer()
    const source = transfer?.url ? parseGameUrl(transfer.url) : null
    let id = transfer && !source ? await pgnId(transfer.pgn) : (source?.gameId ?? gameId)
    if (!id || !/^(?:\d+|li-[a-zA-Z0-9]{8}|pgn-[0-9a-f]{64})$/.test(id))
      return recovery('Paste a finished game to begin.')
    const cached = await getReview(id)
    if (cached) return void review(cached, username, id, cached.depth, cached)
    let data: Transfer | undefined = transfer
    if (!data && id.startsWith('pgn-')) {
      const old = await previousPgn(id)
      if (old) data = { pgn: old }
    }
    const fetchStart = performance.now()
    if (!data && id.startsWith('li-')) data = await exportLichess(id.slice(3))
    if (!data) {
      if (id.startsWith('pgn-'))
        return recovery('That review is no longer cached. Paste the game again.')
      if (!(player || username))
        return recovery('Enter a player’s username or paste a completed game.')
      const game = await findGame(player || username, id)
      if (!game)
        return recovery(
          'Game not found yet. Finished games can take a few minutes to reach the public archive.',
          player,
        )
      data = { pgn: game.pgn, url: game.url, timeClass: game.time_class }
    }
    // Session-local measurements only. Do not include PGN, URL, or player names.
    performance.mark('review:import', {
      detail: {
        archiveWaitMs: data.archiveWaitMs,
        fetchMs: data.fetchMs ?? (data.url && !transfer ? performance.now() - fetchStart : 0),
      },
    })
    const game = {
      ...parsePgn(data.pgn),
      pgn: id.startsWith('pgn-') ? data.pgn : undefined,
      url: data.url,
      timeClass: data.timeClass,
    }
    history.replaceState(null, '', '?gameId=' + id)
    // A manual review can still be computing when the next archive check fires.
    if (/^\d+$/.test(id))
      void browser.storage.session.set({ ['opened:' + id]: true }).catch(() => {})
    void review(game, username, id, DEPTH_STANDARD)
  } catch (e) {
    recovery(message(e), player)
  }
}
type SourceGame = ParsedGame & { url?: string; timeClass?: string }
async function review(
  game: SourceGame,
  username: string,
  id: string,
  depth: number,
  cached?: Review,
  singleOnly = false,
  resume?: ReviewCursor,
) {
  const started = performance.now()
  const cancel = new AbortController()
  const ui = mountReview(game, username, depth, game.url, resume)
  // Opening Trainer: one line in the summary when the game used a repertoire (plan 6.2).
  const footer = element('.start-footer')
  void import('../../trainer/review-link')
    .then((m) => m.mountPracticeLink(footer, game, username))
    .catch(() => {})
  const close = () => {
    cancel.abort()
    ui.destroy()
  }
  window.addEventListener('pagehide', close, { once: true, signal: cancel.signal })
  performance.measure('review:layout', { start: started })
  const select = element<HTMLSelectElement>('#depth')
  select.value = String(depth)
  select.onchange = () => {
    close()
    void review(game, username, id, Number(select.value), undefined, false, ui.cursor())
  }
  let threaded = false
  try {
    if (cached) {
      ui.restore(cached.plies)
      performance.measure('review:cached', { start: started })
      ui.done()
      element('#status').textContent = 'Cached review'
      history.replaceState(null, '', '?gameId=' + id)
      return
    }
    threaded = Boolean(
      !singleOnly &&
        crossOriginIsolated &&
        typeof SharedArrayBuffer !== 'undefined' &&
        (await browser.storage.local.get('threaded')).threaded,
    )
    if (cancel.signal.aborted) return
    await analyze(
      game,
      depth,
      (pos, i) => {
        ui.accept(pos, i)
        if (i === 1) performance.measure('review:first', { start: started })
        if (i === Math.min(game.plies.length, 10))
          performance.measure('review:first-ten', { start: started })
      },
      cancel.signal,
      threaded,
      { onPosition: ui.onPosition, registerPriority: ui.registerPriority },
    )
    if (cancel.signal.aborted) return
    performance.measure('review:final', { start: started })
    const record: Review = { ...game, plies: ui.moves, accuracy: accuracy(ui.moves), depth }
    try {
      await saveReview(id, record)
      if (!cancel.signal.aborted) ui.done()
    } catch {
      if (!cancel.signal.aborted) {
        ui.done()
        element('#status').textContent = 'Review complete · Could not cache'
      }
    }
  } catch (e) {
    if (cancel.signal.aborted) return
    close()
    if (threaded) {
      console.warn('Retrying with single-threaded Stockfish.')
      void review(game, username, id, depth, undefined, true, ui.cursor())
    } else recovery(message(e))
  }
}
void start()
