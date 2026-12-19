// Move lists in figurine notation, reusing src/ui/move-list.ts.
import type { Ply } from '../../lib/pgn'
import { notation, numberOf } from '../../ui/move-list'

export { numberOf }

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
    notation(button, move)
    button.dataset.ply = String(i + 1)
    if (onPick) button.onclick = () => onPick(i + 1)
    else button.tabIndex = -1
    row.append(button)
    return button
  })
}
