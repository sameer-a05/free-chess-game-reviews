// Figurine notation for the trainer's move list. Reuses src/ui/move-list.ts `notation`
// (the contract asks the lead to export it). Until that export lands, fall back to SAN text.
import type { Ply } from '../../lib/pgn'
import * as moveList from '../../ui/move-list'

type Notation = (button: HTMLButtonElement, move: Ply) => void
const shared = (moveList as unknown as Record<string, unknown>)['notation'] as Notation | undefined

export const numberOf = (move: Ply) =>
  move.fenBefore.split(' ')[5] + (move.color === 'w' ? '.' : '...')

export function figurine(button: HTMLButtonElement, move: Ply) {
  if (typeof shared === 'function') return shared(button, move)
  const san = document.createElement('span')
  san.className = 'san'
  san.textContent = move.san
  button.append(san)
  button.setAttribute('aria-label', numberOf(move) + ' ' + move.san)
  button.dataset.san = move.san
}

/** Renders plies as numbered pairs into `list`. Returns the move buttons. */
export function renderLine(list: HTMLElement, plies: Ply[], onPick?: (index: number) => void) {
  list.replaceChildren()
  let row: HTMLElement | undefined
  return plies.map((move, i) => {
    if (!row || move.color === 'w') {
      row = document.createElement('div')
      row.className = 'pair'
      const num = document.createElement('span')
      num.className = 'num'
      num.textContent = move.fenBefore.split(' ')[5] + '.'
      row.append(num)
      if (move.color === 'b') row.append(document.createElement('span'))
      list.append(row)
    }
    const button = document.createElement('button')
    button.type = 'button'
    figurine(button, move)
    button.dataset.ply = String(i + 1)
    if (onPick) button.onclick = () => onPick(i + 1)
    else button.tabIndex = -1
    row.append(button)
    return button
  })
}
