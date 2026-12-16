import { Chessground } from 'chessground'
import type { Key } from 'chessground/types'
import { Chess } from 'chess.js'
import { correct } from '../lib/practice'
import type { ReviewedPly } from '../lib/types'
import { element, message } from './shared'
import { numberOf } from './move-list'
import { playMoveSound, watchIllegalDrops } from './sound'

export function practice(tasks: ReviewedPly[]) {
  const dialog = document.createElement('dialog')
  dialog.className = 'practice'
  dialog.innerHTML = `<div class="inline"><h2>Practice my mistakes</h2><button id="leave">Close</button></div>
    <p id="turn"></p><div id="exercise"></div><div class="inline" id="promotion" hidden></div>
    <p role="status" id="feedback"></p><div class="inline"><b id="score"></b>
    <button id="retry-move" hidden>Try again</button><button id="advance" class="primary">Skip</button></div>`
  document.body.append(dialog)
  dialog.showModal()
  const cancel = new AbortController()
  const feedback = element('#feedback'),
    retry = element('#retry-move'),
    promotion = element('#promotion')
  const next = element<HTMLButtonElement>('#advance')
  const ground = Chessground(element('#exercise'), {
    movable: { free: false, rookCastle: false },
    premovable: { enabled: false },
    animation: { enabled: false },
    drawable: { enabled: false },
    draggable: { enabled: true },
    selectable: { enabled: true },
  })
  const unwatch = watchIllegalDrops(ground)
  let index = 0,
    score = 0,
    attempted = false,
    solved = false
  function updateScore() {
    element('#score').textContent = 'First try · ' + score + ' / ' + tasks.length
  }
  function reset() {
    const move = tasks[index]!
    const chess = new Chess(move.fenBefore)
    const color = move.color === 'w' ? 'white' : 'black'
    const dests = new Map<Key, Key[]>()
    const legal = chess.moves({ verbose: true })
    for (const m of legal) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to])
    element('#turn').textContent =
      'Position ' +
      (index + 1) +
      ' of ' +
      tasks.length +
      ' · ' +
      (color === 'white' ? 'White' : 'Black') +
      ' to move · ' +
      numberOf(move)
    feedback.textContent = 'Drag a piece or select two squares to play a move.'
    updateScore()
    next.textContent = 'Skip'
    retry.hidden = promotion.hidden = true
    next.disabled = false
    ground.set({
      fen: move.fenBefore,
      orientation: color,
      turnColor: color,
      check: chess.isCheck(),
      lastMove: undefined,
      movable: {
        color,
        dests,
        events: {
          after: (from, to) => {
            if (cancel.signal.aborted) return
            const options = legal.filter((m) => m.from === from && m.to === to)
            ground.stop()
            if (options.length === 1) void submit(options[0]!.lan)
            else {
              promotion.replaceChildren()
              promotion.hidden = false
              for (const m of options) {
                const button = document.createElement('button')
                button.textContent = m.san
                button.onclick = () => void submit(m.lan)
                promotion.append(button)
              }
            }
          },
        },
      },
    })
  }
  async function submit(uci: string) {
    promotion.hidden = true
    next.disabled = true
    feedback.textContent = 'Checking your move…'
    const move = tasks[index]!
    playMoveSound(move.fenBefore, uci)
    try {
      const ok = await correct(move, uci, cancel.signal)
      if (cancel.signal.aborted) return
      if (ok) {
        if (!attempted) score++
        solved = true
        const position = new Chess(move.fenBefore)
        const played = position.move(uci)
        ground.set({
          fen: position.fen(),
          check: position.isCheck(),
          turnColor: move.color === 'b' ? 'white' : 'black',
        })
        feedback.textContent = 'Correct! ' + played.san + ' · Best move ' + move.bestSan
        next.textContent = index === tasks.length - 1 ? 'Finish' : 'Next position'
      } else {
        attempted = true
        feedback.textContent = 'Best move was ' + move.bestSan + '. Try it on the board.'
        retry.hidden = false
      }
      updateScore()
    } catch (e) {
      feedback.textContent = message(e)
      retry.hidden = false
    } finally {
      next.disabled = false
    }
  }
  next.onclick = () => {
    if (++index < tasks.length) {
      attempted = solved = false
      reset()
    } else {
      ground.stop()
      element('#turn').textContent = 'Practice complete'
      feedback.textContent = 'You found ' + score + ' of ' + tasks.length + ' moves on your first try.'
      next.hidden = retry.hidden = promotion.hidden = true
    }
  }
  retry.onclick = () => {
    if (!solved) reset()
  }
  element('#leave').onclick = () => dialog.close()
  dialog.onclose = () => {
    cancel.abort()
    unwatch()
    ground.destroy()
    dialog.remove()
  }
  reset()
}
