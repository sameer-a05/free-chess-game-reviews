// Play it out (plan 2.4): from a line end or any tree position, keep playing against local
// Stockfish at a limited strength. The owner stops whenever he wants and gets a short graded
// review of his own moves.
import { Chess } from 'chess.js'
import type { Ply } from '../../lib/pgn'
import { icon } from '../../ui/icons'
import { playMoveSound } from '../../ui/sound'
import { emptyHistory, pickLine } from '../lib'
import { gradePlay, LEVELS, playReply } from '../play'
import type { Pack } from '../types'
import { walk, type Mode } from './data'
import { numberOf } from './notation'
import { mountSession, renderTree } from './session'
import type { Settings } from './settings'

export interface PlayContext {
  pack: Pack
  path: string[]
  settings: Settings
  saveSettings(settings: Settings): void
  home(): void
  open(mode: Mode, pack: Pack, path: string[]): void
}

const actions = `
  <label class="level">Strength <select id="level">${LEVELS.map((l, i) => `<option value="${i}">${l.label}</option>`).join('')}</select></label>
  <button type="button" id="stop" title="Stop and review your moves">${icon('stats', 17)}Stop and review</button>
  <button type="button" id="restart" title="Start again from the same position">${icon('undo', 17)}Restart</button>`

const drawer = `<ol id="graded" class="graded" aria-label="Your moves, graded" hidden></ol>`

export function mountPlayout(view: HTMLElement, ctx: PlayContext) {
  const { pack } = ctx
  let path = ctx.path
  if (!path.length) {
    // From the Home card: the end of a main line, chosen like a drill would.
    path = pickLine([pack], emptyHistory(), { dueFirst: false, mainOnly: true, includeRare: false })?.path ?? []
  }
  const ui = mountSession(view, 'play', actions, '', pack.color === 'b', (uci) => onMove(uci))
  const { $, board } = ui
  $('.actions').insertAdjacentHTML('afterend', drawer)
  const level = $<HTMLSelectElement>('#level')
  level.value = String(ctx.settings.level)
  level.onchange = () => ctx.saveSettings({ ...ctx.settings, level: Number(level.value) })
  const graded = $<HTMLOListElement>('#graded')
  const stop = $<HTMLButtonElement>('#stop')

  let game = new Chess()
  let base: Ply[] = []
  let plies: Ply[] = []
  let moves: string[] = []
  let controller = new AbortController()
  let over = false
  let destroyed = false

  function setup() {
    controller.abort()
    controller = new AbortController()
    game = new Chess()
    base = (walk(pack, path) ?? []).map((s) => s.ply)
    for (const ply of base) game.move(ply.uci)
    plies = [...base]
    moves = []
    over = false
    graded.hidden = true
    graded.replaceChildren()
    stop.disabled = false
    level.disabled = false
    renderTree($('.tree'), pack, path, (p) => {
      path = p
      setup()
    })
    ui.coach(
      'Play it out',
      path.length || ctx.path.length
        ? 'Play on from here against Stockfish. Stop whenever you like to see how your moves held up.'
        : 'No active line in this repertoire, so the game starts from the opening position. Stop whenever you like to see how your moves held up.',
      'info',
    )
    refresh()
    turn()
  }

  function refresh() {
    ui.moves(plies)
    ui.heading(pack, plies)
  }

  function apply(uci: string) {
    const fenBefore = game.fen()
    const color = game.turn()
    const legalMoveCount = game.moves().length
    const move = game.move(uci)
    playMoveSound(fenBefore, move.lan)
    const terminal = game.isCheckmate() ? 'checkmate' : game.isStalemate() ? 'stalemate' : game.isDraw() ? 'draw' : undefined
    plies.push({ ply: plies.length + 1, fenBefore, fenAfter: game.fen(), san: move.san, uci: move.lan, color, legalMoveCount, terminal })
    moves.push(move.lan)
    refresh()
    return move
  }

  function turn() {
    if (destroyed || over) return
    const fen = game.fen()
    if (game.isGameOver()) {
      board.show(fen, plies.at(-1)?.uci, true)
      ui.prompt(game.isCheckmate() ? 'Checkmate.' : 'The game is drawn.')
      return void review()
    }
    if (game.turn() === pack.color) {
      ui.setState('owner', fen)
      board.show(fen, plies.at(-1)?.uci)
      ui.prompt('Your move.')
      return
    }
    ui.setState('thinking', fen)
    board.show(fen, plies.at(-1)?.uci, true)
    ui.prompt('Stockfish is thinking…')
    const signal = controller.signal
    playReply(fen, Number(level.value), signal)
      .then((uci) => {
        if (signal.aborted || destroyed || over) return
        apply(uci)
        turn()
      })
      .catch(() => {
        if (signal.aborted || destroyed || over) return
        ui.prompt('Stockfish could not answer. Stop to review, or restart.')
      })
  }

  function onMove(uci: string) {
    if (over || ui.root.dataset.state !== 'owner' || game.turn() !== pack.color) return
    apply(uci)
    turn()
  }

  async function review() {
    over = true
    controller.abort()
    controller = new AbortController()
    const signal = controller.signal
    stop.disabled = true
    level.disabled = true
    board.show(game.fen(), plies.at(-1)?.uci, true)
    const own = plies.slice(base.length).filter((p) => p.color === pack.color)
    if (!own.length) {
      ui.setState('done', game.fen())
      ui.coach('Stopped', 'You stopped before playing a move. Restart to try again.', 'info')
      ui.prompt('')
      return
    }
    ui.setState('busy', game.fen())
    ui.coach('Reviewing your moves', `Checking ${own.length} move${own.length === 1 ? '' : 's'} with Stockfish.`, 'info')
    ui.prompt('')
    try {
      const results = await gradePlay(path, moves, pack.color, signal)
      if (signal.aborted || destroyed) return
      graded.replaceChildren()
      results.forEach((r, i) => {
        const item = document.createElement('li')
        item.dataset.grade = r.grade
        const ply = own[i]
        const move = document.createElement('strong')
        move.textContent = (ply ? numberOf(ply) + ' ' : '') + r.san
        const grade = document.createElement('span')
        grade.className = 'grade'
        grade.textContent = r.grade
        item.append(move, grade)
        if (r.best && r.best !== r.san) {
          const best = document.createElement('small')
          best.textContent = 'Best was ' + r.best
          item.append(best)
        }
        graded.append(item)
      })
      graded.hidden = false
      const weak = results.filter((r) => ['Inaccuracy', 'Mistake', 'Blunder', 'Miss'].includes(r.grade)).length
      ui.coach(
        'Your moves',
        weak ? `${weak} of ${results.length} moves gave something away. Compare them with the best move below.` : `All ${results.length} moves held up. The plan worked.`,
        weak ? 'info' : 'ok',
      )
      ui.setState('done', game.fen())
    } catch {
      if (signal.aborted || destroyed) return
      ui.setState('done', game.fen())
      ui.coach('Review failed', 'Stockfish could not grade these moves. Try again with Restart.', 'miss')
    }
  }

  $('#back').onclick = () => ctx.home()
  stop.onclick = () => void review()
  $('#restart').onclick = setup

  const keys = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
    e.preventDefault()
    ctx.home()
  }
  document.addEventListener('keydown', keys)
  setup()

  return () => {
    destroyed = true
    controller.abort()
    document.removeEventListener('keydown', keys)
    ui.destroy()
  }
}
