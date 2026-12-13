import { parseGameUrl } from './game-id'

// While Chrome is loading a newly created tab, it may have no document context yet.
const opening = new Map<number, string>()
export function forgetOpening(tabId: number) {
  opening.delete(tabId)
}

// An explicit click should bring the already running review forward. Only
// enumerate our own extension pages. No access to other tabs' URLs is needed.
export async function focusReview(id: string) {
  if (!browser.runtime.getContexts) return false
  try {
    for (const [tabId, gameId] of opening) {
      if (gameId === id) {
        await browser.tabs.update(tabId, { active: true })
        return true
      }
    }
    const tab = (await browser.runtime.getContexts({ contextTypes: ['TAB'] })).find((ctx) => {
      if (!ctx.documentUrl || ctx.tabId < 0) return false
      const url = new URL(ctx.documentUrl)
      return url.pathname === '/review.html' && url.searchParams.get('gameId') === id
    })
    if (!tab) return false
    const key = 'opened:' + id
    if (
      !(await browser.storage.session.get(key))[key] &&
      !(await browser.storage.local.getBytesInUse('review:' + id))
    )
      return false
    await browser.tabs.update(tab.tabId, { active: true })
    await browser.windows.update(tab.windowId, { focused: true })
    return true
  } catch {
    // The user could have closed the tab during lookup.
    return false
  }
}

export interface Transfer {
  pgn: string
  url?: string
  timeClass?: string
  fetchMs?: number
  archiveWaitMs?: number
}

// Pass each PGN to its own tab without putting the moves in history.
export async function openReview(data: Transfer, active = true) {
  const params = new URLSearchParams()
  if (data.url) {
    const game = parseGameUrl(data.url)
    if (!game) throw new Error('The archive returned an invalid game URL.')
    if (active && (await focusReview(game.gameId))) return
    params.set('gameId', game.gameId)
    params.set('type', game.gameType)
  }
  const ticket = crypto.randomUUID()
  const key = 'transfer:' + ticket
  params.set('ticket', ticket)
  await browser.storage.session.set({ [key]: data })
  try {
    const tab = await browser.tabs.create({
      active,
      url: browser.runtime.getURL('/review.html') + '?' + params,
    })
    const id = params.get('gameId')
    if (!active && id && tab?.id !== undefined) {
      opening.set(tab.id, id)
      await browser.storage.session.set({ ['opened:' + id]: true }).catch(() => {})
    }
    return tab
  } catch (error) {
    await browser.storage.session.remove(key)
    throw error
  }
}
