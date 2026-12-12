import { type Score, formatEval, winPercentWhite } from '../lib/eval-math'
import { element } from './shared'
export function evalBar(position?: Score) {
  const value = position ? formatEval(position) : '…'
  const pct = position ? winPercentWhite(position) : 50
  const bar = element('#bar')
  bar.style.setProperty('--white', pct + '%')
  bar.classList.toggle('dark', pct < 50)
  bar.classList.toggle('mate', value.includes('Checkmate'))
  bar.title = value
  element('#bar b').textContent = value
}
