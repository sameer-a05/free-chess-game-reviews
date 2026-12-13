import { formatEval, winPercentWhite } from '../lib/eval-math'
import type { Position } from '../lib/analysis'
import type { ReviewedPly } from '../lib/types'
import { element } from './shared'
import { icon } from './icons'

export const graph = `<section class="graph">
  <div class="graph-head">
    <h2>${icon('graph', 15)}Evaluation</h2>
    <strong id="evaluation"></strong>
    <small id="counter"></small>
  </div>
  <div id="chart"></div>
</section>`

export function drawGraph(
  positions: Position[],
  moves: ReviewedPly[],
  index: number,
  total: number,
  jump: (index: number) => void,
  selected?: { pos?: Position; overview?: boolean },
) {
  const current = selected ? selected.pos : positions[index]
  element('#evaluation').textContent = current ? formatEval(current) : '…'
  element('#evaluation').dataset.depth = current?.depth.toString() ?? ''
  element('#percent').textContent = current ? Math.round(winPercentWhite(current)) + '%' : '–'
  const chart = element('#chart')
  const overview = selected?.overview ?? !!chart.closest('.overview')
  chart.tabIndex = overview ? -1 : 0
  chart.setAttribute('role', overview ? 'img' : 'slider')
  chart.setAttribute('aria-label', overview ? 'White’s evaluation over the game' : 'Go to position')
  if (overview) {
    for (const attr of ['aria-valuenow', 'aria-valuemin', 'aria-valuemax'])
      chart.removeAttribute(attr)
  } else {
    chart.setAttribute('aria-valuemin', '0')
    chart.setAttribute('aria-valuemax', String(total))
    chart.setAttribute('aria-valuenow', String(index))
  }

  const w = chart.clientWidth
  const h = chart.clientHeight
  const x = (i: number) => 5 + ((w - 10) * i) / Math.max(1, total)
  const y = (p: Position) => 6 + (h - 12) * (1 - winPercentWhite(p) / 100)

  // Avoid drawing a fictitious evaluation in gaps between completed searches.
  let area = ''
  for (let i = 0; i < positions.length; i++) {
    const pos = positions[i]
    if (!pos) continue
    if (!positions[i - 1]) area += `M${i ? x(i) : 0} ${h}V${y(pos)}`
    area += `L${x(i)} ${y(pos)}`
    if (!positions[i + 1]) area += `H${i === total ? w : x(i) + 1}V${h}Z`
  }
  const dots = moves
    .filter(
      (m) =>
        m &&
        ['Brilliant', 'Great', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder'].includes(
          m.displayGrade ?? m.label,
        ),
    )
    .map(
      (m) => `<circle cx="${x(m.ply)}" cy="${y(m.evalAfter)}" r="4"
      class="${m.displayGrade ?? m.label}" fill="var(--label)" stroke="#24211e" stroke-opacity=".3"/>`,
    )
    .join('')
  const cursor = overview
    ? ''
    : `<path d="M${x(index)} 0V${h}" stroke="#91c963" stroke-width="2.5"/>`
  chart.innerHTML = `<svg width="100%" height="100%" aria-hidden="true">
    ${area ? `<path d="${area}" fill="#faf9f5"/>` : ''}
    <path d="M0 ${h / 2} H${w}" stroke="#ada9a1" opacity=".5"/>
    ${dots}${cursor}
  </svg>`
  chart.onclick = overview
    ? null
    : (e) => {
        const ratio = (e.clientX - chart.getBoundingClientRect().left - 5) / (w - 10)
        jump(Math.max(0, Math.min(total, Math.round(ratio * total))))
      }
}
