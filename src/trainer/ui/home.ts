// Home (plan 2.3): one card per repertoire with honest progress, Drill everything due,
// and the Repertoire report card. No streaks, points, badges or reminders.
import { HISTORY_KEY, loadHistory, progress, totalDue } from '../lib'
import { icon } from '../../ui/icons'
import type { History, Pack } from '../types'
import { sideName, type Mode } from './data'
import { escape } from './drill'

type Report = { mountReport?: (root: HTMLElement, packs: Pack[], open: (pack: Pack, path: string[], mode: 'drill' | 'edit') => void) => void }
// The games agent's module, if it is part of this build.
const games = import.meta.glob<Report>('../games/index.ts')

export interface HomeContext {
  packs: Pack[]
  fixture: boolean
  notice?: string
  /** True once the page has moved on to another route: Home then renders nothing. */
  signal: AbortSignal
  open(mode: Mode, pack?: Pack, path?: string[], due?: boolean): void
}

const percent = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0)

export async function mountHome(view: HTMLElement, ctx: HomeContext) {
  let history: History = { cards: {}, attempts: [], seen: [] }
  try {
    history = await loadHistory()
  } catch {
    // Progress just starts empty.
  }
  if (ctx.signal.aborted) return
  view.innerHTML = `<section class="home">
    <div class="home-head">
      <div>
        <h1 tabindex="-1">Opening Trainer</h1>
        <p class="muted">Learn your repertoire and drill it against the replies club players really choose.</p>
      </div>
      <button type="button" id="drill-due" class="primary" disabled>${icon('target', 18)}Drill everything due<span class="count">0</span></button>
    </div>
    <p role="alert" id="notice" ${ctx.notice ? '' : 'hidden'}></p>
    <div class="packs"></div>
    <section class="card report" id="report" aria-labelledby="report-title">
      <h2 id="report-title">${icon('graph', 18)}Repertoire report</h2>
      <p class="muted">Compares your recent games with your repertoire. Coming soon.</p>
    </section>
  </section>`
  if (ctx.notice) view.querySelector('#notice')!.textContent = ctx.notice
  const list = view.querySelector<HTMLElement>('.packs')!
  if (!ctx.packs.length) {
    list.innerHTML = `<article class="card empty"><h2>No repertoires yet</h2>
      <p class="muted">The opening packs are still being prepared. They will appear here in a later version.</p></article>`
  }
  const stats: Array<(now: number) => void> = []
  for (const pack of ctx.packs) {
    const card = document.createElement('article')
    card.className = 'card pack'
    card.dataset.pack = pack.id
    card.innerHTML = `<div class="pack-head">
        <span class="side ${pack.color}">${sideName(pack)}</span>
        <h2>${escape(pack.name)}</h2>
      </div>
      <p class="stats"></p>
      <div class="meter" role="progressbar" aria-label="Positions learned" aria-valuemin="0"><span></span></div>
      <div class="pack-actions">
        <button type="button" data-mode="learn">${icon('book', 17)}Learn</button>
        <button type="button" data-mode="drill" class="primary">${icon('target', 17)}Drill</button>
        <button type="button" data-mode="play">${icon('play', 16)}Play it out</button>
      </div>
      <button type="button" class="edit-link" data-mode="edit">${icon('edit', 14)}Edit repertoire</button>`
    for (const button of card.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      const mode = button.dataset.mode as Mode
      button.setAttribute('aria-label', `${button.textContent!.trim()} · ${sideName(pack)} · ${pack.name}`)
      button.onclick = () => ctx.open(mode, pack)
    }
    stats.push((now) => {
      const p = progress(pack, history, now)
      const learned = percent(p.learned, p.total)
      card.dataset.total = String(p.total)
      card.dataset.due = String(p.due)
      card.dataset.learned = String(p.learned)
      card.querySelector('.stats')!.innerHTML = `
        <span>${p.total} positions</span><span>${p.due} due</span><span>${learned}% learned</span>
        <span>${p.accuracy === null ? 'No drills yet' : 'Accuracy ' + p.accuracy + '%'}</span>`
      const meter = card.querySelector('.meter')!
      meter.setAttribute('aria-valuemax', String(p.total))
      meter.setAttribute('aria-valuenow', String(p.learned))
      meter.setAttribute('aria-valuetext', `${p.learned} of ${p.total} learned`)
      meter.querySelector('span')!.style.width = learned + '%'
    })
    list.append(card)
  }
  if (ctx.fixture) {
    const note = document.createElement('p')
    note.className = 'muted fixture-note'
    note.textContent = 'Test fixture loaded. Real repertoires are not built into this copy.'
    list.after(note)
  }
  const drillDue = view.querySelector<HTMLButtonElement>('#drill-due')!
  drillDue.onclick = () => ctx.open('drill', undefined, [], true)
  // Report refreshes, practice in other tabs and ten-minute retries all
  // change these numbers. Preserve focus and the open report while updating.
  let timer: ReturnType<typeof setTimeout> | undefined
  function repaint() {
    clearTimeout(timer)
    if (ctx.signal.aborted) return
    const now = Date.now()
    const due = totalDue(ctx.packs, history, now)
    drillDue.disabled = !due
    drillDue.querySelector('.count')!.textContent = String(due)
    for (const update of stats) update(now)
    let next = Infinity
    for (const card of Object.values(history.cards)) {
      if (card.due > now) next = Math.min(next, card.due)
    }
    if (Number.isFinite(next)) timer = setTimeout(repaint, Math.min(next - now, 2_147_483_647))
  }
  const changed = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && changes[HISTORY_KEY]) {
      void loadHistory().then((h) => {
        history = h
        repaint()
      }).catch(() => {})
    }
  }
  browser.storage.onChanged.addListener(changed)
  ctx.signal.addEventListener('abort', () => {
    clearTimeout(timer)
    browser.storage.onChanged.removeListener(changed)
  })
  repaint()

  const load = Object.values(games)[0]
  if (load && ctx.packs.length) {
    try {
      const mod = await load()
      const root = view.querySelector<HTMLElement>('#report')!
      if (!ctx.signal.aborted && mod.mountReport && root?.isConnected) {
        root.replaceChildren()
        mod.mountReport(root, ctx.packs, (pack, path, mode) => ctx.open(mode, pack, path))
      }
    } catch {
      // Keep the placeholder.
    }
  }
}
