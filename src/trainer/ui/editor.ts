// Repertoire editor (plan 5): pick a stored alternative or play a new move (engine warning
// above 0.5 pawns, never blocking), add an opponent reply, turn lines on or off, import and
// export PGN, reset. Edits go through the logic overlay; bundled data is never written.
import { edit, exportPgn, importPgn, resetPack, toggleLine } from '../lib'
import { checkMove } from '../play'
import { icon } from '../../ui/icons'
import { playMoveSound } from '../../ui/sound'
import type { Edge, Pack } from '../types'
import { fenAfter, keyAfter, loadPacks, walk, type Mode, type Step } from './data'
import { numberOf } from './notation'
import { mountSession, renderTree, shortcuts } from './session'
import { escape } from './drill'

export interface EditContext {
  pack: Pack
  path: string[]
  /** Called with the effective pack after every change. */
  update(pack: Pack): void
  home(): void
  open(mode: Mode, pack: Pack, path: string[]): void
}

const WARN_PAWNS = 0.5

const actions = `
  <button type="button" id="export" title="Export this repertoire as PGN">${icon('link', 16)}Export PGN</button>
  <button type="button" id="import" title="Import moves from PGN">${icon('book', 16)}Import PGN</button>
  <button type="button" id="reset" title="Remove all your changes to this repertoire">${icon('undo', 16)}Reset</button>`

export function mountEditor(view: HTMLElement, ctx: EditContext) {
  let pack = ctx.pack
  let path = ctx.path
  let steps: Step[] = []
  let check: AbortController | undefined
  let destroyed = false
  const ui = mountSession(view, 'edit', actions, '', pack.color === 'b', (uci) => void onMove(uci))
  const { $, board } = ui
  $('.actions').insertAdjacentHTML(
    'afterend',
    `<section class="choices" aria-labelledby="choices-title">
      <h2 id="choices-title"></h2>
      <p id="warning" role="alert" hidden></p>
      <ul id="choices"></ul>
    </section>`,
  )
  const list = $<HTMLUListElement>('#choices')
  const warning = $('#warning')

  const owner = () => fenAfter(steps).split(' ')[1] === pack.color
  const node = () => pack.nodes[keyAfter(steps)]

  function changed(next: Pack) {
    pack = next
    ctx.update(next)
  }

  function go(next: string[], keepWarning = false) {
    if (destroyed) return
    check?.abort()
    const walked = walk(pack, next, true)
    if (!walked) return
    path = next
    steps = walked
    history.replaceState(null, '', `?pack=${encodeURIComponent(pack.id)}${path.length ? '&path=' + path.join('.') : ''}&mode=edit`)
    if (!keepWarning) warning.hidden = true
    render()
  }

  function render() {
    const fen = fenAfter(steps)
    ui.setState('owner', fen)
    board.show(fen, steps.at(-1)?.edge.uci)
    ui.moves(steps.map((s) => s.ply), {}, (i) => go(path.slice(0, i)))
    ui.heading(pack, steps.map((s) => s.ply))
    renderTree($('.tree'), pack, path, (p) => go(p))
    const mine = owner()
    const here = node()
    const moves = here?.moves ?? []
    $('#choices-title').textContent = mine ? 'Your move here' : 'Replies you face here'
    if (mine) {
      ui.coach('Your move', moves.length ? 'Pick one of your stored moves, or play a new one on the board to make it your move.' : 'No move here yet. Play one on the board to extend the line.', 'info')
    } else {
      ui.coach('Opponent to move', 'Play a reply on the board to add it, or turn replies on and off.', 'info')
    }
    ui.prompt(here?.plan ? 'Plan: ' + here.plan : '')
    const total = moves.reduce((n, e) => n + (e.disabled ? 0 : e.weight), 0)
    list.replaceChildren()
    for (const edge of moves) list.append(row(edge, mine, total))
    if (!moves.length) {
      const empty = document.createElement('li')
      empty.className = 'muted'
      empty.textContent = 'The line ends here.'
      list.append(empty)
    }
  }

  function row(edge: Edge, mine: boolean, total: number) {
    const item = document.createElement('li')
    item.dataset.uci = edge.uci
    const state = edge.disabled ? 'off' : mine && edge.inactive ? 'stored' : mine ? 'active' : 'on'
    item.dataset.state = state
    const ply = path.length
    const label = (ply % 2 === 0 ? Math.floor(ply / 2) + 1 + '. ' : Math.floor(ply / 2) + 1 + '... ') + edge.san
    const share = !mine && total && !edge.disabled ? Math.round((100 * edge.weight) / total) + '%' : ''
    const status = { off: 'Off', stored: 'Stored alternative', active: 'Your move', on: share ? share + ' of games' : 'In your drills' }[state]
    item.innerHTML = `<button type="button" class="go" title="Go to this move"></button>
      <span class="status">${escape(status)}</span>
      <span class="row-actions"></span>`
    const goButton = item.querySelector<HTMLButtonElement>('.go')!
    goButton.textContent = label
    goButton.setAttribute('aria-label', `Go to ${label} · ${status}`)
    goButton.onclick = () => go([...path, edge.uci])
    const actions = item.querySelector('.row-actions')!
    if (mine && edge.inactive && !edge.disabled) {
      const use = document.createElement('button')
      use.type = 'button'
      use.className = 'use'
      use.textContent = 'Use this move'
      use.setAttribute('aria-label', `Use ${label} as your move`)
      use.onclick = () => void apply(() => edit(pack, path, edge.uci), `${label} is now your move.`)
      actions.append(use)
    }
    if (state === 'active') {
      const ideaButton = document.createElement('button')
      ideaButton.type = 'button'
      ideaButton.className = 'idea-edit'
      ideaButton.textContent = edge.idea ? 'Edit idea' : 'Add idea'
      ideaButton.setAttribute('aria-label', `${edge.idea ? 'Edit' : 'Add'} the idea of ${label}`)
      ideaButton.onclick = () => editIdea(edge, label)
      actions.append(ideaButton)
      if (edge.idea) {
        const idea = document.createElement('p')
        idea.className = 'idea'
        idea.textContent = edge.idea
        item.append(idea)
      }
    }
    const toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.className = 'toggle'
    toggle.textContent = edge.disabled ? 'Turn on' : 'Turn off'
    toggle.setAttribute('aria-label', `${edge.disabled ? 'Turn on' : 'Turn off'} the line ${label}`)
    toggle.onclick = () =>
      void apply(() => toggleLine(pack, [...path, edge.uci], Boolean(edge.disabled)), edge.disabled ? `Lines after ${label} are back in your drills.` : `Lines after ${label} are out of your drills.`)
    actions.append(toggle)
    return item
  }

  async function apply(change: () => Promise<Pack>, done: string, next = path) {
    const origin = path
    check?.abort()
    warning.hidden = true
    try {
      changed(await change())
      if (destroyed || origin !== path) return false
      go(next)
      ui.prompt(done)
      return true
    } catch (e) {
      if (destroyed || origin !== path) return false
      // Chessground has already moved the piece. Restore the last saved position.
      render()
      ui.coach('Could not change that', e instanceof Error ? e.message : 'Please try again.', 'miss')
      return false
    }
  }

  async function onMove(uci: string) {
    const existing = node()?.moves.find((e) => e.uci === uci)
    const fen = fenAfter(steps)
    playMoveSound(fen, uci)
    if (existing && !(owner() && existing.inactive)) return go([...path, uci])
    const mine = owner()
    const before = [...path]
    const replaced = mine && Boolean(node()?.moves.some((e) => !e.inactive && !e.disabled))
    const saved = await apply(() => edit(pack, before, uci), mine ? 'This is now your move here.' : 'Reply added. The trainer will play it in your drills.', [...before, uci])
    if (!mine || !saved) return
    // Engine check: warn, never block.
    check?.abort()
    const controller = (check = new AbortController())
    warning.hidden = false
    warning.className = 'checking'
    warning.textContent = 'Checking the new move with Stockfish…'
    try {
      const result = await checkMove(fen, uci, controller.signal)
      if (controller.signal.aborted) return
      if (result.loss > WARN_PAWNS) {
        warning.className = 'warn'
        warning.textContent = `Stockfish rates this move ${result.loss.toFixed(2)} pawns worse than ${result.best}. It is saved anyway.${replaced ? ' Your old move is kept as a stored alternative.' : ''}`
      } else {
        warning.className = 'fine'
        warning.textContent = `Stockfish agrees: within ${WARN_PAWNS} pawns of its best move.`
      }
    } catch {
      if (!controller.signal.aborted) warning.hidden = true
    }
  }

  /** A modal dialog: Tab stays inside it, Escape or Close closes it, and focus goes back to
   * the control that opened it. */
  function dialog(title: string, body: string) {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
    const d = document.createElement('dialog')
    d.className = 'editor-dialog'
    d.setAttribute('aria-labelledby', 'dialog-title')
    d.innerHTML = `<div class="inline"><h2 id="dialog-title">${escape(title)}</h2><button type="button" class="close" aria-label="Close">${icon('close', 18)}</button></div>${body}`
    d.querySelector<HTMLButtonElement>('.close')!.onclick = () => d.close()
    d.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return
      const items = [...d.querySelectorAll<HTMLElement>('button, [href], input, textarea, select')].filter((el) => !(el as HTMLButtonElement).disabled && el.offsetParent !== null)
      const first = items[0]
      const last = items.at(-1)
      if (!first || !last) return
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    })
    d.onclose = () => {
      d.remove()
      if (opener?.isConnected) opener.focus()
    }
    document.body.append(d)
    d.showModal()
    return d
  }

  function editIdea(edge: Edge, label: string) {
    const d = dialog('Idea for ' + label, `<form id="idea-form"><label for="idea-in">What this move is for. It is shown in Learn and after the move in Drill.</label>
      <textarea id="idea-in" rows="4" maxlength="600"></textarea><p role="alert" id="idea-error" hidden></p>
      <div class="inline"><button type="button" id="idea-cancel">Cancel</button><button class="primary">Save idea</button></div></form>`)
    const area = d.querySelector<HTMLTextAreaElement>('#idea-in')!
    area.value = edge.idea ?? ''
    area.focus()
    d.querySelector<HTMLButtonElement>('#idea-cancel')!.onclick = () => d.close()
    d.querySelector<HTMLFormElement>('#idea-form')!.onsubmit = async (e) => {
      e.preventDefault()
      const error = d.querySelector<HTMLElement>('#idea-error')!
      try {
        changed(await edit(pack, path, edge.uci, area.value))
        d.close()
        go(path, true)
        ui.prompt(area.value.trim() ? `Idea for ${label} saved.` : `Idea for ${label} removed.`)
      } catch (err) {
        error.hidden = false
        error.textContent = err instanceof Error ? err.message : 'The idea could not be saved.'
      }
    }
  }

  $('#export').onclick = () => {
    const pgn = exportPgn(pack)
    const d = dialog('Export PGN', `<textarea id="pgn-out" rows="12" readonly aria-label="Repertoire PGN"></textarea>
      <div class="inline"><button type="button" id="copy-pgn">Copy</button><a id="download-pgn" class="button" download="${escape(pack.id)}-repertoire.pgn">Download</a></div>`)
    const area = d.querySelector<HTMLTextAreaElement>('#pgn-out')!
    area.value = pgn
    const url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn' }))
    d.querySelector<HTMLAnchorElement>('#download-pgn')!.href = url
    d.addEventListener('close', () => URL.revokeObjectURL(url))
    d.querySelector<HTMLButtonElement>('#copy-pgn')!.onclick = () => void navigator.clipboard?.writeText(pgn).catch(() => {})
    area.select()
  }

  $('#import').onclick = () => {
    const d = dialog('Import PGN', `<form id="import-form"><label for="pgn-in">Paste a PGN with your moves. New moves are added; nothing is deleted.</label>
      <textarea id="pgn-in" rows="10" required></textarea><p role="alert" id="import-error" hidden></p>
      <button class="primary">Import</button></form>`)
    d.querySelector<HTMLFormElement>('#import-form')!.onsubmit = async (e) => {
      e.preventDefault()
      const text = d.querySelector<HTMLTextAreaElement>('#pgn-in')!.value
      const error = d.querySelector<HTMLElement>('#import-error')!
      try {
        changed(await importPgn(pack, text))
        d.close()
        go(walk(pack, path, true) ? path : [])
        ui.prompt('PGN imported.')
      } catch (err) {
        error.hidden = false
        error.textContent = err instanceof Error ? err.message : 'That PGN could not be imported.'
      }
    }
  }

  $('#reset').onclick = () => {
    const d = dialog('Reset this repertoire?', `<p>This removes every change you made to ${escape(pack.name)}: chosen moves, added replies and switched-off lines. Your drill history stays.</p>
      <div class="inline"><button type="button" id="reset-cancel">Cancel</button><button type="button" id="reset-confirm" class="primary">Reset</button></div>`)
    d.querySelector<HTMLButtonElement>('#reset-cancel')!.onclick = () => d.close()
    d.querySelector<HTMLButtonElement>('#reset-confirm')!.onclick = async () => {
      try {
        await resetPack(pack.id)
        const fresh = (await loadPacks()).packs.find((p) => p.id === pack.id)
        if (fresh) changed(fresh)
        d.close()
        go(walk(pack, path, true) ? path : [])
        ui.prompt('Repertoire reset to the bundled version.')
      } catch {
        d.close()
        ui.coach('Could not reset', 'Please try again.', 'miss')
      }
    }
  }

  $('#back').onclick = () => ctx.home()
  const removeKeys = shortcuts((e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      ctx.home()
    } else if (e.key === 'ArrowLeft' && path.length) {
      e.preventDefault()
      go(path.slice(0, -1))
    } else if (e.key === 'ArrowRight') {
      const next = node()?.moves.find((m) => !m.inactive && !m.disabled)
      if (next) {
        e.preventDefault()
        go([...path, next.uci])
      }
    }
  })
  go(path)

  return () => {
    destroyed = true
    check?.abort()
    removeKeys()
    document.querySelector('dialog.editor-dialog')?.remove()
    ui.destroy()
  }
}
