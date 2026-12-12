import { opening } from '../lib/opening'
import type { Ply } from '../lib/pgn'
import type { ReviewedPly } from '../lib/types'
import { element } from './shared'
import { badge } from './summary'
import { formatEval } from '../lib/eval-math'
export const numberOf = (move: Ply) => move.fenBefore.split(' ')[5] + (move.color === 'w' ? '.' : '...')
export function moveList(plies: Ply[], jump: (index: number) => void) {
  const list = element('.moves')
  let row: HTMLElement
  const buttons = plies.map((move, i) => {
    if (!i || move.color === 'w') {
      row = document.createElement('div')
      row.className = 'pair'
      const num = document.createElement('span')
      num.textContent = move.fenBefore.split(' ')[5] + '.'
      row.append(num)
      if (move.color === 'b') row.append(document.createElement('span'))
      list.append(row)
    }
    const button = document.createElement('button')
    const piece = (
      { N: 'knight', K: 'king', B: 'bishop', R: 'rook', Q: 'queen' } as Record<string, string>
    )[move.san[0]!]
    if (piece) {
      const glyph = document.createElement('i')
      glyph.className = 'mini ' + piece + ' ' + (move.color === 'w' ? 'white' : 'black')
      button.append(glyph)
    }
    button.append(move.san)
    button.dataset.ply = String(move.ply)
    button.onclick = () => jump(move.ply)
    row.append(button)
    return button
  })
  return {
    annotate(move: ReviewedPly) {
      const button = buttons[move.ply - 1]!
      button.dataset.label = move.label
      button.dataset.best = move.bestSan
      button.title = move.label + ' · ' + formatEval(move.evalAfter) + ' · Best move ' + move.bestSan
      const name = opening(move)
      if (name) {
        button.title += ' · Book · ' + name
        const book = document.createElement('span')
        book.className = 'book'
        book.setAttribute('aria-label', 'Book')
        book.innerHTML =
          '<svg viewBox="0 0 18 14" width="14" height="13" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 3Q6 1 1 1v10q5 0 8 2 3-2 8-2V1q-5 0-8 2v10"/></svg>'
        button.append(book)
      }
      button.insertAdjacentHTML('beforeend', badge(move.label))
    },
    select(index: number) {
      list.querySelector('[aria-current]')?.removeAttribute('aria-current')
      const item = buttons[index - 1]
      if (!item) {
        list.scrollTop = 0
        return
      }
      item.setAttribute('aria-current', 'step')
      if (document.activeElement?.closest('.moves')) item.focus({ preventScroll: true })
      const b = item.getBoundingClientRect(),
        l = list.getBoundingClientRect()
      if (b.bottom > l.bottom || b.top < l.top)
        list.scrollTop += b.top - l.top - l.height / 2 + b.height / 2
    },
  }
}
