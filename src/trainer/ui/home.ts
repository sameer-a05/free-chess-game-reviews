// Home (plan 2.3): one card per repertoire with honest progress, Drill everything due,
// and the Repertoire report card. No streaks, points, badges or reminders.
import { loadHistory, progress, totalDue } from '../lib'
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
  stale?(): boolean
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
  if (ctx.stale?.()) return
  const due = totalDue(ctx.packs, history)
  view.innerHTML = `<section class="home">
    <div class="home-head">
      <div>
        <h1 tabindex="-1">Opening Trainer</h1>
        <p class="muted">Learn your repertoire and drill it against the replies club players really choose.</p>
      </div>
      <button type="button" id="drill-due" class="primary" ${due ? '' : 'disabled'}>${icon('target', 18)}Drill everything due<span class="count">${due}</span></button>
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
  for (const pack of ctx.packs) {
    const p = progress(pack, history)
    const learned = percent(p.learned, p.total)
    const card = document.createElement('article')
    card.className = 'card pack'
    card.dataset.pack = pack.id
    card.dataset.total = String(p.total)
    card.dataset.due = String(p.due)
    card.dataset.learned = String(p.learned)
    card.innerHTML = `<div class="pack-head">
        <span class="side ${pack.color}">${sideName(pack)}</span>
        <h2>${escape(pack.name)}</h2>
      </div>
      <p class="stats">
        <span>${p.total} positions</span><span>${p.due} due</span><span>${learned}% learned</span>
        <span>${p.accuracy === null ? 'No drills yet' : 'Accuracy ' + p.accuracy + '%'}</span>
      </p>
      <div class="meter" role="progressbar" aria-label="Positions learned" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.learned}" aria-valuetext="${p.learned} of ${p.total} learned"><span style="width:${learned}%"></span></div>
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
    list.append(card)
  }
  if (ctx.fixture) {
    const note = document.createElement('p')
    note.className = 'muted fixture-note'
    note.textContent = 'Test fixture loaded. Real repertoires are not built into this copy.'
    list.after(note)
  }
  view.querySelector<HTMLButtonElement>('#drill-due')!.onclick = () => ctx.open('drill', undefined, [], true)

  const load = Object.values(games)[0]
  if (load && ctx.packs.length) {
    try {
      const mod = await load()
      const root = view.querySelector<HTMLElement>('#report')!
      if (mod.mountReport && root.isConnected) {
        root.replaceChildren()
        mod.mountReport(root, ctx.packs, (pack, path, mode) => ctx.open(mode, pack, path))
      }
    } catch {
      // Keep the placeholder.
    }
  }
}
