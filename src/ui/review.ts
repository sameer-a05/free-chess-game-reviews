import { connectExplanations } from './explain'
import { practice } from './practice'
import { targets } from '../lib/practice'
import type { ParsedGame, Ply } from '../lib/pgn'
import { terminalScore, type Position } from '../lib/analysis'
import { type ReviewedPly, annotate } from '../lib/types'
import { DEPTHS, DEPTH_DEEP, LINE_LENGTH } from '../lib/config'
import { Variation, sanLine } from '../lib/variation'
import { Explorer } from '../lib/explore'
import { brand, element, message } from './shared'
import { graph, drawGraph } from './eval-graph'
import { evalBar } from './eval-bar'
import { player, summary, setPlayers, setMaterial, renderSummary } from './summary'
import { moveList, numberOf } from './move-list'
import { createBoard } from './board'
import { icon } from './icons'
import { renderCoach } from './coach'
import { connectCoachPicker } from './coach-picker'

const controls = `<div class="controls">
  <button id="first" title="First position (Home)" aria-label="First">${icon('first', 22)}</button>
  <button id="previous" title="Previous move (←)" aria-label="Previous">${icon('previous', 22)}</button>
  <button id="next" title="Next move (→)">Next move ${icon('next', 20)}</button>
  <button id="last" title="Last position (End)" aria-label="Last">${icon('last', 22)}</button>
  <button id="flip" title="Flip board" aria-label="Flip">${icon('flip', 20)}</button>
  <label title="Show suggested move arrows"><input id="best" type="checkbox" checked><i></i>Best move</label></div>`
function layout() {
  return `<div class="page">
  <header>${brand}<div class="meta"><span>${icon('time', 16)}<span id="time"></span></span><span>${icon('date', 16)}<span id="date"></span></span>
    <a id="source" target="_blank" rel="noopener noreferrer" hidden>Game ${icon('link', 15)}</a></div>
    <button id="practice" hidden>${icon('target')}Practice my mistakes</button>
    <select id="depth" aria-label="Analysis depth">${Object.entries(DEPTHS)
      .map(([key, d]) => `<option value="${d}">${key} · ${d}</option>`)
      .join('')}</select>
  </header>
  <div class="body">
    <section class="play">${player('Black')}
      <div class="stage"><div id="bar"><b></b></div><div class="frame"><div id="board"></div></div></div>
      ${player('White')}
    </section>
    <div class="insights">
      <div class="review-head"><h1>${icon('graph', 24)}Game Review</h1><strong class="result"></strong>
        <div class="progress"><span id="status"></span><progress></progress></div></div>
      <section class="coach"><button id="coach-picker" aria-haspopup="dialog"></button>
        <div class="detail" aria-live="polite"><div class="feedback"><h2 id="verdict"></h2><span id="swing"></span></div>
        <p id="comment"></p><div id="alternatives"></div></div>
      </section>
      <div class="advice">
        <div class="advice-title"><b id="turn-label"></b><small id="search-depth"></small>
          <button id="deeper" title="Analyze just this position at depth ${DEPTH_DEEP}">${icon('zoom', 15)}Go deeper</button></div>
        <div class="continuation"><button id="play-reply"></button><span id="pv"></span></div>
      </div>
      <section id="variation" hidden><div class="variation-title">${icon('branch')}<b>Variation</b><button id="return-game">${icon('undo', 15)}Back to game</button></div><div class="steps"></div></section>
      <div class="tabs"><button id="moves-tab" aria-pressed="true">Moves</button><button id="summary-tab" aria-pressed="false">Summary</button>
        <small id="opening" hidden></small><small id="counter"></small></div>
      <div class="breakdown">${summary}<div class="moves"></div></div>
      ${graph}${controls}
    </div>
  </div></div>`
}

export type ReviewCursor = { index: number; variation?: Variation; black: boolean }
export function mountReview(
  game: ParsedGame,
  username: string,
  depth: number,
  url?: string,
  resume?: ReviewCursor,
) {
  element('#app').innerHTML = layout()
  const disconnectCoachPicker = connectCoachPicker()
  const { headers, plies } = game
  setPlayers(headers)
  element('#date').textContent =
    headers.Date && !headers.Date.includes('?') ? headers.Date.replaceAll('.', ' / ') : 'Undated'
  const tc = headers.TimeControl?.match(/^(\d+)(?:\+(\d+))?$/)
  element('#time').textContent = tc
    ? (Number(tc[1]) % 60 ? tc[1] + ' s' : Number(tc[1]) / 60 + ' min') +
      (tc[2] ? ' + ' + tc[2] + ' s' : '')
    : 'Untimed'
  if (url) {
    const link = element<HTMLAnchorElement>('#source')
    link.href = url
    link.hidden = false
  }

  let black =
    resume?.black ?? Boolean(username && username.toLowerCase() === headers.Black?.toLowerCase())
  let index = resume?.index ?? 0
  let variation = resume?.variation
  let position: Position | undefined, current: ReviewedPly | undefined
  let targetDepth = depth
  let fen = game.initialFen
  let ply: Ply | undefined
  const positions: Position[] = []
  const moves: ReviewedPly[] = []
  // Results for a requested move can arrive before its neighbors finish.
  // Keep them out of the graph and totals until the contiguous prefix catches up.
  const ready = new Map<number, Position>()
  let prioritize: ((i: number) => void) | undefined
  const board = createBoard(element('#board'), black, play)
  const list = moveList(plies, jump)
  const best = element<HTMLInputElement>('#best')
  const status = element('#status')
  const progress = element<HTMLProgressElement>('progress')
  const explorer = new Explorer()
  const ai = connectExplanations(() => current)
  const reply = element<HTMLButtonElement>('#play-reply')
  const deeper = element<HTMLButtonElement>('#deeper')
  const line = element('#variation')
  const steps = element('.steps')
  const at = () => variation?.cursor ?? index
  const total = () => variation?.plies.length ?? plies.length
  progress.max = plies.length + 1
  progress.value = 0
  status.textContent = 'Starting Stockfish…'
  element('.play').classList.toggle('flipped', black)

  function chart() {
    drawGraph(positions, moves, variation?.base ?? index, plies.length, jump, { pos: position })
    element('.graph h2').innerHTML = icon('graph') + (variation ? 'Game graph' : 'Evaluation')
  }
  function tab(report: boolean) {
    element('.moves').hidden = report
    element('.counts').hidden = !report
    element('#moves-tab').setAttribute('aria-pressed', String(!report))
    element('#summary-tab').setAttribute('aria-pressed', String(report))
    if (!report) list.select(variation?.base ?? index)
  }
  element('#moves-tab').onclick = () => tab(false)
  element('#summary-tab').onclick = () => tab(true)

  // The original index stays put while the variation has its own local cursor.
  function jump(n: number) {
    variation = undefined
    index = Math.max(0, Math.min(plies.length, n))
    navigate()
  }
  function seek(n: number) {
    if (!variation) return jump(n)
    variation.seek(n)
    navigate()
  }
  function play(uci: string) {
    variation ??= new Variation(game, index)
    variation.play(uci)
    navigate()
  }
  function retry(uci?: string) {
    if (variation) variation.seek(variation.cursor - 1)
    else variation = new Variation(game, index - 1)
    if (uci) variation.play(uci)
    navigate()
  }
  function trail() {
    line.hidden = !variation
    steps.replaceChildren()
    if (!variation) return
    const branch = variation
    const labels = ['Start', ...branch.plies.map((m) => numberOf(m) + ' ' + m.san)]
    for (const [i, san] of labels.entries()) {
      const step = document.createElement('button')
      step.textContent = san
      step.dataset.step = String(i)
      if (i === branch.cursor) step.setAttribute('aria-current', 'step')
      step.onclick = () => seek(i)
      steps.append(step)
    }
    const active = steps.children[branch.cursor] as HTMLElement
    steps.scrollLeft = active.offsetLeft - steps.clientWidth / 2 + active.clientWidth / 2
  }
  function arrows(preview = false) {
    const alternative = current?.bestMoveUci !== ply?.uci ? current?.bestMoveUci : undefined
    const suggested =
      preview || variation ? position?.bestMoveUci : (alternative ?? position?.bestMoveUci)
    board.annotate(ply?.uci, best.checked ? suggested : undefined, current?.label)
  }
  function suggest() {
    const next = element('#turn-label'),
      pv = element('#pv')
    const values = position?.bestMoveUci ? sanLine(fen, position.pv.slice(0, LINE_LENGTH)) : []
    const color = fen.split(' ')[1] === 'w' ? 'White' : 'Black'
    next.textContent = ply?.terminal ? 'End of line' : color + ' to move'
    element('#search-depth').textContent = position?.depth
      ? 'Stockfish · ' + position.depth + (position.depth < targetDepth ? ' → ' + targetDepth : '')
      : ''
    deeper.hidden =
      Boolean(ply?.terminal) || targetDepth >= DEPTH_DEEP || (position?.depth ?? 0) >= DEPTH_DEEP
    reply.disabled = !values.length
    reply.removeAttribute('data-uci')
    reply.onclick = null
    pv.textContent = values.slice(1).join('   ')
    reply.textContent = ply?.terminal
      ? ply.terminal === 'checkmate'
        ? 'Checkmate'
        : 'Draw'
      : 'Finding a move…'
    if (values.length && position) {
      const uci = position.bestMoveUci
      reply.dataset.uci = uci
      reply.innerHTML = icon('play', 16) + 'Play ' + values[0]
      reply.title = 'Play Stockfish’s recommendation for ' + color
      reply.onclick = () => play(uci)
    }
  }
  const original = (f: string) => {
    const i = f === game.initialFen ? 0 : plies.findIndex((p) => p.fenAfter === f) + 1
    const pos = i || f === game.initialFen ? (positions[i] ?? ready.get(i)) : undefined
    // A repetition draw belongs to a particular game history, not solely a FEN.
    return variation && pos?.depth === 0 ? undefined : pos
  }
  function refresh() {
    position = ply?.terminal ? terminalScore(ply) : explorer.lookup(fen, original(fen))
    const before = ply ? explorer.lookup(ply.fenBefore, original(ply.fenBefore)) : undefined
    current =
      (!variation && moves[index - 1]) ||
      (ply && before?.bestMoveUci && position ? annotate(ply, before, position) : undefined)
    renderCoach(ply, current, position, Boolean(variation), best.checked, () => retry(), retry)
    ai.update()
    arrows()
    evalBar(position)
    suggest()
    list.select(variation?.base ?? index)
    chart()
  }

  function search() {
    const jobs: { fen: string; depth: number }[] = []
    function request(f: string, target: number) {
      if ((explorer.lookup(f, original(f))?.depth ?? 0) >= target) return
      const i = f === game.initialFen ? 0 : plies.findIndex((p) => p.fenAfter === f) + 1
      if (
        prioritize &&
        target <= depth &&
        (i || f === game.initialFen) &&
        !plies[i - 1]?.terminal
      ) {
        prioritize(i)
      } else jobs.push({ fen: f, depth: target })
    }
    if (ply) request(ply.fenBefore, depth)
    if (!ply?.terminal) request(fen, targetDepth)
    void explorer.search(jobs, refresh, (e) => {
      reply.textContent = 'Retry search'
      reply.title = message(e)
      reply.disabled = false
      reply.onclick = search
      reply.removeAttribute('data-uci')
    })
  }
  function navigate(interactive = true) {
    targetDepth = depth
    ply = variation ? variation.plies[variation.cursor - 1] : plies[index - 1]
    fen = variation?.fen ?? ply?.fenAfter ?? game.initialFen
    board.show(fen, ply?.uci, !!ply?.terminal)
    setMaterial(fen, plies.slice(0, variation?.base ?? index))
    trail()
    element('#counter').textContent = (variation?.base ?? index) + ' / ' + plies.length
    element<HTMLButtonElement>('#previous').disabled = element<HTMLButtonElement>(
      '#first',
    ).disabled = at() === 0
    element<HTMLButtonElement>('#next').disabled = element<HTMLButtonElement>('#last').disabled =
      at() === total()
    refresh()
    if (interactive) search()
  }
  deeper.onclick = () => {
    targetDepth = DEPTH_DEEP
    suggest()
    search()
  }
  reply.onmouseenter = () => arrows(true)
  reply.onmouseleave = () => arrows()
  best.onchange = () => refresh()
  element('#return-game').onclick = () => jump(index)
  const keys: Record<string, () => void> = {
    Home: () => seek(0),
    End: () => seek(total()),
    ArrowLeft: () => seek(at() - 1),
    ArrowRight: () => seek(at() + 1),
    Escape: () => {
      if (variation) jump(index)
    },
  }
  const keyboard = (e: KeyboardEvent) => {
    if (
      document.querySelector('dialog[open]') ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      (e.target as Element)?.matches('select,textarea,input:not([type=checkbox])')
    )
      return
    if (Object.hasOwn(keys, e.key)) {
      e.preventDefault()
      keys[e.key]!()
    }
  }
  document.addEventListener('keydown', keyboard)
  window.addEventListener('resize', chart)
  element('#first').onclick = keys.Home!
  element('#previous').onclick = keys.ArrowLeft!
  element('#next').onclick = keys.ArrowRight!
  element('#last').onclick = keys.End!
  element('#flip').onclick = () => {
    black = !black
    element('.play').classList.toggle('flipped', black)
    board.flip()
    arrows()
  }
  navigate(Boolean(resume && (index || variation)))
  return {
    moves,
    positions,
    jump,
    cursor: () => ({ index, variation, black }),
    registerPriority(fn: (i: number) => void) {
      prioritize = fn
    },
    onPosition(pos: Position, i: number) {
      ready.set(i, pos)
      const f = i ? plies[i - 1]!.fenAfter : game.initialFen
      if (i > positions.length && (fen === f || ply?.fenBefore === f)) refresh()
    },
    accept(pos: Position, i: number) {
      ready.delete(i)
      positions.push(pos)
      if (i) {
        const move = annotate(plies[i - 1]!, positions[i - 1]!, pos)
        list.annotate(move)
        moves.push(move)
        renderSummary(moves)
      }
      progress.value = i + 1
      status.textContent = 'Analyzing ' + i + ' / ' + plies.length
      if (
        (!variation && index === i) ||
        (variation && (fen === plies[i - 1]?.fenAfter || variation.base === i))
      )
        refresh()
      else chart()
    },
    restore(plies: ReviewedPly[]) {
      positions.push(plies[0]!.evalBefore, ...plies.map((m) => m.evalAfter))
      for (const ply of plies) {
        list.annotate(ply)
        moves.push(ply)
      }
      renderSummary(moves)
    },
    done() {
      const exercises = targets(game, moves, username)
      if (exercises.length) {
        element('#practice').hidden = false
        element('#practice').onclick = () => practice(exercises)
      }
      status.innerHTML = icon('check', 16) + 'Analysis complete'
      progress.hidden = true
      refresh()
    },
    destroy() {
      disconnectCoachPicker()
      explorer.cancel()
      board.destroy()
      ai.destroy()
      window.removeEventListener('resize', chart)
      document.removeEventListener('keydown', keyboard)
    },
  }
}
