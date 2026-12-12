import { enabled, explanation } from '../lib/explain'
import type { ReviewedPly } from '../lib/types'
import { element, message } from './shared'

export function connectExplanations(current: () => ReviewedPly | undefined) {
  const button = element('#explain')
  let available = false
  const update = () => {
    button.hidden = !available || !current()
  }
  const refresh = () => {
    void enabled().then((value) => {
      available = value
      update()
    })
  }
  const changed = (changes: Record<string, unknown>) => {
    if ('aiKey' in changes) refresh()
  }
  browser.storage.onChanged.addListener(changed)
  browser.permissions.onRemoved.addListener(refresh)
  refresh()
  button.onclick = async () => {
    const move = current()
    if (!move) return
    const dialog = document.createElement('dialog')
    dialog.className = 'explanation'
    dialog.innerHTML =
      '<h2>Move explanation</h2><p role="status">Asking OpenAI…</p><small>AI explanations can be inaccurate. Check the engine line.</small><form method="dialog"><button>Close</button></form>'
    document.body.append(dialog)
    const cancel = new AbortController()
    dialog.onclose = () => {
      cancel.abort()
      dialog.remove()
    }
    dialog.showModal()
    const body = dialog.querySelector('p')!
    try {
      body.textContent = await explanation(move, cancel.signal)
    } catch (e) {
      body.textContent = message(e)
    }
  }
  return {
    update,
    destroy() {
      browser.storage.onChanged.removeListener(changed)
      browser.permissions.onRemoved.removeListener(refresh)
    },
  }
}
