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
    if(!pgn){
      if(!gameId || !(player||username)) return recovery('Enter a player’s username or paste a completed game.')
      const game=await findGame(player||username,gameId)
      if(!game) return recovery('Game not found yet. Finished games can take a few minutes to reach the public archive.',player)
      pgn=game.pgn
    }
    await review(pgn, username)
  }catch(e){recovery(message(e),player)}
}
import { DEPTH_STANDARD } from '../../lib/config'
import { analyze } from '../../lib/analysis'
import { formatEval } from '../../lib/eval-math'
async function review(pgn:string,username:string) {
  const game=parsePgn(pgn)
  const {headers,plies}=game
  app.innerHTML=`<section class="recovery">${brand}<h1></h1><progress max="${plies.length+1}"></progress><span id="status"></span><ol class="moves" start="0"></ol></section>`
  element('h1').textContent=[headers.White,'vs',headers.Black,headers.Result].join(' ')
  for(const text of ['Starting position',...plies.map(p=>p.san)]) {
    const item=document.createElement('li')
    item.textContent=text+' '
    item.append(document.createElement('span'))
    element('.moves').append(item)
  }
  await analyze(game,DEPTH_STANDARD,(pos,i)=>{
    const line=element(`.moves li:nth-child(${i+1}) span`)
    line.textContent=formatEval(pos)
    line.dataset.depth=String(pos.depth)
    element<HTMLProgressElement>('progress').value=i+1
    element('#status').textContent='Analyzing move '+i+' / '+plies.length
  })
  element('#status').textContent='Analysis complete'
}
void start()
