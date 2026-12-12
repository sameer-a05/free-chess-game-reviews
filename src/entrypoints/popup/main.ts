import '../../ui/shared.css'
import './style.css'
import { NAME, COFFEE_URL, DISCLAIMER } from '../../lib/config'
import {validateUsername} from '../../lib/chesscom-api'
import {getUsername,saveUsername} from '../../lib/storage'
import {brand,element,message} from '../../ui/shared'

document.title=NAME
element('#app').innerHTML = `${brand}
<form id="profile"><label for="username">Chess.com username</label>
<div class="inline"><input id="username" required autocomplete="off" placeholder="Your username"><button class="primary">Save</button></div>
<p id="validation" role="alert"></p></form>
<footer>About · GPL-3.0 · Powered by Stockfish and chessground
<span>${DISCLAIMER}</span>${COFFEE_URL ? '<a target="_blank" rel="noopener noreferrer" href="'+COFFEE_URL+'">Buy me a coffee</a>' : ''}</footer>`
const username=element<HTMLInputElement>('#username')
const validation=element('#validation')
void getUsername().then(name=>{if (!username.value) username.value=name})
element('#profile').onsubmit=async event=>{
  event.preventDefault()
  const name=username.value.trim()
  const button=element<HTMLButtonElement>('#profile button')
  validation.textContent='Checking username…'
  validation.className=''
  button.disabled=username.disabled=true
  try {
    await validateUsername(name)
    await saveUsername(name)
    validation.textContent='✓ Username saved'
    validation.className='success'
  } catch (e) {validation.textContent=message(e)}
  finally { button.disabled=username.disabled=false }
}
