import '../../ui/shared.css'
import { NAME } from '../../lib/config'
import {findGame} from '../../lib/chesscom-api'
import {getUsername} from '../../lib/storage'
import {parsePgn} from '../../lib/pgn'
import {brand,element,message,pasteForm} from '../../ui/shared'

const params=new URLSearchParams(location.search)
const gameId=params.get('gameId')
const app=element('#app')
document.title=NAME

function recovery(reason:string,player?:string) {
  app.innerHTML=`<section class="recovery">${brand}<h1></h1><p role="alert"></p>
    ${gameId ? '<button id="retry">Retry</button><form id="other"><label for="player">Enter a player’s username</label><div class="inline"><input required id="player" autocomplete="off" placeholder="Chess.com username"><button>Find game</button></div></form>' : ''}
    ${pasteForm}</section>`
  element('h1').textContent=gameId?'Review game '+gameId:'Review a finished game'
  element('[role=alert]').textContent=reason
  if(gameId){
    element('#retry').onclick=()=>void start(player)
    element('#other').onsubmit=e=>{ e.preventDefault(); void start(element<HTMLInputElement>('#player').value.trim()) }
  }
  element('#paste').onsubmit=e=>{
    e.preventDefault()
    void start(undefined,element<HTMLTextAreaElement>('#pgn').value)
  }
}
async function start(player?:string,pgn?:string) {
  app.innerHTML=`<section class="recovery">${brand}<p>Fetching game…</p></section>`
  try{
    const username=await getUsername()
    let url:string|undefined
    if(!pgn){
      if(!gameId || !(player||username)) return recovery('Enter a player’s username or paste a completed game.')
      const game=await findGame(player||username,gameId)
      if(!game) return recovery('Game not found yet. Finished games can take a few minutes to reach the public archive.',player)
      pgn=game.pgn
      url=game.url
    }
    await review(pgn, username,url)
  }catch(e){recovery(message(e),player)}
}
import { DEPTH_STANDARD } from '../../lib/config'
import { analyze } from '../../lib/analysis'
import {mountReview} from '../../ui/review'
import './style.css'
async function review(pgn:string,username:string,url?:string) {
  const game=parsePgn(pgn)
  const ui=mountReview(game,username,url)
  try{
    await analyze(game,DEPTH_STANDARD,ui.accept)
    ui.done()
  }catch(e){ui.destroy();throw e}
}
void start()
