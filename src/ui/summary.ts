import { LABELS, type Label } from '../lib/classify'
import type { ReviewedPly } from '../lib/types'
import type { Ply } from '../lib/pgn'
import { accuracy } from '../lib/types'
import { element } from './shared'
import { PIECE_VALUE } from '../lib/config'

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
export const player = (side: 'White' | 'Black') =>
  `<div class="player" id="${side}"><div class="avatar ${side}"></div><div class="identity"><div><strong></strong><span></span></div><div class="captured"></div></div><time></time><div class="accuracy"><b>–</b><small>Accuracy</small></div></div>`
export const summary = `<section class="counts" hidden><div class="count-row count-head"><span>Move quality</span><span>White</span><span>Black</span></div>
${LABELS.map((label) => `<div class="count-row" id="count-${label}"><span>${badge(label)}${label}</span><b>0</b><b>0</b></div>`).join('')}</section>`

export function setPlayers(headers: Record<string, string>) {
  element('.result').textContent = headers.Result || ''
  for (const side of ['White', 'Black']) {
    const name = element('#' + side + ' strong')
    name.title = name.textContent = headers[side] && headers[side] !== '?' ? headers[side]! : side
    const elo = headers[side + 'Elo']
    element('#' + side + ' .identity span').textContent = elo && elo !== '?' ? '(' + elo + ')' : ''
  }
}
export function setMaterial(fen: string, history: Ply[]) {
  const pieces = fen.split(' ')[0]!
  const material = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' } as const
  let balance = 0
  for (const side of ['White', 'Black']) {
    const rail = element('#' + side + ' .captured')
    rail.replaceChildren()
    const clock = element('#' + side + ' time')
    const value = history.findLast((p) => p.color === (side === 'White' ? 'w' : 'b'))?.clock
    clock.hidden = !value
    clock.textContent = value?.replace(/^0:/, '').split('.')[0] ?? ''
    for (const key of Object.keys(material) as Array<keyof typeof material>) {
      const diff = pieces.split(key.toUpperCase()).length - pieces.split(key).length
      if ((side === 'White' ? diff : -diff) <= 0) continue
      balance += diff * PIECE_VALUE[key]
      for (let i = 0; i < Math.abs(diff); i++) {
        const piece = document.createElement('i')
        piece.className = material[key] + ' ' + (side === 'White' ? 'black' : 'white')
        rail.append(piece)
      }
    }
  }
  if (balance)
    element(balance > 0 ? '#White .captured' : '#Black .captured').append(' +' + Math.abs(balance))
}
export function renderSummary(moves: ReviewedPly[]) {
  const { white, black } = accuracy(moves)
  for (const [idx, c] of ['w', 'b'].entries()) {
    const plies = moves.filter((m) => m.color === c)
    element(idx === 0 ? '#White .accuracy b' : '#Black .accuracy b').textContent = plies.length
      ? (idx === 0 ? white : black).toFixed(1)
      : '–'
    for (const label of LABELS) {
      const count = plies.filter((p) => p.label === label).length
      const cell = element('#count-' + label + ' b:nth-of-type(' + (idx + 1) + ')')
      cell.textContent = String(count)
      cell.classList.toggle('zero', !count)
    }
  }
}
