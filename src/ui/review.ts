import { connectExplanations } from './explain'
import { opening } from '../lib/opening'
import { practice } from './practice'
import { targets } from '../lib/practice'
import { type ParsedGame } from '../lib/pgn'
import { type Position } from '../lib/analysis'
import { type ReviewedPly, annotate } from '../lib/types'
import { formatEval } from '../lib/eval-math'
import { Chess } from 'chess.js'
import { DEPTHS } from '../lib/config'
import { brand, element } from './shared'
import { graph, drawGraph } from './eval-graph'
import { evalBar } from './eval-bar'
import { players, summary, setPlayers, renderSummary, badge } from './summary'
import { moveList, numberOf } from './move-list'
import { createBoard } from './board'
import { icon } from './icons'

const controls = `<div class="controls card">${(['first', 'previous', 'next', 'last', 'flip'] as const)
  .map(
    (action) =>
      `<button type="button" id="${action}" title="${action}" aria-label="${action}">${icon(action, 21)}</button>`,
  )
  .join('')}
  <label><input id="best" type="checkbox" checked><i></i>Show best move</label></div>`
function layout() {
  return `<div class="page"><header>${brand}
  <div class="meta"><span>${icon('time', 16)}<span id="time"></span></span><span>${icon('date', 16)}<span id="date"></span></span>
  <a id="source" target="_blank" rel="noopener noreferrer" hidden>Game ${icon('link', 15)}</a></div>
  <button id="practice" hidden>Practice my mistakes</button><select id="depth" aria-label="Analysis depth">${Object.entries(
    DEPTHS,
  )
    .map(([key, d]) => `<option value="${d}">${key} · ${d}</option>`)
    .join(
      '',
    )}</select><div class="progress"><span id="status"></span><progress></progress></div></header>
  <div class="body"><section class="play"><div class="stage"><div id="bar"><b></b></div><div id="board"></div></div>${controls}</section>
  <div class="insights">${players}
  <div class="breakdown">${summary}
    <section class="card notation"><h2>${icon('list')}Moves<small id="counter"></small></h2><div class="moves"></div></section>
  </div>
  <section class="card detail" aria-live="polite"></section></div></div>${graph}</div>`
}

function renderDetail(
  move: ReviewedPly | undefined,
  pos: Position | undefined,
  index: number,
  game: ParsedGame,
  showBest: boolean,
) {
  const detail = element('.detail')
  if (!move) {
    const ply = game.plies[index - 1]
    const first = !index && pos && showBest ? new Chess(game.initialFen).move(pos.bestMoveUci).san : ''
    detail.innerHTML = `<h2>${icon('target')}${ply ? numberOf(ply) + ' ' + ply.san : 'Starting position'} <small>${pos ? formatEval(pos) : 'Analyzing…'}</small></h2>
      <p>${first ? 'Best move <b>' + first + '</b> · ' : ''}Use the arrow keys or select a move to explore the game.</p>`
    return
  }
  const isBest = move.bestMoveUci === move.uci
  detail.innerHTML = `<h2>${badge(move.label)}${numberOf(move)} ${move.san} <span class="${move.label}">${move.label}</span>
    <small>${formatEval(move.evalBefore)} ${icon('right', 15)} ${formatEval(move.evalAfter)}</small></h2>
    <div id="opening" hidden></div>
    <p>${move.note ? '<b>' + move.note + '</b> · ' : ''}${move.color === 'w' ? 'White' : 'Black'} win chance <b>${Math.round(move.winBefore)}% → ${Math.round(move.winAfter)}%</b>
    ${showBest && !isBest ? ' · Best was <b class="alternative">' + move.bestSan + '</b>' : ''}</p>`
  const name = opening(move)
  if (name) {
    const label = element('#opening')
    label.hidden = false
    label.textContent = 'Book · ' + name
    label.title = name
  }
}

export function mountReview(game: ParsedGame, username: string, url?: string) {
  element('#app').innerHTML = layout()
  const { headers, plies } = game
  setPlayers(headers)
  element('#date').textContent =
    headers.Date && !headers.Date.includes('?') ? headers.Date.replaceAll('.', ' / ') : 'Undated'
  const tc = headers.TimeControl?.match(/^(\d+)(?:\+(\d+))?$/)
  element('#time').textContent = tc
    ? Number(tc[1]) / 60 + ' min' + (tc[2] ? ' + ' + tc[2] + ' s' : '')
    : 'Untimed'
  if (url) {
    const link = element<HTMLAnchorElement>('#source')
    link.href = url
    link.hidden = false
  }
  const black = Boolean(username && username.toLowerCase() === headers.Black?.toLowerCase())
  const board = createBoard(element('#board'), black)
  const positions: Position[] = []
  const moves: ReviewedPly[] = []
  const list = moveList(plies, jump)
  const best = element<HTMLInputElement>('#best')
  const status = element('#status')
  const progress = element<HTMLProgressElement>('progress')
  progress.max = plies.length + 1
  progress.value = 0
  status.textContent = 'Starting Stockfish…'
  let index = 0
  const ai = connectExplanations(() => moves[index - 1])
  function chart() {
    drawGraph(positions, moves, index, plies.length, jump)
  }
  function jump(n: number) {
    index = Math.max(0, Math.min(plies.length, n))
    const ply = plies[index - 1],
      move = moves[index - 1],
      pos = positions[index]
    board.show(
      ply?.fenAfter ?? game.initialFen,
      ply?.uci,
      best.checked ? positions[Math.max(0, index - 1)]?.bestMoveUci : undefined,
    )
    evalBar(pos)
    chart()
    list.select(index)
    element('#counter').textContent = index + ' / ' + plies.length
    renderDetail(move, pos, index, game, best.checked)
    ai.update()
    for (const action of ['first', 'previous', 'next', 'last'])
      element<HTMLButtonElement>('#' + action).disabled =
        index === (['first', 'previous'].includes(action) ? 0 : plies.length)
  }
  const keys: Record<string, () => void> = {
    Home: () => jump(0),
    End: () => jump(plies.length),
    ArrowLeft: () => jump(index - 1),
    ArrowRight: () => jump(index + 1),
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
  element('#flip').onclick = () => board.flip()
  best.onchange = () => jump(index)
  jump(0)
  return {
    moves,
    positions,
    jump,
    accept(position: Position, i: number) {
      positions.push(position)
      if (i) {
        const move = annotate(plies[i - 1]!, positions[i - 1]!, position)
        list.annotate(move)
        moves.push(move)
        renderSummary(moves)
      }
      progress.value = i + 1
      status.textContent = 'Analyzing move ' + i + ' / ' + plies.length
      if (index === i || i === index - 1) jump(index)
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
      jump(index)
    },
    destroy() {
      board.destroy()
      ai.destroy()
      window.removeEventListener('resize', chart)
      document.removeEventListener('keydown', keyboard)
    },
  }
}
