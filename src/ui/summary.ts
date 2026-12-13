import { DISPLAY_GRADES, type DisplayGrade } from '../lib/classify'
import type { ReviewedPly } from '../lib/types'
import type { Ply } from '../lib/pgn'
import { accuracy, gradeCounts } from '../lib/types'
import { element } from './shared'
import { icon } from './icons'
import { PIECE_VALUE } from '../lib/config'

const symbols: Record<DisplayGrade, string> = {
  Brilliant: '!!',
  Great: '!',
  Book: icon('book'),
  Best: icon('star'),
  Excellent: icon('like'),
  Good: icon('check'),
  Inaccuracy: '?!',
  Mistake: '?',
  Miss: icon('close'),
  Blunder: '??',
  Forced: '→',
}

export const badge = (grade: DisplayGrade) =>
  `<span title="${grade}" class="badge ${grade}" aria-label="${grade}">${symbols[grade]}</span>`

export const player = (side: 'White' | 'Black') =>
  `<div class="player" id="${side}"><div class="avatar ${side}"></div><div class="identity"><div><strong></strong><span></span></div><div class="captured"></div></div><time></time><div class="accuracy"><b>–</b><small>Accuracy</small></div></div>`

const sides = ['White', 'Black'] as const
const identity = (side: 'White' | 'Black') =>
  `<div class="summary-player" id="player-${side}" role="columnheader">
    <span class="initials" aria-hidden="true"></span>
    <div><small>${side}</small><strong></strong></div>
  </div>`

export const summary = `<section class="counts" role="table" aria-label="Game summary">
  <div class="count-row players" role="row">
    <span role="rowheader">Players</span>
    ${sides.map(identity).join('')}
  </div>
  <div class="count-row scores" role="row">
    <span role="rowheader">Accuracy</span>
    <b role="cell" id="accuracy-White">–</b><b role="cell" id="accuracy-Black">–</b>
  </div>
  <div class="grade-rows" role="rowgroup">
  ${DISPLAY_GRADES.map(
    (grade) =>
      `<div class="count-row ${grade}" id="count-${grade}" role="row">
      <span role="rowheader">${grade}</span>
      <b role="cell">–</b><span aria-hidden="true">${badge(grade)}</span><b role="cell">–</b>
    </div>`,
  ).join('')}
  </div>
  <small class="summary-note" hidden></small>
</section>`

export function setPlayers(headers: Record<string, string>) {
  element('.result').textContent = headers.Result || ''
  for (const side of sides) {
    const name = headers[side] && headers[side] !== '?' ? headers[side]! : side
    for (const selector of [`#${side} strong`, `#player-${side} strong`]) {
      const target = element(selector)
      target.title = target.textContent = name
    }
    element(`#player-${side} .initials`).textContent = Array.from(name)[0]!.toUpperCase()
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

/** Counts reconcile per side: graded + forced + pending = that side's half-moves. */
export function renderSummary(moves: ReviewedPly[], game: Ply[]) {
  const graded = moves.filter(Boolean)
  const complete = graded.length === game.length
  const { white, black } = accuracy(graded)
  const forced: string[] = []
  let pending = 0
  for (const [idx, side] of sides.entries()) {
    const color = idx === 0 ? 'w' : 'b'
    const plies = graded.filter((move) => move.color === color)
    const score = plies.length ? (idx === 0 ? white : black).toFixed(1) : '–'
    element(`#${side} .accuracy b`).textContent = score
    element(`#accuracy-${side}`).textContent = score
    const result = gradeCounts(graded, game, color)
    pending += result.pending
    if (result.forced) forced.push(side + ' ' + result.forced)
    for (const grade of DISPLAY_GRADES) {
      const cell = element(`#count-${grade} b:nth-of-type(${idx + 1})`)
      cell.textContent = plies.length || complete ? String(result.counts[grade]) : '–'
    }
  }
  const note = element('.summary-note')
  note.hidden = complete && !forced.length
  note.textContent = [
    !complete && 'Accuracy and counts so far · ' + pending + ' moves still being checked',
    forced.length && 'Only legal move · ' + forced.join(', '),
  ]
    .filter(Boolean)
    .join('  ·  ')
}
