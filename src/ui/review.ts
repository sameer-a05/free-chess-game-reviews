import { connectExplanations } from './explain'
import { practice } from './practice'
import { targets } from '../lib/practice'
import type { ParsedGame, Ply } from '../lib/pgn'
import { terminalScore, type Position } from '../lib/analysis'
import { type ReviewedPly, annotate } from '../lib/types'
import { DEPTH_DEEP, LINE_LENGTH } from '../lib/config'
import { Variation, sanLine } from '../lib/variation'
import { Explorer } from '../lib/explore'
import { element, message } from './shared'
import { drawGraph } from './eval-graph'
import { evalBar } from './eval-bar'
import { setPlayers, setMaterial, renderSummary } from './summary'
import { moveList } from './move-list'
import { createBoard } from './board'
import { icon } from './icons'
import { renderAdvice, renderCoach, renderTopChoices, legal, type OverlayIntent } from './coach'
import { connectCoachPicker } from './coach-picker'
import { layout } from './review-layout'

/** Start Review becomes available once this many half-moves have final grades. */
export const START_READY_PLIES = 10
const PLAYBACK_MS = 1100

export type ReviewCursor = {
  index: number
  variation?: Variation
  black: boolean
  guided?: boolean
}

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

  // ActivePosition: one main-line cursor, an optional private trial branch and
  // an orientation. OverlayIntent: exactly one of none, explain, best or reply,
  // cleared on every navigation.
  let black =
    resume?.black ?? Boolean(username && username.toLowerCase() === headers.Black?.toLowerCase())
  let index = resume?.index ?? 0
  let variation = resume?.variation
  let guided = resume?.guided ?? Boolean(resume && (resume.index || resume.variation))
  let intent: OverlayIntent = 'none'
  let position: Position | undefined, current: ReviewedPly | undefined
  let targetDepth = depth
  let fen = game.initialFen
  let ply: Ply | undefined
  let finished = false
  let shown = ''
  let playback: ReturnType<typeof setInterval> | undefined
  const positions: Position[] = []
  const moves: ReviewedPly[] = []
  // Results for a requested move can arrive before its neighbors finish.
  // Keep them out of the graph and totals until the contiguous prefix catches up.
  const ready = new Map<number, Position>()
  let prioritize: ((i: number) => void) | undefined
  // CPU sharing (V14_CONTRACTS §1): hold back a pool lane while the interactive lane searches.
  let reserve: (lanes: number) => void = () => {}
  // Trial grades live only here, keyed by the trial's own plies. They never reach
  // `moves`, the counts, accuracy, graph, practice, trends or the cache.
  const trialGrades = new WeakMap<Ply, ReviewedPly>()
  let lineOpen = false
  let searchError: string | undefined
  const panel = element('.insights')
  const board = createBoard(element('#board'), black, play)
  const list = moveList(plies, (n) => {
    stopPlayback()
    jump(n)
  })
  const status = element('#status')
  const progress = element<HTMLProgressElement>('progress')
  const startButton = element<HTMLButtonElement>('#start-review')
  const advance = element<HTMLButtonElement>('#review-advance')
  const explainButton = element<HTMLButtonElement>('#local-explain')
  const bestButton = element<HTMLButtonElement>('#best')
  const tryBest = element<HTMLButtonElement>('#try-best')
  const explorer = new Explorer({
    known: (f) => original(f),
    onBusy: (busy) => reserve(busy ? 1 : 0),
    // TODO(lead): flavor: the main review's engine flavor once analysis options carry it.
  })
  const drawer = element<HTMLDetailsElement>('#analysis')
  const playBest = element<HTMLButtonElement>('#play-best')
  const ai = connectExplanations(() => current)
  const reply = element<HTMLButtonElement>('#play-reply')
  const requestReply = element<HTMLButtonElement>('#request-reply')
  const deeper = element<HTMLButtonElement>('#deeper')
  const at = () => variation?.cursor ?? index
  const total = () => variation?.plies.length ?? plies.length
  const readyCount = () => Math.min(plies.length, START_READY_PLIES)
  progress.max = plies.length + 1
  progress.value = 0
  status.textContent = 'Starting Stockfish…'
  element('.play').classList.toggle('flipped', black)

  function canStart() {
    return finished || moves.length >= readyCount()
  }
  function updateStart() {
    const enabled = canStart()
    if (enabled && startButton.disabled) performance.mark('review:start-enabled')
    startButton.disabled = !enabled
    startButton.textContent = enabled ? 'Start Review' : 'Preparing review…'
  }
  function enterGuided() {
    if (guided) return
    guided = true
    panel.classList.remove('overview')
  }
  function showSummary() {
    stopPlayback()
    // Back leaves any trial line, exactly like Resume.
    if (variation) restoreTrialView()
    variation = undefined
    guided = false
    panel.classList.add('overview')
    navigate(false)
    if (!startButton.disabled) startButton.focus({ preventScroll: true })
  }

  function chart() {
    drawGraph(positions, moves, variation?.base ?? index, plies.length, jump, {
      pos: position,
      overview: !guided,
    })
    element('.graph h2').innerHTML = icon('graph', 15) + (variation ? 'Game graph' : 'Evaluation')
  }

  // The original index stays put while the variation has its own local cursor.
  function jump(n: number) {
    variation = undefined
    index = Math.max(0, Math.min(plies.length, n))
    enterGuided()
    navigate()
  }
  function seek(n: number) {
    if (!variation) return jump(n)
    variation.seek(n)
    navigate()
  }
  function play(uci: string) {
    stopPlayback()
    // The summary board is view-only (see refresh); ignore a stray callback.
    if (!guided) return
    // While previewing the better move the board shows the earlier position.
    if (intent === 'best') return retry(uci)
    if (!variation) {
      saveTrialView()
      variation = new Variation(game, index)
    }
    variation.play(uci)
    navigate()
  }
  function retry(uci?: string) {
    if (variation) variation.seek(variation.cursor - 1)
    else {
      saveTrialView()
      variation = new Variation(game, Math.max(0, index - 1))
    }
    if (uci) variation.play(uci)
    enterGuided()
    navigate()
  }
  // Resume returns to the exact orientation and move-list scroll position.
  let trialView: { black: boolean; scroll: number } | undefined
  function saveTrialView() {
    trialView = { black, scroll: element('.moves').scrollTop }
    lineOpen = false
  }
  function restoreTrialView() {
    if (trialView && trialView.black !== black) flip()
  }
  function resumeGame() {
    if (!variation) return
    const view = trialView
    restoreTrialView()
    jump(index)
    if (view) element('.moves').scrollTop = view.scroll
    trialView = undefined
  }

  const original = (f: string) => {
    const i = f === game.initialFen ? 0 : plies.findIndex((p) => p.fenAfter === f) + 1
    const pos = i || f === game.initialFen ? (positions[i] ?? ready.get(i)) : undefined
    // A repetition draw belongs to a particular game history, not solely a FEN.
    return variation && pos?.depth === 0 ? undefined : pos
  }
  function openingAt(n: number) {
    for (let i = Math.min(n, moves.length); i > 0; i--) {
      const name = moves[i - 1]?.openingName
      if (name) return name
    }
  }
  function previousMove() {
    if (!variation) return plies[index - 2]?.uci
    return variation.cursor > 1
      ? variation.plies[variation.cursor - 2]!.uci
      : plies[variation.base - 1]?.uci
  }

  /** The optional Analysis drawer: depth, engine line, Go deeper and replies. */
  function suggest() {
    const values = position?.bestMoveUci ? sanLine(fen, position.pv.slice(0, LINE_LENGTH)) : []
    const color = fen.split(' ')[1] === 'w' ? 'White' : 'Black'
    element('#turn-label').textContent = ply?.terminal ? 'End of line' : color + ' to move'
    deeper.hidden =
      Boolean(ply?.terminal) || targetDepth >= DEPTH_DEEP || (position?.depth ?? 0) >= DEPTH_DEEP
    // In a trial line Best here, Play best and Best line live in the coach
    // bubble, and the drawer lists Top choices instead of repeating them.
    element('.continuation').hidden = Boolean(variation)
    element('#pv').textContent = values.join('   ')
    reply.removeAttribute('data-uci')
    reply.onclick = null
    reply.hidden = false
    reply.disabled = !values.length
    reply.textContent = ply?.terminal
      ? ply.terminal === 'checkmate'
        ? 'Checkmate'
        : 'Draw'
      : 'Finding a move…'
    requestReply.hidden = !values.length
    requestReply.textContent = 'Show ' + color + '’s best move'
    requestReply.setAttribute('aria-pressed', String(intent === 'reply'))
    if (values.length && position) {
      const uci = position.bestMoveUci
      reply.dataset.uci = uci
      reply.innerHTML = icon('play', 15) + 'Play ' + values[0]
      reply.title = 'Play Stockfish’s recommendation for ' + color
      reply.onclick = () => {
        intent = 'none'
        play(uci)
      }
    }
    const name = current?.openingName ?? openingAt(variation?.base ?? index)
    const opening = element('#opening')
    opening.hidden = !name
    opening.textContent = name ? 'Opening · ' + name : ''
  }

  /** Show only the actions that help with this move. */
  function actions() {
    const grade = current?.displayGrade ?? current?.label
    const differs = Boolean(current?.bestMoveUci && current.bestMoveUci !== current.uci)
    const inBook = grade === 'Book'
    explainButton.hidden =
      !ply || (inBook && !variation) || ply.terminal === 'draw' || ply.terminal === 'stalemate'
    explainButton.setAttribute('aria-pressed', String(intent === 'explain'))
    if (variation) {
      // Inside a trial line Best shows the best move for the side to move.
      // Play best in the coach bubble plays it, so there is no separate Play it.
      const canReply = Boolean(legal(fen, settled(fen)?.bestMoveUci) && !ply?.terminal)
      bestButton.hidden = !canReply
      bestButton.innerHTML = icon('star') + 'Best'
      bestButton.title = 'Show the best move for the side to move'
      bestButton.setAttribute('aria-pressed', String(intent === 'reply'))
      tryBest.hidden = true
      advance.innerHTML = icon('undo', 18) + 'Resume'
      advance.title = 'Return to the game (Escape)'
      advance.classList.add('resume')
    } else {
      bestButton.hidden = !differs || inBook || grade === 'Forced'
      bestButton.innerHTML = icon('star') + 'Best'
      bestButton.title = 'Show the better move from the position before'
      bestButton.setAttribute('aria-pressed', String(intent === 'best'))
      tryBest.hidden = intent !== 'best' || !differs
      tryBest.innerHTML = icon('play') + 'Try it'
      advance.classList.remove('resume')
      const end = index >= plies.length
      advance.innerHTML = end
        ? icon('stats', 18) + 'Summary'
        : icon('right', 20) + (index ? 'Next' : 'First move')
      advance.title = end ? 'Back to the game summary' : 'Next move (→)'
    }
    advance.classList.toggle('wide', explainButton.hidden && bestButton.hidden && tryBest.hidden)
    // Keep keyboard focus in the panel when the focused action disappears.
    const focused = document.activeElement
    if (focused instanceof HTMLElement && focused.closest('.coach-actions') && focused.hidden)
      advance.focus({ preventScroll: true })
  }

  /** A recorded move's grade, built only from the game analysis (never from
   * Explorer or Go deeper results) and only once the grade before it is final,
   * because Book and Miss depend on it. A grade on screen never changes. */
  function gameGrade(): ReviewedPly | undefined {
    if (!index) return
    if (moves[index - 1]) return moves[index - 1]
    const previous = moves[index - 2]
    if (index > 1 && !previous) return
    const before = positions[index - 1] ?? ready.get(index - 1)
    const after = ply?.terminal ? terminalScore(ply) : (positions[index] ?? ready.get(index))
    if (!ply || !before?.bestMoveUci || !after) return
    return annotate(ply, before, after, previous)
  }
  /**
   * The result a trial grade and "Best here" may use: the main analysis (which
   * grades the game itself, whatever depth it published) or a completed
   * interactive search at the selected depth or deeper. Never a quick preview.
   */
  function settled(f: string): Position | undefined {
    const main = original(f)
    const local = explorer.final(f)
    const own = local && local.depth >= depth ? local : undefined
    return main && (!own || main.depth >= own.depth) ? main : own
  }
  /** Grade every trial move whose two positions are settled, like a game move.
   * A trial grade is computed once and then kept, so it never changes on screen. */
  function gradeTrial() {
    if (!variation) return
    const line = variation.plies
    line.forEach((step, k) => {
      if (trialGrades.has(step)) return
      const before = settled(step.fenBefore)
      const after = step.terminal ? terminalScore(step) : settled(step.fenAfter)
      if (!before?.bestMoveUci || !after || !legal(step.fenBefore, before.bestMoveUci)) return
      // Book and Miss depend on the move before: the game move at the branch
      // point, then the previous trial move once it has a grade.
      const previous = k ? trialGrades.get(line[k - 1]!) : moves[variation!.base - 1]
      if (!k && variation!.base > 0 && !previous) return
      const graded = annotate(step, before, after, previous)
      trialGrades.set(step, graded)
      list.gradeTrial(k + 1, graded)
    })
  }
  /** One green arrow for the best move, only while Best or Play best is hovered. */
  let marks: [string | undefined, string[], ReviewedPly['displayGrade'], boolean] = [
    undefined,
    [],
    undefined,
    false,
  ]
  /** Keyboard focus on Best or Play best previews the arrow, like hovering. A
   * mouse click's focus doesn't, even if a later key press makes it focus-visible. */
  let keyFocus = false
  const hovered = () => keyFocus || [playBest, bestButton].some((b) => b.matches(':hover'))
  /** Escape (or Best again) hides the arrow even while the pointer is still on
   * Best. The next pointer entry or keyboard focus shows it again. */
  let dismissed = false
  function paint() {
    const [lastMove, arrows, grade, amber] = marks
    const uci = playBest.dataset.fen === fen ? playBest.dataset.uci : undefined
    // Read the live hover state, so walking the line with repeated Play best
    // clicks keeps showing the next move while the pointer stays on the button.
    const hover = !dismissed && hovered()
    const extra = hover && variation && !arrows.length && uci ? [uci] : arrows
    board.annotate(lastMove, extra, grade, amber)
  }
  /** Cheap updates for every completed depth: Thinking, Best here and Top choices. */
  function live() {
    if (!variation || ply?.terminal) {
      renderAdvice(undefined)
      renderTopChoices(undefined, undefined, undefined)
    } else {
      renderAdvice({
        fen,
        best: settled(fen),
        thinking: explorer.status(fen),
        failed: searchError,
        open: lineOpen,
      })
      renderTopChoices(
        drawer.open ? fen : undefined,
        explorer.topLines(fen),
        explorer.status(fen),
      )
    }
    const thinking = explorer.status(fen)
    const shownDepth = Math.max(position?.depth ?? 0, thinking && !thinking.lines ? thinking.depth : 0)
    element('#search-depth').textContent = shownDepth
      ? 'Stockfish · depth ' + shownDepth + (shownDepth < targetDepth ? ' → ' + targetDepth : '')
      : ''
    paint()
  }

  function refresh() {
    position = ply?.terminal ? terminalScore(ply) : explorer.lookup(fen)
    gradeTrial()
    current = variation ? ply && trialGrades.get(ply) : gameGrade()
    const best = variation ? settled(fen) : undefined
    // A best-move preview needs the engine result for the earlier position.
    if (intent === 'best' && !(current?.bestMoveUci && current.bestMoveUci !== current.uci))
      intent = 'none'
    const replyPos = variation ? best : position
    if (intent === 'reply' && (!legal(fen, replyPos?.bestMoveUci) || ply?.terminal)) intent = 'none'
    const preview = intent === 'best' && ply ? ply : undefined
    const boardFen = preview ? preview.fenBefore : fen
    const lastMove = preview ? previousMove() : ply?.uci
    // The summary board is view-only until the player starts the review.
    const ended = preview ? false : Boolean(ply?.terminal) || !guided
    // Redraw only when the displayed position changes, so engine updates never
    // cancel a drag in progress.
    const key = boardFen + '|' + lastMove + '|' + ended
    if (key !== shown) {
      shown = key
      board.show(boardFen, lastMove, ended)
      element('#board').dataset.fen = boardFen
    }
    const arrows = renderCoach(ply, current, position, Boolean(variation), intent, fen, best)
    const grade = preview ? undefined : (current?.displayGrade ?? current?.label)
    marks = [lastMove, arrows, grade === 'Forced' ? undefined : grade, intent === 'explain']
    ai.update()
    evalBar(preview ? current?.evalBefore : position)
    suggest()
    live()
    actions()
    if (!variation) list.select(index)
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
    // The displayed position first (Best here), then the one before it (the grade).
    if (!ply?.terminal) request(fen, targetDepth)
    if (ply) request(ply.fenBefore, depth)
    searchError = undefined
    const lines = variation && drawer.open && !ply?.terminal ? { fen, depth } : undefined
    void explorer.search(
      jobs,
      refresh,
      (e) => {
        if (variation) {
          searchError = 'Search failed. ' + message(e)
          return live()
        }
        reply.textContent = 'Retry search'
        reply.title = message(e)
        reply.disabled = false
        reply.onclick = search
        reply.removeAttribute('data-uci')
      },
      { fen, lines, progress: live },
    )
  }

  function navigate(interactive = true) {
    targetDepth = depth
    intent = 'none'
    ply = variation ? variation.plies[variation.cursor - 1] : plies[index - 1]
    fen = variation?.fen ?? ply?.fenAfter ?? game.initialFen
    setMaterial(fen, plies.slice(0, variation?.base ?? index))
    list.trail(variation, seek, (step) => trialGrades.get(step))
    element('#counter').textContent = (variation?.base ?? index) + ' / ' + plies.length
    element<HTMLButtonElement>('#previous').disabled = element<HTMLButtonElement>(
      '#first',
    ).disabled = at() === 0
    element<HTMLButtonElement>('#next').disabled = element<HTMLButtonElement>('#last').disabled =
      at() === total()
    refresh()
    if (interactive) search()
  }

  function overlay(next: OverlayIntent) {
    stopPlayback()
    intent = intent === next ? 'none' : next
    if (intent === 'none') dismissed = hovered()
    refresh()
  }

  function stopPlayback() {
    if (playback === undefined) return
    clearInterval(playback)
    playback = undefined
    const button = element('#playback')
    button.innerHTML = icon('play', 20)
    button.setAttribute('aria-label', 'Play moves')
    button.title = 'Play moves'
  }
  function startPlayback() {
    if (at() >= total()) seek(0)
    const button = element('#playback')
    button.innerHTML = icon('pause', 20)
    button.setAttribute('aria-label', 'Pause')
    button.title = 'Pause'
    playback = setInterval(() => {
      if (at() >= total()) return stopPlayback()
      seek(at() + 1)
    }, PLAYBACK_MS)
  }

  startButton.onclick = () => {
    if (!canStart()) return
    jump(Math.max(index, 1))
    advance.focus({ preventScroll: true })
  }
  element('#back-summary').onclick = showSummary
  advance.onclick = () => {
    stopPlayback()
    if (variation) return resumeGame()
    if (index >= plies.length) return showSummary()
    seek(at() + 1)
  }
  explainButton.onclick = () => overlay('explain')
  bestButton.onclick = () => overlay(variation ? 'reply' : 'best')
  requestReply.onclick = () => overlay('reply')
  tryBest.onclick = () => {
    const previewing = intent === 'best'
    const uci = previewing ? current?.bestMoveUci : position?.bestMoveUci
    intent = 'none'
    if (!uci) return
    if (previewing) retry(uci)
    else play(uci)
  }
  /** Play a line from the displayed position, up to the chosen move. */
  function playLine(from: string, ucis: string[]) {
    stopPlayback()
    if (!guided || from !== fen || !ucis.length) return
    if (!variation) {
      saveTrialView()
      variation = new Variation(game, index)
    }
    intent = 'none'
    for (const uci of ucis) {
      if (variation.terminal || !legal(variation.fen, uci)) break
      variation.play(uci)
    }
    navigate()
  }
  playBest.onclick = () => {
    const uci = playBest.dataset.uci
    if (uci && playBest.dataset.fen === fen) playLine(fen, [uci])
  }
  element('#best-line').onclick = (e) => {
    const target = (e.target as Element).closest<HTMLButtonElement>('button[data-count]')
    const pv = settled(fen)?.pv
    if (!target || !pv || element('#advice').dataset.fen !== fen) return
    playLine(fen, pv.slice(0, Number(target.dataset.count)))
  }
  element('#show-line').onclick = () => {
    lineOpen = !lineOpen
    live()
  }
  element('#advice-retry').onclick = search
  element('#top-list').onclick = (e) => {
    const target = (e.target as Element).closest<HTMLButtonElement>('button[data-uci]')
    if (target && element('#top-choices').dataset.fen === fen) playLine(fen, [target.dataset.uci!])
  }
  // Top choices run only while the drawer is open, after the best move.
  drawer.addEventListener('toggle', () => {
    if (variation && guided) search()
    live()
  })
  for (const button of [playBest, bestButton]) {
    const repaint = () => requestAnimationFrame(paint)
    button.addEventListener('pointerenter', () => {
      dismissed = false
      repaint()
    })
    button.addEventListener('pointerleave', repaint)
    button.addEventListener('focus', () => {
      keyFocus = button.matches(':focus-visible')
      if (keyFocus) dismissed = false
      repaint()
    })
    button.addEventListener('blur', () => {
      keyFocus = false
      repaint()
    })
  }
  element('#retry-ply').onclick = () => {
    stopPlayback()
    retry()
  }
  deeper.onclick = () => {
    targetDepth = DEPTH_DEEP
    suggest()
    search()
  }
  element('#playback').onclick = () => (playback === undefined ? startPlayback() : stopPlayback())

  const keys: Record<string, () => void> = {
    Home: () => seek(0),
    End: () => seek(total()),
    ArrowLeft: () => seek(at() - 1),
    ArrowRight: () => seek(at() + 1),
    Escape: () => {
      if (intent !== 'none') overlay(intent)
      else if (variation) resumeGame()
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
    if (!Object.hasOwn(keys, e.key)) return
    // The summary stays put until the review can start.
    if (!guided && (e.key === 'Escape' || !canStart())) return
    e.preventDefault()
    stopPlayback()
    keys[e.key]!()
  }
  document.addEventListener('keydown', keyboard)
  window.addEventListener('resize', chart)
  const step = (key: string) => () => {
    stopPlayback()
    keys[key]!()
  }
  element('#first').onclick = step('Home')
  element('#previous').onclick = step('ArrowLeft')
  element('#next').onclick = step('ArrowRight')
  element('#last').onclick = step('End')
  function flip() {
    black = !black
    element('.play').classList.toggle('flipped', black)
    board.flip()
  }
  element('#flip').onclick = () => {
    flip()
    refresh()
  }
  panel.classList.toggle('overview', !guided)
  updateStart()
  renderSummary(moves, plies)
  navigate(Boolean(resume && (index || variation)))

  return {
    moves,
    positions,
    jump,
    cursor: (): ReviewCursor => ({ index, variation, black, guided }),
    registerPriority(fn: (i: number) => void) {
      prioritize = fn
    },
    /** V14 AnalysisControl: priority plus lane reservation for the interactive lane.
     * TODO(lead): pass `registerControl: ui.registerControl` to analyze() in main.ts. */
    registerControl(control: { prioritize(index: number): void; reserve(lanes: number): void }) {
      prioritize = control.prioritize
      reserve = control.reserve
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
        const move = annotate(plies[i - 1]!, positions[i - 1]!, pos, moves[i - 2])
        list.annotate(move)
        moves.push(move)
        renderSummary(moves, plies)
      }
      progress.value = i + 1
      status.textContent = i + ' of ' + plies.length + ' moves checked'
      updateStart()
      if (
        (!variation && (index === i || index === i + 1)) ||
        (variation && (fen === plies[i - 1]?.fenAfter || variation.base === i))
      )
        refresh()
      else chart()
    },
    restore(saved: ReviewedPly[]) {
      positions.push(saved[0]!.evalBefore, ...saved.map((m) => m.evalAfter))
      for (const move of saved) {
        list.annotate(move)
        moves.push(move)
      }
      renderSummary(moves, plies)
      updateStart()
    },
    done() {
      finished = true
      updateStart()
      const exercises = targets(game, moves, username)
      if (exercises.length) {
        element('#practice').hidden = false
        element('#practice').onclick = () => practice(exercises)
      }
      status.innerHTML = icon('check', 16) + 'Analysis complete'
      progress.hidden = true
      renderSummary(moves, plies)
      refresh()
    },
    destroy() {
      stopPlayback()
      disconnectCoachPicker()
      explorer.cancel()
      board.destroy()
      ai.destroy()
      window.removeEventListener('resize', chart)
      document.removeEventListener('keydown', keyboard)
    },
  }
}
