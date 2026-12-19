// The study layout shared by Drill, Learn and Play it out (plan 2.5): board on the left,
// a panel on the right with the coach bubble, the line so far, the opening name and the
// actions, and a drawer with the tree and the options.
import { opening } from '../../lib/opening'
import type { Ply } from '../../lib/pgn'
import { createBoard } from '../../ui/board'
import { connectCoachPicker } from '../../ui/coach-picker'
import { icon } from '../../ui/icons'
import { ROOT } from '../lib'
import type { Edge, Pack } from '../types'
import { sideName, usable } from './data'
import { renderLine } from './notation'

export type Board = ReturnType<typeof createBoard>
export type State = 'idle' | 'watch' | 'opponent' | 'owner' | 'thinking' | 'busy' | 'done'

const MODE_LABEL = { drill: 'Drill', learn: 'Learn', play: 'Play it out', edit: 'Edit' }

export function sessionLayout(mode: keyof typeof MODE_LABEL, actions: string, drawer: string) {
  return `<div class="session" data-mode="${mode}" data-state="idle">
    <section class="play" aria-label="Board">
      <div class="frame"><div id="board"></div></div>
    </section>
    <section class="panel" aria-label="${MODE_LABEL[mode]}">
      <div class="panel-head">
        <button type="button" id="back" title="Back to the repertoires (Esc)">${icon('previous', 16)}Repertoires</button>
        <span class="mode-tag">${MODE_LABEL[mode]}</span>
      </div>
      <div class="opening"><small id="pack-name"></small><h1 id="opening-name"></h1></div>
      <section class="coach">
        <button type="button" id="coach-picker" aria-haspopup="dialog"></button>
        <div class="detail" aria-live="polite">
          <h2 id="verdict"></h2>
          <p id="comment"></p>
        </div>
      </section>
      <p id="prompt" aria-live="polite"></p>
      <div class="actions">${actions}</div>
      <div class="moves" role="group" aria-label="Line so far"></div>
      <details id="drawer">
        <summary>${icon('branch', 16)}Tree and options</summary>
        <div class="drawer-body">${drawer}<div class="tree" role="group" aria-label="Repertoire tree"></div></div>
      </details>
    </section>
  </div>`
}

export function mountSession(view: HTMLElement, mode: keyof typeof MODE_LABEL, actions: string, drawer: string, black: boolean, play: (uci: string) => void) {
  view.innerHTML = sessionLayout(mode, actions, drawer)
  const root = view.querySelector<HTMLElement>('.session')!
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!
  const board = createBoard($('#board'), black, play)
  const disconnectCoach = connectCoachPicker()
  return {
    root,
    $,
    board,
    setState(state: State, fen?: string) {
      root.dataset.state = state
      if (fen) root.dataset.fen = fen
    },
    coach(title: string, text: string, tone?: 'ok' | 'miss' | 'info') {
      const verdict = $('#verdict')
      verdict.textContent = ''
      verdict.className = tone ?? ''
      if (tone === 'ok') verdict.insertAdjacentHTML('afterbegin', icon('check', 18))
      verdict.append(title)
      $('#comment').textContent = text
    },
    prompt(text: string) {
      $('#prompt').textContent = text
    },
    heading(pack: Pack, plies: Ply[]) {
      $('#pack-name').textContent = sideName(pack) + ' · ' + pack.name
      let name: string | undefined
      for (const ply of plies) name = opening(ply, name) ?? name
      $('#opening-name').textContent = name ?? 'Starting position'
    },
    moves(plies: Ply[], marks: Record<number, 'ok' | 'miss'> = {}, onPick?: (index: number) => void) {
      const buttons = renderLine($('.moves'), plies, onPick)
      buttons.forEach((b, i) => {
        const mark = marks[i]
        if (!mark) return
        b.classList.add(mark)
        b.setAttribute('aria-label', b.getAttribute('aria-label') + (mark === 'ok' ? ' · found' : ' · missed'))
      })
      const list = $('.moves')
      list.scrollTop = list.scrollHeight
      return buttons
    },
    destroy() {
      disconnectCoach()
      board.destroy()
    },
  }
}

/** A compact tree of the active repertoire: single-choice runs on one row, branches nested. */
export function renderTree(container: HTMLElement, pack: Pack, current: string[], pick: (path: string[]) => void) {
  container.replaceChildren()
  const currentId = current.join('.')
  let count = 0
  function add(row: HTMLElement, edge: Edge, path: string[]) {
    if (++count > 3000) return
    const ply = path.length
    const number = Math.floor(ply / 2) + 1
    const prefix = ply % 2 === 0 ? number + '. ' : row.childElementCount === 0 ? number + '... ' : ''
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = prefix + edge.san
    button.dataset.tag = edge.tag
    const full = [...path, edge.uci]
    const id = full.join('.')
    button.dataset.path = id
    if (currentId === id || currentId.startsWith(id + '.')) button.classList.add('on')
    if (currentId === id) button.setAttribute('aria-current', 'step')
    button.setAttribute('aria-label', prefix + edge.san + (edge.tag === 'main' ? '' : ' · ' + edge.tag))
    button.onclick = () => pick(full)
    row.append(button)
  }
  function branch(pos: string, path: string[], seen: Set<string>, first?: Edge): DocumentFragment {
    const out = document.createDocumentFragment()
    const row = document.createElement('div')
    row.className = 'branch'
    out.append(row)
    const here = [...path]
    const visited = new Set(seen)
    if (first) {
      add(row, first, here)
      here.push(first.uci)
      pos = first.next
    }
    for (;;) {
      const node = pack.nodes[pos]
      if (!node || visited.has(pos)) return out
      visited.add(pos)
      const moves = node.moves.filter(usable)
      if (!moves.length) return out
      if (moves.length === 1) {
        add(row, moves[0]!, here)
        here.push(moves[0]!.uci)
        pos = moves[0]!.next
        continue
      }
      const list = document.createElement('ul')
      for (const edge of moves) {
        const item = document.createElement('li')
        item.append(branch(pos, here, visited, edge))
        list.append(item)
      }
      out.append(list)
      return out
    }
  }
  container.append(branch(ROOT, [], new Set()))
}
