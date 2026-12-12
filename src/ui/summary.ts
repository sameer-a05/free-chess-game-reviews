import { LABELS, type Label } from '../lib/classify'
import type { ReviewedPly } from '../lib/types'
import { accuracy } from '../lib/types'
import { element } from './shared'
import { icon } from './icons'

const symbols: Record<Label, string> = {
  Brilliant: '!!',
  Great: '!',
  Best: '★',
  Excellent: '✓',
  Good: '✓',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
  Forced: '→',
}
export const badge = (label: Label) =>
  `<span title="${label}" class="badge ${label}" aria-label="${label}">${symbols[label]}</span>`
const player = (side: string) =>
  `<div class="player" id="${side}"><div class="ring"><b>–</b></div><div class="identity"><div><i class="piece"></i><strong></strong><span></span></div><small>Accuracy</small></div></div>`
export const players = `<div class="players card">${player('White')}<strong class="result"></strong>${player('Black')}</div>`
export const summary = `<section class="card counts"><h2>${icon('stats')}Summary</h2>
<div class="count-row count-head"><span>Move quality</span><i title="White" class="piece"></i><i title="Black" class="piece black"></i></div>
${LABELS.map((label) => `<div class="count-row" id="count-${label}"><span>${badge(label)}${label}</span><b>0</b><b>0</b></div>`).join('')}</section>`
export function setPlayers(headers: Record<string, string>) {
  element('.result').textContent = headers.Result || ''
  for (const side of ['White', 'Black']) {
    const name = element('#' + side + ' strong')
    name.title = name.textContent = headers[side] && headers[side] !== '?' ? headers[side]! : side
    const elo = headers[side + 'Elo']
    element('#' + side + ' .identity span').textContent = elo && elo !== '?' ? elo : ''
  }
}
export function renderSummary(moves: ReviewedPly[]) {
  const { white, black } = accuracy(moves)
  for (const [idx, c] of ['w', 'b'].entries()) {
    const plies = moves.filter((m) => m.color === c)
    const acc = idx === 0 ? white : black
    const ring = element(idx === 0 ? '#White .ring' : '#Black .ring')
    ring.style.setProperty('--accuracy', acc + '%')
    ring.firstElementChild!.textContent = plies.length ? acc.toFixed(1) : '–'
    for (const label of LABELS) {
      const count = plies.filter((p) => p.label === label).length
      const cell = element('#count-' + label + ' b:nth-of-type(' + (idx + 1) + ')')
      cell.textContent = String(count)
      cell.classList.toggle('zero', !count)
    }
  }
}
