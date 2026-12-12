import { Chess } from 'chess.js'
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import './board.css'

function squares(uci: string): [Key, Key] {
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key]
}

export function createBoard(root: HTMLElement, black: boolean) {
  const api = Chessground(root, {
    orientation: black ? 'black' : 'white',
    viewOnly: true,
    coordinates: true,
    highlight: { lastMove: true, check: true },
    movable: { free: false, color: undefined },
    draggable: { enabled: false },
    selectable: { enabled: false },
    premovable: { enabled: false },
    drawable: { enabled: false, visible: true },
    animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches },
  })
  api.state.drawable.brushes.played = { key: 'played', color: '#8356ed', opacity: 0.95, lineWidth: 9 }
  api.state.drawable.brushes.best = { key: 'best', color: '#06caa2', opacity: 1, lineWidth: 10 }

  function show(fen: string, played?: string, best?: string) {
    const position = new Chess(fen)
    const lastMove = played ? squares(played) : undefined
    const arrows: DrawShape[] = []
    if (lastMove) arrows.push({ orig: lastMove[0], dest: lastMove[1], brush: 'played' })
    if (best && best !== played) {
      const [orig, dest] = squares(best)
      arrows.push({ orig, dest, brush: 'best' })
    }
    api.set({
      fen,
      lastMove,
      turnColor: position.turn() === 'w' ? 'white' : 'black',
      check: position.isCheck(),
      drawable: { autoShapes: arrows },
    })
  }

  return { show, flip: api.toggleOrientation, destroy: api.destroy, api }
}
