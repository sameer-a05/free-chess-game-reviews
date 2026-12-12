import { AUTO_ALARM, checkGames, afterChecks } from '../lib/auto-review'
import { focusReview, forgetOpening } from '../lib/review-tabs'
import { playTarget } from '../lib/game-id'

// Ask content scripts to announce an existing play URL immediately after setup.
// Only our own Chess.com script listens. Use tab IDs without reading any browsing
// URLs or requesting broad tabs/host permissions. Tabs without the script ignore it.
async function renewPlayPages() {
  const tabs = await browser.tabs.query({})
  for (const tab of tabs) {
    if (tab.id !== undefined)
      void browser.tabs.sendMessage(tab.id, { type: 'RENEW_GAME' }).catch(() => {})
  }
}

export default defineBackground(() => {
  void browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
  browser.tabs.onRemoved.addListener(forgetOpening)
  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.status === 'complete') forgetOpening(tabId)
  })
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === AUTO_ALARM) void checkGames()
  })
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.autoReview || changes.username)) {
      void checkGames()
      if (changes.autoReview?.newValue !== false) void renewPlayPages()
    }
  })
  browser.runtime.onMessage.addListener((message, sender) => {
    if (message?.type === 'WATCH_GAME') {
      if (
        sender.frameId !== 0 ||
        !sender.url?.startsWith('https://www.chess.com/') ||
        typeof message.path !== 'string' ||
        !message.path.startsWith('/')
      )
        return
      const target = playTarget('https://www.chess.com' + message.path)
      if (target) void checkGames(target)
      return
    }
    if (message?.type !== 'OPEN_REVIEW' || !/^(?:\d+|li-[a-zA-Z0-9]{8})$/.test(message.gameId)) return
    const params = new URLSearchParams({ gameId: message.gameId, type: message.gameType })
    const open = async () => {
      if (!(await focusReview(message.gameId)))
        await browser.tabs.create({ url: browser.runtime.getURL('/review.html') + '?' + params })
    }
    // If a lookup is in flight, reuse its tab instead of starting a second lookup.
    if (message.gameType === 'lichess') void open()
    else void afterChecks(open)
  })
})
