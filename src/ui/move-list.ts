import type { Ply } from '../lib/pgn'
import type { ReviewedPly } from '../lib/types'
import type { Variation } from '../lib/variation'
import { element } from './shared'
import { badge } from './summary'
import { formatEval } from '../lib/eval-math'

export const numberOf = (move: Ply) =>
  move.fenBefore.split(' ')[5] + (move.color === 'w' ? '.' : '...')

// Compact, single-color silhouettes stay legible at move-list scale across platforms.
const figurines: Record<string, string> = {
  N: 'M5 18c1-4 6-5 6-9L6 12l-3-2 4-6V1l4 2c8 0 11 8 8 15ZM4 21h16',
  B: 'M6 18C1 12 8 5 12 2l2 2-3 6h2l3-4q6 7 2 12ZM4 21h16',
  R: 'M5 18l1-9-2-2V3h3v3h3V3h4v3h3V3h3v4l-2 2 1 9ZM4 21h16',
  Q: 'M5 18 2 5l6 6 4-9 4 9 6-6-3 13ZM4 21h16',
  K: 'M12 2v6M9 4h6M6 18C-1 10 5 5 12 10c7-5 13 0 6 8ZM4 21h16',
}

const figurine = (code: string, color: Ply['color']) =>
  `<svg aria-hidden="true" class="figurine ${color}" viewBox="0 0 24 24"
      stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">
      <path d="${figurines[code]}"/></svg>`

/** A SAN move with the same figurine as the move list, as markup. */
export function sanMarkup(san: string, color: Ply['color']) {
  const path = figurines[san[0]!]
  const text = (path ? san.slice(1) : san).replace(/[^\w+#=-]/g, '')
  return `<span class="san">${path ? figurine(san[0]!, color) : ''}${text}</span>`
}

function notation(button: HTMLButtonElement, move: Ply) {
  const code = move.san[0]!
  const path = figurines[code]
  const san = document.createElement('span')
  san.className = 'san'
  if (path) san.innerHTML = figurine(code, move.color)
  // Only the leading letter is replaced. Keep disambiguation, capture,
  // check/mate and the entire pawn promotion suffix such as bxa8=N+.
  san.append(path ? move.san.slice(1) : move.san)
  button.append(san)
  button.setAttribute('aria-label', numberOf(move) + ' ' + move.san)
  button.dataset.san = move.san
}

export function moveList(plies: Ply[], jump: (index: number) => void) {
  const list = element('.moves')
  let row: HTMLElement
  let trial: HTMLElement | undefined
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
    notation(button, move)
    button.dataset.ply = String(move.ply)
    button.onclick = () => jump(move.ply)
    row.append(button)
    return button
  })

  function reveal(item: HTMLElement) {
    const box = item.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    if (box.bottom > bounds.bottom || box.top < bounds.top)
      list.scrollTop += box.top - bounds.top - bounds.height / 2 + box.height / 2
  }

  /** Badge a button. Main-game and trial moves share one look. */
  function mark(button: HTMLButtonElement, move: ReviewedPly) {
    const grade = move.displayGrade ?? move.label
    const label = grade === 'Forced' ? 'Only legal move' : grade
    button.dataset.label = grade
    button.dataset.best = move.bestSan
    button.setAttribute('aria-label', `${numberOf(move)} ${move.san} · ${label}`)
    button.title = [label, move.openingName, formatEval(move.evalAfter)]
      .filter(Boolean)
      .join(' · ')
    button.querySelector('.badge')?.remove()
    // Keep routine moves quiet. A full grade is still available on focus or hover.
    if (['Excellent', 'Good', 'Forced'].includes(grade)) {
      button.className = ''
    } else {
      button.className = grade
      button.querySelector('.san')!.insertAdjacentHTML('beforebegin', badge(grade))
    }
  }

  return {
    annotate(move: ReviewedPly) {
      mark(buttons[move.ply - 1]!, move)
    },
    /** Badge one trial step. Trial grades never reach the recorded game's buttons. */
    gradeTrial(step: number, move: ReviewedPly) {
      const button = trial?.querySelector<HTMLButtonElement>(`[data-step="${step}"]`)
      if (!button || button.dataset.label) return
      mark(button, move)
    },
    trail(
      variation: Variation | undefined,
      seek: (n: number) => void,
      graded?: (ply: Ply) => ReviewedPly | undefined,
    ) {
      const focused = trial?.contains(document.activeElement)
      trial?.remove()
      trial = undefined
      if (!variation) return
      trial = document.createElement('div')
      trial.className = 'trial'
      trial.setAttribute('role', 'group')
      trial.setAttribute('aria-label', 'Trial line')
      const steps = [undefined, ...variation.plies]
      steps.forEach((ply, index) => {
        const step = document.createElement('button')
        step.dataset.step = String(index)
        step.onclick = () => seek(index)
        if (ply) {
          if (index === 1 || ply.color === 'w') step.append(numberOf(ply) + ' ')
          notation(step, ply)
        } else step.textContent = 'Start'
        if (index === variation.cursor) step.setAttribute('aria-current', 'step')
        trial!.append(step)
        const move = ply && graded?.(ply)
        if (move) mark(step, move)
      })
      const parent = buttons[variation.base - 1]?.parentElement
      if (parent) parent.after(trial)
      else list.prepend(trial)
      for (const button of buttons) button.removeAttribute('aria-current')
      const active = trial.querySelector<HTMLButtonElement>('[aria-current]')!
      if (focused) active.focus({ preventScroll: true })
      reveal(active)
    },
    select(index: number) {
      if (trial) return
      const item = buttons[index - 1]
      if (item?.hasAttribute('aria-current')) return
      list.querySelector('[aria-current]')?.removeAttribute('aria-current')
      if (!item) {
        list.scrollTop = 0
        return
      }
      item.setAttribute('aria-current', 'step')
      if (document.activeElement?.closest('.moves')) item.focus({ preventScroll: true })
      reveal(item)
    },
  }
}
