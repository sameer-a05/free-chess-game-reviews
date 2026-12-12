import { formatEval, winPercentWhite } from '../lib/eval-math'
import type { Position } from '../lib/analysis'
import type { ReviewedPly } from '../lib/types'
import { element } from './shared'
import { icon } from './icons'

export const graph = `<section class="card graph"><div class="graph-head"><h2>${icon('graph')}Evaluation</h2><strong id="evaluation"></strong><button id="explain" hidden>Explain this move</button><small>White win chance</small><b id="percent"></b></div>
<div id="chart" role="slider" tabindex="0" aria-label="Go to position" aria-valuemin="0"></div></section>`
export function drawGraph(
  positions: Position[],
  moves: ReviewedPly[],
  index: number,
  total: number,
  jump: (index: number) => void,
  selected?: { pos?: Position },
) {
  const current = selected ? selected.pos : positions[index]
  element('#evaluation').textContent = current ? formatEval(current) : '…'
  element('#evaluation').dataset.depth = current?.depth.toString() ?? ''
  element('#percent').textContent = current ? Math.round(winPercentWhite(current)) + '%' : '–'
  const chart = element('#chart')
  chart.setAttribute('aria-valuemax', String(total))
  chart.setAttribute('aria-valuenow', String(index))
  const w = chart.clientWidth,
    h = chart.clientHeight
  const x = (i: number) => 6 + ((w - 12) * i) / total
  const y = (p: Position) => 6 + (h - 12) * (1 - winPercentWhite(p) / 100)
  const path = positions.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p)).join(' ')
  const dots = moves
    .filter((m) => ['Inaccuracy', 'Mistake', 'Blunder'].includes(m.label))
    .map(
      (m) =>
        `<circle cx="${x(m.ply)}" cy="${y(m.evalAfter)}" r="4.5" class="${m.label}" fill="var(--label)" stroke="#181922" stroke-width="1.5"/>`,
    )
    .join('')
  chart.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">
    <defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#98e4c8" stop-opacity=".5"/><stop offset="1" stop-color="#98e4c8" stop-opacity=".05"/></linearGradient></defs>
    <path d="M0 ${h / 2} H${w}" stroke="#676579" stroke-dasharray="4 4"/>
    ${path ? `<path d="${path}V${h}H6Z" fill="url(#shade)"/><path d="${path}" stroke="#9de5cb" stroke-width="2.5" fill="none" stroke-linejoin="round"/>` : ''}
    <path d="M${x(index)} 0V${h}" stroke="white" stroke-width="1.5"/>
    ${positions[index] ? `<circle cx="${x(index)}" cy="${y(positions[index]!)}" r="5" fill="#2bb987" stroke="white" stroke-width="2"/>` : ''}${dots}</svg>`
  chart.onclick = (e) =>
    jump(Math.round(((e.clientX - chart.getBoundingClientRect().left - 6) / (w - 12)) * total))
}
