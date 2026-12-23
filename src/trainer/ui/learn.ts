// Learn (plan 2.4): walk a line one move at a time from the owner's side, with the idea of
// each owner move and a green arrow for the move to play (Learn only). Then the owner plays
// the line back from memory; those answers go into the schedule.
import { loadHistory, record } from '../lib'
import { playMoveSound, playSound } from '../../ui/sound'
import { icon } from '../../ui/icons'
import type { History, Pack } from '../types'
import { fenAfter, keyAfter, linesThrough, walk, type Mode, type Step } from './data'
import { numberOf } from './notation'
import { mountSession, renderTree, replyDelay, shortcuts } from './session'

export interface LearnContext {
  pack: Pack
  path: string[]
  home(): void
  open(mode: Mode, pack: Pack, path: string[]): void
}

const actions = `
  <button type="button" id="prev" title="Previous move (←)" aria-label="Previous move" aria-keyshortcuts="ArrowLeft">${icon('previous', 18)}</button>
  <button type="button" id="step" title="Next move (→)" aria-label="Next move" aria-keyshortcuts="ArrowRight">${icon('next', 18)}</button>
  <button type="button" id="hint" hidden title="Hint (H)" aria-keyshortcuts="H">${icon('bulb', 17)}Hint</button>
  <button type="button" id="recall" title="Play this line back from memory">${icon('undo', 17)}Play it back</button>
  <button type="button" id="next-line" title="Next line (Space)" aria-keyshortcuts="Space">${icon('right', 17)}Next line</button>`

/** The share of an opponent reply among the active replies at its position. */
function share(pack: Pack, step: Step) {
  const moves = pack.nodes[step.key]?.moves.filter((e) => !e.inactive && !e.disabled) ?? []
  const total = moves.reduce((n, e) => n + e.weight, 0)
  return total ? Math.round((100 * step.edge.weight) / total) : undefined
}

export function mountLearn(view: HTMLElement, ctx: LearnContext) {
  const { pack } = ctx
  const opponent = pack.color === 'w' ? 'Black' : 'White'
  const ui = mountSession(view, 'learn', actions, '', pack.color === 'b', (uci) => onMove(uci))
  const { $, board } = ui
  const prev = $<HTMLButtonElement>('#prev')
  const step = $<HTMLButtonElement>('#step')
  const hint = $<HTMLButtonElement>('#hint')
  const recallButton = $<HTMLButtonElement>('#recall')
  let history: History = { cards: {}, attempts: [], seen: [] }
  let path: string[] = []
  let steps: Step[] = []
  let at = 0
  let phase: 'watch' | 'recall' = 'watch'
  let marks: Record<number, 'ok' | 'miss'> = {}
  let missed = false
  let hints = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let destroyed = false
  let saving: Promise<unknown> = Promise.resolve()
  let previous: string | undefined

  const last = () => steps[at - 1]?.edge.uci
  const played = () => steps.slice(0, at).map((s) => s.ply)

  function choose(prefix: string[]) {
    const options = linesThrough(pack, prefix)
    const fresh = options.find((p) => p.join() !== previous && walk(pack, p)?.some((s) => s.owner && history.cards[s.key]?.uci !== s.edge.uci))
    return fresh ?? options.find((p) => p.join() !== previous) ?? options[0]
  }

  function load(line: string[] | undefined, start = 0) {
    clearTimeout(timer)
    if (!line) {
      phase = 'watch'
      path = []
      steps = []
      at = 0
      ui.setState('done')
      board.show(fenAfter([]))
      board.annotate(undefined, [])
      ui.moves([])
      $('.tree').replaceChildren()
      prev.disabled = step.disabled = recallButton.disabled = true
      hint.hidden = true
      ui.coach('Nothing to learn here', 'Every line of this repertoire is turned off. Turn lines back on with Edit repertoire.', 'info')
      ui.prompt('')
      return
    }
    recallButton.disabled = false
    path = line
    previous = line.join()
    steps = walk(pack, line) ?? []
    renderTree($('.tree'), pack, line, (p) => load(choose(p)))
    watch(start)
  }

  // Watching: step through with the arrows; the owner may also play the arrowed move.
  function lockEntry(locked: boolean) {
    $<HTMLInputElement>('#move-input').disabled = locked
    $<HTMLButtonElement>('#move-form button').disabled = locked
  }

  function watch(index: number) {
    if (!steps.length) return
    clearTimeout(timer)
    phase = 'watch'
    at = Math.max(0, Math.min(index, steps.length))
    hint.hidden = true
    prev.hidden = step.hidden = false
    prev.disabled = at === 0
    step.disabled = at >= steps.length
    recallButton.classList.toggle('primary', at >= steps.length)
    const fen = fenAfter(steps.slice(0, at))
    ui.setState('watch', fen)
    const next = steps[at]
    board.show(fen, last(), !next)
    lockEntry(!next)
    ui.moves(played(), {}, (i) => watch(i))
    ui.heading(pack, played())
    if (!next) {
      board.annotate(undefined, [])
      ui.coach('Line complete', pack.nodes[keyAfter(steps)]?.plan ?? 'This line ends here.', 'info')
      ui.prompt('Now play it back from memory.')
      return
    }
    if (next.owner) {
      board.annotate(undefined, [next.edge.uci])
      ui.coach(`Play ${numberOf(next.ply)} ${next.ply.san}`, next.edge.idea ?? '', 'info')
      ui.prompt('Play the arrow move, or press → to step.')
    } else {
      board.annotate(undefined, [])
      const pct = share(pack, next)
      const done = at ? '' : 'The line starts with your opponent’s move. '
      ui.coach(`${opponent} plays ${numberOf(next.ply)} ${next.ply.san}`, done + (pct !== undefined ? `Club players chose this in ${pct}% of games here.` : 'A reply you should be ready for.'), 'info')
      ui.prompt('Press → to see it.')
    }
  }

  function forward() {
    if (phase !== 'watch' || at >= steps.length) return
    const s = steps[at]!
    playMoveSound(s.fen, s.edge.uci)
    watch(at + 1)
  }

  // Recall: the trainer plays the replies, the owner plays his moves without arrows.
  function recall() {
    clearTimeout(timer)
    phase = 'recall'
    lockEntry(false)
    at = 0
    marks = {}
    board.annotate(undefined, [])
    prev.hidden = step.hidden = true
    hint.hidden = false
    recallButton.classList.remove('primary')
    ui.coach('From memory', 'Play your moves. The trainer answers for your opponent.', 'info')
    ui.prompt('')
    advance()
  }

  function advance() {
    if (destroyed || phase !== 'recall') return
    ui.moves(played(), marks)
    ui.heading(pack, played())
    const fen = fenAfter(steps.slice(0, at))
    const s = steps[at]
    if (!s) {
      ui.setState('done', fen)
      lockEntry(true)
      board.show(fen, last(), true)
      hint.disabled = true
      const clean = Object.values(marks).every((m) => m === 'ok')
      ui.coach(clean ? 'Line learned' : 'Line played back', pack.nodes[keyAfter(steps)]?.plan ?? 'This line ends here.', clean ? 'ok' : 'info')
      ui.prompt(clean ? 'Every move from memory. It will come back in Drill.' : 'The marked moves come back soon in Drill.')
      const next = $<HTMLButtonElement>('#next-line')
      next.classList.add('primary')
      next.focus({ preventScroll: true })
      return
    }
    if (!s.owner) {
      ui.setState('opponent', fen)
      board.show(fen, last(), true)
      hint.disabled = true
      timer = setTimeout(() => {
        playMoveSound(s.fen, s.edge.uci)
        at++
        ui.prompt(`${opponent} played ${numberOf(s.ply)} ${s.ply.san}. Your move.`)
        advance()
      }, replyDelay())
      return
    }
    missed = false
    hints = 0
    hint.disabled = false
    ui.setState('owner', fen)
    board.show(fen, last())
  }

  function save(s: Step, correct: boolean) {
    saving = saving.then(() => record(s.key, s.edge.uci, correct)).then((h) => (history = h)).catch(() => ui.saveError())
  }

  function onMove(uci: string) {
    const s = steps[at]
    if (!s) return
    if (phase === 'watch') {
      if (s.owner && uci === s.edge.uci) return forward()
      board.show(s.fen, last())
      board.annotate(undefined, s.owner ? [s.edge.uci] : [])
      return
    }
    if (ui.root.dataset.state !== 'owner' || !s.owner) return
    if (uci === s.edge.uci) {
      playMoveSound(s.fen, uci)
      const clean = !missed && !hints
      if (clean) save(s, true)
      marks[at] = clean ? 'ok' : 'miss'
      ui.coach(`${numberOf(s.ply)} ${s.ply.san}`, s.edge.idea ?? '', clean ? 'ok' : 'info')
      at++
      return advance()
    }
    playSound('illegal')
    if (!missed && !hints) save(s, false)
    missed = true
    ui.setState('busy')
    ui.coach('Not this one', `Your line plays ${numberOf(s.ply)} ${s.ply.san}. ${s.edge.idea ?? ''}`.trim(), 'miss')
    timer = setTimeout(() => {
      board.show(s.fen, last())
      board.hint(s.edge.uci.slice(0, 2))
      ui.setState('owner', s.fen)
    }, 300)
  }

  function showHint() {
    const s = steps[at]
    if (phase !== 'recall' || !s?.owner || ui.root.dataset.state !== 'owner') return
    if (!missed && !hints) save(s, false)
    hints++
    board.hint(s.edge.uci.slice(0, 2))
    if (hints === 1) ui.coach('Hint', `Move the piece on ${s.edge.uci.slice(0, 2)}.`, 'info')
    else {
      ui.coach(`Play ${numberOf(s.ply)} ${s.ply.san}`, s.edge.idea ?? '', 'info')
      hint.disabled = true
    }
  }

  async function nextLine() {
    await saving
    if (destroyed) return
    load(choose([]))
  }

  $('#back').onclick = () => ctx.home()
  prev.onclick = () => phase === 'watch' && watch(at - 1)
  step.onclick = forward
  hint.onclick = showHint
  recallButton.onclick = recall
  $('#next-line').onclick = () => void nextLine()

  const removeKeys = shortcuts((e, control) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      ctx.home()
    } else if (e.key === 'ArrowRight' && phase === 'watch') {
      e.preventDefault()
      forward()
    } else if (e.key === 'ArrowLeft' && phase === 'watch') {
      e.preventDefault()
      watch(at - 1)
    } else if (e.key === 'Home' && phase === 'watch') {
      e.preventDefault()
      watch(0)
    } else if (e.key === 'End' && phase === 'watch') {
      e.preventDefault()
      watch(steps.length)
    } else if (e.key === ' ' && !control) {
      e.preventDefault()
      void nextLine()
    } else if (e.key === 'h' || e.key === 'H') {
      showHint()
    }
  })

  void loadHistory()
    .then((h) => (history = h))
    .catch(() => {})
    .then(() => !destroyed && load(choose(ctx.path), ctx.path.length))

  return () => {
    destroyed = true
    clearTimeout(timer)
    removeKeys()
    ui.destroy()
  }
}
