import { Chess } from 'chess.js'
import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import { BOARD_ANIMATION_MS } from '../lib/config'
import { badge } from './summary'
import { watchIllegalDrops } from './sound'
import type { DisplayGrade } from '../lib/classify'
import 'chessground/assets/chessground.base.css'
import './pieces.css'
import './board.css'

function squares(uci: string): [Key, Key] {
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key]
}

export function createBoard(root: HTMLElement, black: boolean, play: (uci: string) => void) {
  const api = Chessground(root, {
    orientation: black ? 'black' : 'white',
    coordinates: true,
    highlight: { lastMove: true, check: true },
    movable: { free: false, rookCastle: false },
    draggable: { enabled: true, showGhost: true },
    selectable: { enabled: true },
    premovable: { enabled: false },
    drawable: { enabled: false, visible: true },
    animation: {
      enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      duration: BOARD_ANIMATION_MS,
    },
  })
  api.state.drawable.brushes.explain = {
    key: 'explain',
    color: '#f6ad19',
    opacity: 0.91,
    lineWidth: 10,
  }
  api.state.drawable.brushes.best = { key: 'best', color: '#167951', opacity: 1, lineWidth: 10 }
  const unwatch = watchIllegalDrops(api)
  const marker = document.createElement('div')
  marker.className = 'move-marker'
  root.parentElement!.append(marker)
  let revision = 0
  let dialog: HTMLDialogElement | undefined
  function show(fen: string, played?: string, ended = false) {
    const token = ++revision
    dialog?.remove()
    const chess = new Chess(fen)
    const turnColor = chess.turn() === 'w' ? 'white' : 'black'
    const choices = ended ? [] : chess.moves({ verbose: true })
    const dests = new Map<Key, Key[]>()
    for (const m of choices) dests.set(m.from, [...new Set([...(dests.get(m.from) ?? []), m.to])])
    api.cancelMove()
    api.set({
      fen,
      turnColor,
      check: chess.isCheck(),
      lastMove: played ? squares(played) : undefined,
      highlight: { custom: new Map() },
      movable: {
        color: ended ? undefined : turnColor,
        dests,
        events: {
          after: (from, to) => {
            if (token !== revision) return
            const options = choices.filter((m) => m.from === from && m.to === to)
            if (options.length === 1) {
              play(options[0]!.lan)
              return
            }
            api.stop()
            const picker = (dialog = document.createElement('dialog'))
            picker.id = 'promotion-choice'
            picker.innerHTML = '<h2>Promote pawn</h2>'
            const names = { q: 'Queen', r: 'Rook', n: 'Knight', b: 'Bishop' }
            for (const m of options) {
              const b = document.createElement('button')
              b.dataset.promotion = m.promotion!
              b.textContent = names[m.promotion as keyof typeof names]
              b.onclick = () => picker.close(m.lan)
              picker.append(b)
            }
            picker.onclose = () => {
              picker.remove()
              if (token !== revision) return
              if (picker.returnValue) play(picker.returnValue)
              else show(fen, played, ended)
            }
            document.body.append(picker)
            picker.showModal()
          },
        },
      },
    })
  }
  function annotate(played?: string, arrows: string[] = [], label?: DisplayGrade, amber = false) {
    api.setAutoShapes(
      arrows.map((arrow) => {
        const [orig, dest] = squares(arrow)
        return { orig, dest, brush: amber ? 'explain' : 'best' }
      }),
    )
    marker.hidden = !label || !played
    if (label && played) {
      const dest = squares(played)[1]
      const white = api.state.orientation === 'white'
      const x = dest.charCodeAt(0) - 97,
        y = Number(dest[1]) - 1
      marker.style.left = (white ? x + 1 : 8 - x) * 12.5 + '%'
      marker.style.top = (white ? 7 - y : y) * 12.5 + '%'
      marker.innerHTML = badge(label)
    }
  }
  /** A non-arrow marker on one square (the trainer's first hint). show() clears it. */
  function hint(square?: string) {
    api.set({ highlight: { custom: new Map(square ? [[square as Key, 'hint']] : []) } })
  }
  return {
    show,
    annotate,
    hint,
    flip: api.toggleOrientation,
    destroy() {
      revision++
      unwatch()
      dialog?.remove()
      api.destroy()
    },
  }
}
