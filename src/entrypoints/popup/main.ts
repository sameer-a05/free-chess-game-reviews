import '../../ui/shared.css'
import './style.css'
import { NAME, COFFEE_URL, DISCLAIMER } from '../../lib/config'
import { lastGame, validateUsername } from '../../lib/chesscom-api'
import { parseGameUrl } from '../../lib/game-id'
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
  <button id="last" type="button" class="primary">Review my last game</button>
</form>
${pasteForm}
<a class="trends-link" href="trends.html" target="_blank" rel="noopener">Review trends <span>↗</span></a>
<footer>About · GPL-3.0 · Powered by Stockfish and chessground
  <span>${DISCLAIMER}</span>
  ${COFFEE_URL ? '<a target="_blank" rel="noopener noreferrer" href="'+COFFEE_URL+'">Buy me a coffee</a>' : ''}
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

// Pass each PGN to its own tab without putting the moves in history.
async function openReview(data: {pgn: string; url?: string; timeClass?: string}) {
  const params = new URLSearchParams()
  if (data.url) {
    const game = parseGameUrl(data.url)
    if (!game) throw new Error('The archive returned an invalid game URL.')
    params.set('gameId', game.gameId)
    params.set('type', game.gameType)
  }
  const ticket = crypto.randomUUID()
  const key = 'transfer:' + ticket
  params.set('ticket', ticket)
  await browser.storage.session.set({ [key]: data })
  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/review.html') + '?' + params })
  } catch (error) {
    await browser.storage.session.remove(key)
    throw error
  }
}

let savedName = ''
void getUsername().then(name => {
  savedName = name
  if (!username.value) username.value = name
})
username.oninput = () => { validation.textContent = '' }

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
      const game = await lastGame(name)
      if (!game) throw new Error('No finished games in the last two months. You can paste a PGN below.')
      await openReview({ pgn: game.pgn, url: game.url, timeClass: game.time_class })
    }
  } catch (error) {
    validation.className = ''
    validation.textContent = message(error)
  } finally {
    save.disabled = last.disabled = username.disabled = false
    last.textContent = 'Review my last game'
  }
}

element('#profile').onsubmit = event => {
  event.preventDefault()
  void profile(false)
}
last.onclick = () => void profile(true)
pgnInput.oninput = () => { pasteError.textContent = '' }
paste.onsubmit = async event => {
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
