// Drill (plan 2.4): the trainer plays the opponent's replies, weighted by how often club
// players choose them, due positions first; the owner finds his repertoire moves.
import { loadHistory, pickDue, pickLine, record } from '../lib'
import { playMoveSound, playSound } from '../../ui/sound'
import { icon } from '../../ui/icons'
import type { History, Line, Pack } from '../types'
import { fenAfter, keyAfter, linesThrough, walk, type Mode, type Step } from './data'
import { mountSession, renderTree, replyDelay, shortcuts } from './session'
import { numberOf } from './notation'
import type { Settings } from './settings'

export interface DrillContext {
  packs: Pack[]
  /** Restrict to one pack (deep link or a pack card). */
  pack?: Pack
  /** Start the first line through this path (deep link). */
  path: string[]
  /** Drill everything due: stop when nothing is due. */
  due: boolean
  settings: Settings
  saveSettings(settings: Settings): void
  home(): void
  open(mode: Mode, pack: Pack, path: string[]): void
}

const actions = `
  <button type="button" id="hint" title="Hint (H). Counts as a miss." aria-keyshortcuts="H">${icon('bulb', 17)}Hint</button>
  <button type="button" id="skip" title="Play the repertoire move for me (S). Counts as a miss." aria-keyshortcuts="S">${icon('next', 17)}Skip</button>
  <button type="button" id="next-line" title="Next line (Space at the end of a line). Before the end it leaves this line without scoring the rest." aria-keyshortcuts="Space">${icon('right', 17)}Next line</button>
  <button type="button" id="play-out" hidden title="Keep playing this position against Stockfish">${icon('play', 16)}Play it out</button>`

function drawer(packs: Pack[], s: Settings) {
  const options = packs.map((p) => `<option value="${escape(p.id)}">${p.color === 'w' ? 'White' : 'Black'} · ${escape(p.name)}</option>`).join('')
  return `<form id="options" class="options">
    <label><input type="checkbox" id="opt-due" ${s.dueFirst ? 'checked' : ''}> Due first</label>
    <label><input type="checkbox" id="opt-main" ${s.mainOnly ? 'checked' : ''}> Main lines only</label>
    <label><input type="checkbox" id="opt-rare" ${s.includeRare ? 'checked' : ''}> Include rare sidelines</label>
    <label class="pick">Repertoire <select id="opt-pack"><option value="">All repertoires</option>${options}</select></label>
  </form>`
}

export function escape(text: string) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

export function mountDrill(view: HTMLElement, ctx: DrillContext) {
  const black = (ctx.pack ?? ctx.packs[0])!.color === 'b'
  const ui = mountSession(view, 'drill', actions, drawer(ctx.packs, ctx.settings), black, (uci) => onMove(uci))
  const { $, board } = ui
  const select = $<HTMLSelectElement>('#opt-pack')
  select.value = ctx.pack?.id ?? ctx.settings.pack
  if (select.value !== (ctx.pack?.id ?? ctx.settings.pack)) select.value = ''
  if (ctx.pack) select.disabled = true
  // The global due count includes every active line. Do not let a saved filter
  // turn this session into an endless sequence of unrelated new positions.
  if (ctx.due) {
    select.value = ''
    $('#options').style.display = 'none'
  }

  let history: History = { cards: {}, attempts: [], seen: [] }
  let saving: Promise<unknown> = Promise.resolve()
  let line: Line | undefined
  let steps: Step[] = []
  let at = 0
  let marks: Record<number, 'ok' | 'miss'> = {}
  let card = { recorded: false, hints: 0, missed: false }
  let timer: ReturnType<typeof setTimeout> | undefined
  let destroyed = false
  let prefix = ctx.path
  let prefixPack = ctx.pack
  let orientation = black

  const scope = () => {
    if (ctx.pack) return [ctx.pack]
    const id = select.value
    return id ? ctx.packs.filter((p) => p.id === id) : ctx.packs
  }
  const settings = (): Settings => ({
    dueFirst: $<HTMLInputElement>('#opt-due').checked,
    mainOnly: $<HTMLInputElement>('#opt-main').checked,
    includeRare: $<HTMLInputElement>('#opt-rare').checked,
    pack: ctx.pack ? ctx.settings.pack : select.value,
    level: ctx.settings.level,
  })
  $('#options').onchange = () => {
    const s = settings()
    // Main lines only and rare sidelines exclude each other.
    if (s.mainOnly && s.includeRare) {
      const changed = document.activeElement?.id
      if (changed === 'opt-main') $<HTMLInputElement>('#opt-rare').checked = false
      else $<HTMLInputElement>('#opt-main').checked = false
    }
    ctx.saveSettings(settings())
  }
  $('#options').onsubmit = (e) => e.preventDefault()

  function save(key: string, uci: string, correct: boolean) {
    card.recorded = true
    saving = saving
      .then(() => record(key, uci, correct))
      .then((h) => {
        history = h
      })
      .catch(() => ui.prompt('Could not save this answer.'))
  }

  const played = () => steps.slice(0, at).map((s) => s.ply)
  function render() {
    ui.moves(played(), marks)
    if (line) ui.heading(line.pack, played())
  }

  function orient(pack: Pack) {
    const wantBlack = pack.color === 'b'
    if (wantBlack !== orientation) {
      board.flip()
      orientation = wantBlack
    }
  }

  async function nextLine() {
    clearTimeout(timer)
    await saving
    if (destroyed) return
    const packs = scope()
    let next: Line | undefined
    if (prefix.length && prefixPack) {
      const options = linesThrough(prefixPack, prefix)
      const path = options[Math.floor(Math.random() * options.length)]
      if (path) next = { pack: prefixPack, path }
    } else if (ctx.due) {
      next = pickDue(ctx.packs, history)
      if (!next) return caughtUp()
    } else {
      const s = settings()
      const options = { dueFirst: s.dueFirst, mainOnly: s.mainOnly, includeRare: s.includeRare }
      for (let tries = 0; tries < 4; tries++) {
        next = pickLine(packs, history, options)
        if (!next || !line || next.path.join() !== line.path.join() || next.pack !== line.pack) break
      }
    }
    if (!next) return empty()
    start(next, prefix.length)
    prefix = []
  }

  function start(next: Line, skip: number) {
    line = next
    steps = walk(next.pack, next.path) ?? []
    at = Math.min(skip, steps.length)
    marks = {}
    orient(next.pack)
    $('#play-out').hidden = true
    $('#next-line').classList.remove('primary')
    $<HTMLButtonElement>('#hint').disabled = true
    $<HTMLButtonElement>('#skip').disabled = true
    renderTree($('.tree'), next.pack, next.path, (path) => {
      prefix = path
      prefixPack = next.pack
      void nextLine()
    })
    ui.coach('New line', skip ? 'Starting from the position in your link.' : 'Find your repertoire moves.', 'info')
    ui.prompt('')
    render()
    advance()
  }

  function last() {
    return steps[at - 1]?.edge.uci
  }

  function advance() {
    if (destroyed || !line) return
    const fen = fenAfter(steps.slice(0, at))
    if (at >= steps.length) return finish(fen)
    const step = steps[at]!
    if (!step.owner) {
      ui.setState('opponent', fen)
      board.show(fen, last(), true)
      timer = setTimeout(() => {
        playMoveSound(step.fen, step.edge.uci)
        at++
        render()
        ui.prompt(`${line!.pack.color === 'w' ? 'Black' : 'White'} played ${numberOf(step.ply)} ${step.ply.san}. Your move.`)
        advance()
      }, replyDelay())
      return
    }
    card = { recorded: false, hints: 0, missed: false }
    ui.setState('owner', fen)
    board.show(fen, last())
    $<HTMLButtonElement>('#hint').disabled = false
    $<HTMLButtonElement>('#skip').disabled = false
    if (at === 0) ui.prompt('Your move. Play the first move of your repertoire.')
  }

  function solved(step: Step, how: 'ok' | 'skip') {
    playMoveSound(step.fen, step.edge.uci)
    const clean = how === 'ok' && !card.missed && !card.hints
    if (!card.recorded) save(step.key, step.edge.uci, clean)
    marks[at] = clean ? 'ok' : 'miss'
    const label = `${numberOf(step.ply)} ${step.ply.san}`
    ui.coach(how === 'skip' ? 'Shown: ' + label : label, step.edge.idea ?? '', clean ? 'ok' : 'info')
    $<HTMLButtonElement>('#hint').disabled = true
    $<HTMLButtonElement>('#skip').disabled = true
    at++
    ui.prompt('')
    render()
    board.show(step.ply.fenAfter, step.edge.uci, true)
    ui.setState('busy', step.ply.fenAfter)
    advance()
  }

  function onMove(uci: string) {
    const step = steps[at]
    if (ui.root.dataset.state !== 'owner' || !step?.owner) return
    if (uci === step.edge.uci) return solved(step, 'ok')
    // Wrong move: the piece goes back, the right move is shown with its idea.
    ui.setState('busy')
    playSound('illegal')
    card.missed = true
    if (!card.recorded) save(step.key, step.edge.uci, false)
    ui.coach('Not your repertoire move', `Your move here is ${numberOf(step.ply)} ${step.ply.san}. ${step.edge.idea ?? ''}`.trim(), 'miss')
    ui.prompt('Play it on the board to continue.')
    timer = setTimeout(() => {
      if (destroyed) return
      board.show(step.fen, last())
      board.hint(step.edge.uci.slice(0, 2))
      ui.setState('owner', step.fen)
    }, 300)
  }

  function hint() {
    const step = steps[at]
    if (ui.root.dataset.state !== 'owner' || !step?.owner) return
    card.hints++
    if (!card.recorded) save(step.key, step.edge.uci, false)
    board.hint(step.edge.uci.slice(0, 2))
    if (card.hints === 1) {
      ui.coach('Hint', 'Move the highlighted piece.', 'info')
    } else {
      ui.coach(`Play ${numberOf(step.ply)} ${step.ply.san}`, step.edge.idea ?? '', 'info')
      $<HTMLButtonElement>('#hint').disabled = true
    }
  }

  function skip() {
    const step = steps[at]
    if (ui.root.dataset.state !== 'owner' || !step?.owner) return
    card.missed = true
    solved(step, 'skip')
  }

  function finish(fen: string) {
    ui.setState('done', fen)
    board.show(fen, last(), true)
    const plan = line!.pack.nodes[keyAfter(steps)]?.plan
    ui.coach('Line complete', plan ?? 'This line ends here.', 'info')
    const owner = steps.filter((s) => s.owner).length
    const found = Object.values(marks).filter((m) => m === 'ok').length
    ui.prompt(owner ? `${found} of ${Object.keys(marks).length} moves found without help.` : '')
    $<HTMLButtonElement>('#hint').disabled = true
    $<HTMLButtonElement>('#skip').disabled = true
    $('#play-out').hidden = false
    const next = $<HTMLButtonElement>('#next-line')
    next.classList.add('primary')
    next.focus({ preventScroll: true })
  }

  function caughtUp() {
    line = undefined
    ui.setState('done')
    $('#play-out').hidden = true
    $('.tree').replaceChildren()
    ui.coach('All caught up', 'Nothing is due right now. Drill a repertoire to learn new positions.', 'ok')
    ui.prompt('')
    $<HTMLButtonElement>('#hint').disabled = true
    $<HTMLButtonElement>('#skip').disabled = true
    $<HTMLButtonElement>('#next-line').disabled = true
  }

  function empty() {
    line = undefined
    steps = []
    at = 0
    ui.setState('done')
    board.show(fenAfter([]))
    ui.moves([])
    $('.tree').replaceChildren()
    ui.coach(
      'No lines to drill',
      'Every line here is turned off, or the options in the drawer below leave no line with a move for you. Change the options, or turn lines back on with Edit repertoire.',
      'info',
    )
    ui.prompt('')
    $<HTMLButtonElement>('#hint').disabled = true
    $<HTMLButtonElement>('#skip').disabled = true
  }

  $('#back').onclick = () => ctx.home()
  $('#hint').onclick = hint
  $('#skip').onclick = skip
  $('#next-line').onclick = () => void nextLine()
  $('#play-out').onclick = () => line && ctx.open('play', line.pack, line.path)

  const removeKeys = shortcuts((e, control) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      ctx.home()
    } else if (e.key === ' ' && !control) {
      e.preventDefault()
      // Space only moves on once the line is over, so a stray key never drops a line mid-way.
      if (ui.root.dataset.state === 'done' && !$<HTMLButtonElement>('#next-line').disabled) void nextLine()
    } else if (e.key === 'h' || e.key === 'H') {
      hint()
    } else if (e.key === 's' || e.key === 'S') {
      skip()
    }
  })

  void loadHistory()
    .then((h) => {
      history = h
    })
    .catch(() => {})
    .then(() => nextLine())

  return () => {
    destroyed = true
    clearTimeout(timer)
    removeKeys()
    ui.destroy()
  }
}
