import '../../ui/shared.css'
import './style.css'
import { NAME, COFFEE_URL, DISCLAIMER, AI_ORIGIN } from '../../lib/config'
import { lastGame, validateUsername } from '../../lib/chesscom-api'
import { openReview } from '../../lib/review-tabs'
import { parsePgn } from '../../lib/pgn'
import { getUsername, saveUsername } from '../../lib/storage'
import { brand, element, message, pasteForm } from '../../ui/shared'

document.title = NAME
element('#app').innerHTML = `${brand}
<form id="profile">
  <label for="username">Chess.com username</label>
  <div class="inline">
    <input id="username" required autocomplete="off" placeholder="Your username" spellcheck="false">
    <button id="save">Save</button>
  </div>
  <p id="validation" role="alert"></p>
  <div class="auto-option">
    <label for="auto-review">Auto-review my games
      <input type="checkbox" id="auto-review" aria-describedby="auto-notice" checked disabled>
    </label>
    <small id="auto-notice">Save your username once. We check your public archive during play and briefly afterward. Reviews open in a background tab.</small>
    <p id="auto-error" role="alert"></p>
  </div>
  <button id="last" type="button" class="primary">Review my last game</button>
</form>
${pasteForm}
<section class="tools">
  <a class="trends-link" href="trends.html" target="_blank" rel="noopener">Review trends <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="M3 13 13 3M4 3h9v9" stroke="currentColor" stroke-width="2" fill="none"/></svg></a>
  <details id="settings">
    <summary>Settings</summary>
    <label class="thread-option"><input type="checkbox" id="threads"> Use two Stockfish threads</label>
    <small id="threadsNotice">Applies to new searches. Results may vary slightly.</small>
    <label class="thread-option"><input type="checkbox" id="cloud-eval" checked> Use Lichess cloud evaluations</label>
    <small id="cloudNotice">Well-known positions, mostly openings, can come from lichess.org instead of your computer. Only the position is sent.</small>
    <form id="aiSettings"  autocomplete="off">
      <label for="apiKey">OpenAI API key (optional)</label>
      <p id="keyNotice">Chrome stores your personal key unencrypted on this device.
        Clicking “Explain this move” sends only the position (FEN), played move, best move and engine line to OpenAI.
        OpenAI’s data policy and API charges apply.</p>
      <input id="apiKey" type="password" spellcheck="false" autocomplete="off"
        placeholder="Paste your API key" aria-describedby="keyNotice">
      <div class="inline">
        <button id="saveKey" class="primary">Save key</button>
        <button id="removeKey" type="button">Remove key</button>
      </div>
      <p id="keyStatus" role="alert"></p>
    </form>
  </details>
</section>
<footer>About · GPL-3.0 · Powered by Stockfish and chessground
  <span>${DISCLAIMER}</span>
  ${COFFEE_URL ? '<a target="_blank" rel="noopener noreferrer" href="' + COFFEE_URL + '">Buy me a coffee</a>' : ''}
</footer>`
const username = element<HTMLInputElement>('#username')
const validation = element('#validation')
const save = element<HTMLButtonElement>('#save')
const last = element<HTMLButtonElement>('#last')
const paste = element<HTMLFormElement>('#paste')
const pasteButton = element<HTMLButtonElement>('#paste button')
const pgnInput = element<HTMLTextAreaElement>('#pgn')
pgnInput.spellcheck = false
paste.insertAdjacentHTML('beforeend', '<p id="pasteError" role="alert"></p>')
const pasteError = element('#pasteError')

let savedName = ''
void getUsername().then((name) => {
  savedName = name
  if (!username.value) username.value = name
})
username.oninput = () => {
  validation.textContent = ''
}

const autoReview = element<HTMLInputElement>('#auto-review')
const autoError = element('#auto-error')
void browser.storage.local
  .get('autoReview')
  .then((settings) => {
    autoReview.checked = settings.autoReview !== false
    autoReview.disabled = false
  })
  .catch(() => {
    autoError.textContent = 'Could not load auto-review. Reopen the popup to retry.'
  })
autoReview.onchange = async () => {
  autoReview.disabled = true
  autoError.textContent = ''
  try {
    await browser.storage.local.set({ autoReview: autoReview.checked })
  } catch {
    autoReview.checked = !autoReview.checked
    autoError.textContent = 'Could not save auto-review. Please retry.'
  } finally {
    autoReview.disabled = false
  }
}

async function profile(review: boolean) {
  if (!username.reportValidity()) return
  const name = username.value.trim()
  save.disabled = last.disabled = username.disabled = true
  try {
    if (!review || !savedName || name !== savedName) {
      validation.className = 'muted'
      validation.textContent = 'Checking username…'
      await validateUsername(name)
      await saveUsername(name)
      savedName = username.value = name
    }
    validation.className = 'success'
    validation.textContent = '✓ Username saved'
    if (review) {
      last.textContent = 'Finding last game…'
      const fetchStart = performance.now()
      const game = await lastGame(name)
      if (!game)
        throw new Error('No finished games in the last two months. You can paste a PGN below.')
      await openReview({
        pgn: game.pgn,
        url: game.url,
        timeClass: game.time_class,
        fetchMs: performance.now() - fetchStart,
      })
    }
  } catch (error) {
    validation.className = ''
    validation.textContent = message(error)
  } finally {
    save.disabled = last.disabled = username.disabled = false
    last.textContent = 'Review my last game'
  }
}

element('#profile').onsubmit = (event) => {
  event.preventDefault()
  void profile(false)
}
last.onclick = () => void profile(true)
pgnInput.oninput = () => {
  pasteError.textContent = ''
}
paste.onsubmit = async (event) => {
  event.preventDefault()
  pasteButton.disabled = true
  pasteError.textContent = ''
  try {
    const pgn = pgnInput.value.trim()
    parsePgn(pgn)
    await openReview({ pgn })
  } catch (error) {
    pasteError.textContent = message(error)
  } finally {
    pasteButton.disabled = false
  }
}

const keyInput = element<HTMLInputElement>('#apiKey')
const keyStatus = element('#keyStatus')
const saveKey = element<HTMLButtonElement>('#saveKey')
const removeKey = element<HTMLButtonElement>('#removeKey')
const aiPermission = { origins: [AI_ORIGIN] }
function keyBusy(busy: boolean) {
  saveKey.disabled = removeKey.disabled = keyInput.disabled = busy
  if (busy) keyStatus.className = ''
}

// Check presence without reading the existing credential into the popup.
void browser.storage.local
  .getBytesInUse('aiKey')
  .then((bytes) => {
    if (bytes && !keyStatus.textContent) keyStatus.textContent = 'Key saved on this device.'
  })
  .catch(() => {
    keyStatus.className = 'error'
    keyStatus.textContent = 'Could not check the saved key.'
  })

element('#aiSettings').onsubmit = async (event) => {
  event.preventDefault()
  const key = keyInput.value.trim()
  if (!key || /\s/.test(key)) {
    keyStatus.className = 'error'
    keyStatus.textContent = 'Paste an API key without spaces.'
    return
  }
  keyBusy(true)
  keyStatus.textContent = 'Requesting access to OpenAI…'
  try {
    // Keep the permission prompt in the submit gesture, before any other await.
    if (!(await browser.permissions.request(aiPermission))) {
      keyStatus.className = 'error'
      keyStatus.textContent = 'OpenAI access was denied. The key was not saved.'
      return
    }
    await browser.storage.local.set({ aiKey: key })
    keyInput.value = ''
    keyStatus.textContent = '✓ Key saved on this device.'
  } catch {
    keyStatus.className = 'error'
    keyStatus.textContent = 'Could not save the key. Check OpenAI site access and retry.'
  } finally {
    keyBusy(false)
  }
}

removeKey.onclick = async () => {
  keyBusy(true)
  keyInput.value = ''
  keyStatus.textContent = 'Removing key…'
  let removed = false
  try {
    await browser.storage.local.remove('aiKey')
    removed = true
    await browser.permissions.remove(aiPermission)
    if (await browser.permissions.contains(aiPermission)) throw new Error()
    keyStatus.textContent = '✓ Key removed and OpenAI access disabled.'
  } catch {
    keyStatus.className = 'error'
    keyStatus.textContent = removed
      ? 'Key removed. Check OpenAI site access in Chrome’s extension settings.'
      : 'Could not remove the key. Try again.'
  } finally {
    keyBusy(false)
  }
}

const threads = element<HTMLInputElement>('#threads')
if (!crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
  threads.disabled = true
  element('#threadsNotice').textContent = 'Multithreading is unavailable in this browser.'
} else {
  void browser.storage.local.get('threaded').then(({ threaded }) => {
    threads.checked = Boolean(threaded)
  })
  threads.onchange = async () => {
    try {
      await browser.storage.local.set({ threaded: threads.checked })
      element('#threadsNotice').textContent = 'Saved for new searches.'
    } catch {
      threads.checked = !threads.checked
      element('#threadsNotice').textContent = 'Could not save. Please retry.'
    }
  }
}

// C1 (1.4): Lichess cloud evaluations, on by default. Read by new reviews.
const cloudEval = element<HTMLInputElement>('#cloud-eval')
const showCloud = (value: unknown) => (cloudEval.checked = value !== false)
void browser.storage.local.get('cloudEval').then(({ cloudEval }) => showCloud(cloudEval))
browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.cloudEval) showCloud(changes.cloudEval.newValue)
})
cloudEval.onchange = async () => {
  try {
    await browser.storage.local.set({ cloudEval: cloudEval.checked })
    element('#cloudNotice').textContent = 'Saved for new reviews.'
  } catch {
    cloudEval.checked = !cloudEval.checked
    element('#cloudNotice').textContent = 'Could not save. Please retry.'
  }
}
