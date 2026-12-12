import '../../ui/shared.css'
import './style.css'
import { NAME } from '../../lib/config'
import { listReviews } from '../../lib/cache'
import { trends } from '../../lib/trends'
import { getUsername } from '../../lib/storage'
import { brand, element, message } from '../../ui/shared'
import { icon } from '../../ui/icons'

document.title = 'Trends · ' + NAME
element('#app').innerHTML = `${brand}
<header><h1>Review trends</h1><select aria-label="Player filter" hidden><option value="me"></option><option value="all">All players</option></select></header>
<p id="caption" class="muted"></p>
<section id="panels" hidden>
<article><h2>${icon('graph')}Accuracy by time class</h2><div id="classes"></div></article>
<div class="grid"><article><h2>${icon('stats')}Blunders by phase</h2><div id="phases"></div></article>
<article><h2>${icon('target')}Most common blunders</h2><div id="types"></div></article></div>
<p class="muted">Based on completed reviews saved in this browser. Blunder types are estimates from move and engine data.</p></section>`
type Bar = { title: string; value: number; caption?: string }
function bars(id: string, rows: Bar[], max: number, digits = 0) {
  const container = element('#' + id)
  container.replaceChildren()
  if (!rows.length || !max) {
    container.textContent = 'No blunders recorded.'
    return
  }
  for (const { title, value, caption } of rows) {
    const row = document.createElement('div')
    row.className = 'row'
    const name = document.createElement('strong')
    name.textContent = title
    const subtitle = document.createElement('small')
    subtitle.textContent = caption || ''
    name.append(subtitle)
    const meter = document.createElement('meter')
    meter.min = 0
    meter.max = max
    meter.value = value
    meter.setAttribute('aria-label', title)
    const amount = document.createElement('b')
    amount.textContent = value.toFixed(digits) + (digits ? '%' : '')
    row.append(name, meter, amount)
    container.append(row)
  }
}
function counts(id: string, data: Record<string, number>) {
  const rows = Object.entries(data)
    .map(([title, value]) => ({ title, value }))
    .sort((a, b) => b.value - a.value)
  bars(id, rows, rows[0]?.value || 0)
}
async function load() {
  const [reviews, name] = await Promise.all([listReviews(), getUsername()])
  const select = element<HTMLSelectElement>('select')
  select.hidden = !name
  select.options[0]!.textContent = name
  function render() {
    const user = select.value === 'all' ? '' : name
    const data = trends(reviews, user)
    element('#caption').textContent = data.games
      ? data.games + ' reviewed game' + (data.games === 1 ? '' : 's') + ' · ' + (user || 'Both sides')
      : user
        ? 'No reviews for this username yet. Choose All players to see other games.'
        : 'Review a finished game to see your trends.'
    element('#panels').hidden = !data.games
    bars(
      'classes',
      data.classes.map((c) => ({
        title: c.name,
        value: c.accuracy,
        caption: c.count + ' game' + (c.count === 1 ? '' : 's'),
      })),
      100,
      1,
    )
    counts('phases', data.phases)
    counts('types', data.types)
  }
  select.onchange = render
  render()
}
void load().catch((e) => {
  element('#caption').textContent = message(e)
})
