import type {Ply,ParsedGame} from './pgn'
import {Engine,type Search} from './engine'
import {whitePov,type Score} from './eval-math'

export interface Position extends Score {
  depth:number
  bestMoveUci:string
  pv:string[]
}
export type Progress=(position: Position,index:number)=>void
export function terminalScore(move:Ply):Position {
  const terminal = {depth:0,bestMoveUci:'',pv:[],score:0}
  return move.terminal==='checkmate'
    ? {...terminal,scoreType:'mate',winner:move.color}
    : {...terminal,scoreType:'cp'}
}

export function normalize(search:Search,fen:string):Position {
  return {...search,...whitePov(search,fen.split(' ')[1]==='b'?'b':'w')}
}
export async function analyze(game:ParsedGame,depth:number,progress:Progress,signal?:AbortSignal) {
  const engine = new Engine()
  const stop=()=>engine.dispose()
  signal?.addEventListener('abort',stop,{once:true})
  const positions:Position[]=[]
  try {
    for(let i=0;i<=game.plies.length;i++) {
      signal?.throwIfAborted()
      const last=game.plies[i-1]
      const fen=last?.fenAfter ?? game.initialFen
      const pos=last?.terminal ? terminalScore(last) : normalize(await engine.analyze(fen,depth),fen)
      if(!last?.terminal && pos.depth!==depth) throw new Error('Stockfish stopped before the selected depth. Please retry.')
      console.debug('Stockfish position',i,'depth',pos.depth)
      positions.push(pos)
      progress(pos,i)
    }
    return positions
  } finally {
    signal?.removeEventListener('abort',stop)
    stop()
  }
}
