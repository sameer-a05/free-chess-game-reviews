// Repertoire report for the trainer home and the review-page match (games integration).
// Public API per docs/TRAINER_CONTRACTS.md: mountReport and matchGame.
import { checkMove } from '../play'
import type { Color, Pack } from '../types'
import { line, numbered, reportFor, type Coverage, type Frequency, type Report } from './report'
import { NoAccountError, STORAGE, loadReport, refresh, setLichess, type Snapshot } from './store'
import { extend, suggest, type Check } from './suggest'
import './report.css'

export { matchGame } from './report'
export type { Match } from './report'

export type Open = (pack: Pack, path: string[], mode: 'drill' | 'edit') => void

/** Rows shown per list in the detailed report. */
export const LIST_SIZE = 5

type Props = Partial<Record<string, string | boolean>>
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string | undefined)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue
    if (name === 'text') node.textContent = String(value)
    else node.setAttribute(name, value === true ? '' : value)
  }
  for (const child of children) if (child !== undefined) node.append(child)
  return node
}

const side: Record<Color, string> = { w: 'White', b: 'Black' }
const percent = (part: number, total: number) => (total ? Math.round((100 * part) / total) : 0)
const games = (n: number) => n + (n === 1 ? ' game' : ' games')

/** One sentence per color for the compact card. */
export function summary(coverage: Record<Color, Coverage>): string {
  return (['w', 'b'] as const)
    .map((color) => {
      const { total, covered } = coverage[color]
      if (!total) return `${side[color]}: no games yet.`
      return `${side[color]}: ${covered} of ${games(total)} stayed in your repertoire for 6 moves (${percent(covered, total)}%).`
    })
    .join(' ')
}

function when(time: number) {
  return new Date(time).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

interface State {
  packs: Pack[]
  snapshot: Snapshot
  report: Report
  account: { chesscom: string; lichess: string }
  busy: boolean
  status: string
}

/**
 * Renders the compact report card with an expandable detailed report into `root`.
 * Reads only the local snapshot when mounted. Archives are read when the owner
 * presses the refresh button, and only for a configured account.
 */
export function mountReport(root: HTMLElement, packs: Pack[], open: Open, check: Check = checkMove): void {
  const state: State = {
    packs: [...packs],
    snapshot: { games: [] },
    report: reportFor([], packs),
    account: { chesscom: '', lichess: '' },
    busy: false,
    status: '',
  }
  const section = el('div', { class: 'games-report' })
  root.replaceChildren(section)
  // The trainer home gives us its card; keep its accessible name pointing at our heading.
  if (root.hasAttribute('aria-labelledby')) root.setAttribute('aria-labelledby', 'games-report-title')
  let expanded = false

  // Home has no teardown: the report is gone once the router replaces its card. Stop any
  // engine check then, and never navigate or write to a report that is no longer shown.
  // A root mounted outside the document (a test harness) is never treated as gone.
  const stop = new AbortController()
  const tracked = root.isConnected
  const alive = () => !stop.signal.aborted && (!tracked || root.isConnected)
  if (tracked) {
    const watcher = new MutationObserver(() => {
      if (root.isConnected) return
      watcher.disconnect()
      stop.abort()
    })
    watcher.observe(root.ownerDocument.documentElement, { childList: true, subtree: true })
  }
  const go: Open = (pack, path, mode) => {
    if (alive()) open(pack, path, mode)
  }

  const recompute = () => {
    state.report = reportFor(state.snapshot.games, state.packs)
  }
  const replacePack = (pack: Pack) => {
    state.packs = state.packs.map((p) => (p.id === pack.id ? pack : p))
    recompute()
  }

  async function onRefresh() {
    if (state.busy) return
    state.busy = true
    state.status = 'Reading your recent games…'
    render()
    try {
      const result = await refresh(state.packs)
      await readLocal()
      const due = result.report.due.length
      state.status =
        `Checked ${games(result.snapshot.games.length)}.` +
        (due ? ' Positions where you left your repertoire are due in Drill today.' : '') +
        (result.warnings.length ? ' ' + result.warnings.join(' ') : '')
    } catch (e) {
      state.status = e instanceof Error ? e.message : 'Could not read your recent games. Please retry.'
    } finally {
      state.busy = false
      render()
    }
  }

  async function onLichess(form: HTMLFormElement) {
    const input = form.querySelector('input')!
    try {
      await setLichess(input.value)
      await readLocal()
      state.status = state.account.lichess ? 'Lichess username saved.' : 'Lichess username removed.'
    } catch (e) {
      state.status = e instanceof Error ? e.message : 'Could not save the Lichess username.'
    }
    render()
  }

  async function onAddLine(gap: Frequency, button: HTMLButtonElement, note: HTMLElement) {
    button.disabled = true
    note.textContent = 'Checking a move with Stockfish…'
    try {
      const pick = await suggest(gap, check, stop.signal)
      // Left the page while the engine was thinking: add nothing, go nowhere.
      if (!alive()) return
      const reply = gap.played.uci
      const result = await extend(gap.pack, gap.path, [reply, pick.uci])
      const index = gap.path.length + 1
      const why = pick.source === 'games' ? 'your usual move here, checked by Stockfish' : 'Stockfish’s choice'
      replacePack(result.pack)
      note.textContent = `Added ${numbered(index, pick.san)} (${why}).`
      go(result.pack, result.path.slice(0, index), 'edit')
    } catch (e) {
      if (!alive()) return
      note.textContent = e instanceof Error && e.name !== 'AbortError' ? e.message : 'Could not check a move. Please retry.'
      button.disabled = false
    }
  }

  async function onAddReply(item: Frequency, button: HTMLButtonElement, note: HTMLElement) {
    button.disabled = true
    try {
      const result = await extend(item.pack, item.path, [item.played.uci])
      replacePack(result.pack)
      note.textContent = 'Added. Choose your answer in the editor.'
      go(result.pack, result.path, 'edit')
    } catch (e) {
      if (!alive()) return
      note.textContent = e instanceof Error ? e.message : 'Could not add this reply. Please retry.'
      button.disabled = false
    }
  }

  function coverageTable(report: Report) {
    const head = el('tr', {}, el('th', { scope: 'col', text: 'Color' }),
      ...['Games', 'Stayed 6+ moves', 'Left early', 'Not in repertoire'].map((t) => el('th', { scope: 'col', text: t })))
    const rows = (['w', 'b'] as const).map((color) => {
      const c = report.coverage[color]
      return el('tr', { 'data-color': color }, el('th', { scope: 'row', text: side[color] }),
        el('td', { text: String(c.total) }),
        el('td', { text: c.total ? `${c.covered} (${percent(c.covered, c.total)}%)` : '0' }),
        el('td', { text: String(c.early) }),
        el('td', { text: String(c.outside) }))
    })
    return el('table', { class: 'gr-coverage' }, el('caption', { text: 'Coverage of your recent games' }),
      el('thead', {}, head), el('tbody', {}, ...rows))
  }

  function list(title: string, intro: string, items: Frequency[], row: (item: Frequency) => HTMLElement, empty: string) {
    const body = items.length
      ? el('ol', { class: 'gr-list' }, ...items.slice(0, LIST_SIZE).map(row))
      : el('p', { class: 'gr-muted', text: empty })
    return el('section', { class: 'gr-block' }, el('h3', { text: title }),
      intro ? el('p', { class: 'gr-muted', text: intro }) : undefined, body)
  }

  function gapRow(gap: Frequency) {
    const note = el('span', { class: 'gr-note', role: 'status' })
    const button = el('button', { type: 'button', text: 'Add a line' })
    button.addEventListener('click', () => void onAddLine(gap, button, note))
    const moves = line([...gap.path, gap.played.uci])
    return el('li', { 'data-kind': 'gap' },
      el('span', { class: 'gr-line' }, el('strong', { text: moves }), ` · ${games(gap.count)} · adds to ${gap.pack.name}`),
      button, note)
  }

  function opponentRow(item: Frequency) {
    const note = el('span', { class: 'gr-note', role: 'status' })
    const button = el('button', { type: 'button', text: 'Add this reply' })
    button.addEventListener('click', () => void onAddReply(item, button, note))
    const played = numbered(item.path.length, item.played.san)
    return el('li', { 'data-kind': 'opponent' },
      el('span', { class: 'gr-line' }, `${item.pack.name}: after ${line(item.path)}, opponents played `,
        el('strong', { text: played }), ` · ${games(item.count)}`),
      button, note)
  }

  function ownerRow(item: Frequency) {
    const button = el('button', { type: 'button', text: 'Drill' })
    button.addEventListener('click', () => go(item.pack, item.path, 'drill'))
    const index = item.path.length
    return el('li', { 'data-kind': 'owner' },
      el('span', { class: 'gr-line' }, `${item.pack.name}: after ${line(item.path)}, you played ${numbered(index, item.played.san)}; your line is `,
        el('strong', { text: numbered(index, item.expected!.san) }), ` · ${games(item.count)}`),
      button)
  }

  function lichessForm() {
    const form = el('form', { class: 'gr-lichess' },
      el('label', { for: 'games-report-lichess', text: 'Lichess username (optional)' }),
      el('input', { id: 'games-report-lichess', name: 'lichess', autocomplete: 'off', spellcheck: 'false', maxlength: '30' }),
      el('button', { type: 'submit', text: 'Save' }))
    form.querySelector('input')!.value = state.account.lichess
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      void onLichess(form)
    })
    return form
  }

  function render() {
    if (!alive()) return
    const { report, snapshot, account } = state
    const configured = !!(account.chesscom || account.lichess)
    const refreshButton = el('button', {
      type: 'button', class: 'primary gr-refresh', text: state.busy ? 'Checking…' : 'Check recent games',
      disabled: state.busy || !configured,
      'aria-disabled': !configured ? 'true' : undefined,
      'aria-describedby': !configured ? 'games-report-hint' : undefined,
    })
    refreshButton.addEventListener('click', () => void onRefresh())
    let text: string
    if (snapshot.games.length) text = summary(report.coverage)
    else if (configured) text = 'Check your recent games to see how often they stay in your repertoire.'
    else text = new NoAccountError().message
    const sources = [account.chesscom && `Chess.com (${account.chesscom})`, account.lichess && `Lichess (${account.lichess})`]
      .filter(Boolean).join(' and ')
    const meta = snapshot.updated
      ? `Last checked ${when(snapshot.updated)} · ${games(snapshot.games.length)}${sources ? ' from ' + sources : ''}.`
      : sources ? `Reads finished games from ${sources} when you press the button.` : ''

    const details = el('details', { class: 'gr-details', open: expanded },
      el('summary', { text: 'Detailed report' }),
      coverageTable(report),
      list('Replies your repertoire does not cover', '', report.gaps, gapRow, 'None in these games.'),
      list('Where opponents left the book', '', report.opponents, opponentRow, 'None in these games.'),
      list('Where you left the book', report.owner.length ? 'These positions are due in Drill today.' : '',
        report.owner, ownerRow, 'You stayed in your lines in these games.'),
      lichessForm())
    details.addEventListener('toggle', () => {
      expanded = details.open
    })
    section.replaceChildren(
      el('div', { class: 'gr-head' }, el('h2', { id: 'games-report-title', text: 'Repertoire report' }),
        el('div', { class: 'gr-actions' },
          configured ? undefined : el('span', { class: 'gr-hint', id: 'games-report-hint', text: 'Add a username first' }),
          refreshButton)),
      el('p', { class: 'gr-summary', text }),
      el('p', { class: 'gr-muted gr-meta', text: meta }),
      el('p', { class: 'gr-status', role: 'status', 'aria-live': 'polite', text: state.status }),
      details,
    )
  }

  async function readLocal() {
    const { snapshot, account } = await loadReport()
    state.snapshot = snapshot
    state.account = account
    recompute()
  }

  async function reload() {
    try {
      await readLocal()
    } catch {
      state.status = 'Could not read the saved report.'
    }
    render()
  }

  // A second tab or the popup may change the active accounts while Home is open.
  const changed = (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => {
    if (area !== 'local' || !alive()) return
    const report = changes[STORAGE]
    if (changes.username || (report?.newValue as Snapshot | undefined)?.lichess !== (report?.oldValue as Snapshot | undefined)?.lichess) {
      state.status = ''
      void reload()
    }
  }
  browser.storage.onChanged.addListener(changed)
  stop.signal.addEventListener('abort', () => browser.storage.onChanged.removeListener(changed))
  render()
  void reload()
}
