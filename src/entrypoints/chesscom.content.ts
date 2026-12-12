import { POLL_MS } from '../lib/config'
import { siteGame } from '../lib/game-id'

export default defineContentScript({
  matches: ['https://www.chess.com/*', 'https://lichess.org/*'],
  main(ctx) {
    // URL only. The extension page checks the public archive for a finished game.
    const host = document.createElement('div')
    host.id = 'fcr-host'
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = `
      <style>
        :host {
          all: initial !important;
          position: fixed !important;
          bottom: 24px !important;
          right: 24px !important;
          z-index: 2147483647 !important;
        }
        button {
          display: flex; align-items: center; gap: 9px; padding: 13px 19px;
          font: 600 15px/20px system-ui, sans-serif; color: white;
          border: 1px solid #ffffff30; border-radius: 24px; cursor: pointer;
          background: #1261de; box-shadow: 0 4px 16px #07255045;
        }
        button:hover { background: #0c52c3 }
        button:focus-visible { outline: 3px solid #94d1ff; outline-offset: 2px }
      </style>
      <button type="button" title="Review a finished game">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" aria-hidden="true">
          <path d="M3 4v16h18M7 14l4-5 4 3 6-8"/>
        </svg>
        Free Review
      </button>`

    root.querySelector('button')!.addEventListener('click', () => {
      // The SPA can navigate between the last poll and a click.
      const pageUrl = location.href
      const game = siteGame(pageUrl)
      if (game)
        void browser.runtime.sendMessage({
          type: 'OPEN_REVIEW',
          ...game,
          pageUrl: game.gameType === 'lichess' ? undefined : pageUrl,
        })
    })

    const sync = () => {
      if (!siteGame(location.href)) host.remove()
      else if (!host.isConnected) document.body.append(host)
    }
    sync()
    ctx.setInterval(sync, POLL_MS)
    ctx.onInvalidated(() => host.remove())
  },
})
