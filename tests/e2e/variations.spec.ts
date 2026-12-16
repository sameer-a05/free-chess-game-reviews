import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Chess, type Square } from 'chess.js'
import { DEPTH_QUICK } from '../../src/lib/config'
import { test, expect } from './extension'

/** Open a finished quick review at the starting position with the Analysis drawer open. */
async function review(page: Page, root: string, pgn: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(pgn)
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
  await expect(page.locator('#board')).toHaveClass(/orientation-white/)
  await page.locator('#start-review').click()
  await page.keyboard.press('Home')
  await page.locator('#analysis summary').click()
}

async function play(page: Page, from: Square, to: Square, drag = false) {
  const box = (await page.locator('#board cg-board').boundingBox())!
  const black = /orientation-black/.test((await page.locator('#board').getAttribute('class')) ?? '')
  function center(square: Square): [number, number] {
    const file = square.charCodeAt(0) - 'a'.charCodeAt(0) + 0.5
    const rank = 8.5 - Number(square[1])
    return [
      box.x + ((black ? 8 - file : file) * box.width) / 8,
      box.y + ((black ? 8 - rank : rank) * box.height) / 8,
    ]
  }
  if (drag) {
    await page.mouse.move(...center(from))
    await page.mouse.down()
    await page.mouse.move(...center(to), { steps: 12 })
    await page.mouse.up()
  } else {
    await page.mouse.click(...center(from))
    await page.mouse.click(...center(to))
  }
}

// Check the recommendation against the displayed position, including side
// to move. A stale suggestion from the previous ply should fail this check.
async function suggestion(page: Page, position: Chess) {
  const button = page.locator('#play-reply')
  await expect(button).toBeVisible({ timeout: 45000 })
  await expect(button).toBeEnabled({ timeout: 45000 })
  await expect(button).toHaveAttribute('data-uci', /^[a-h][1-8][a-h][1-8][qrbn]?$/, {
    timeout: 45000,
  })
  const uci = await button.getAttribute('data-uci')
  const move = position.moves({ verbose: true }).find((candidate) => candidate.lan === uci)
  expect(move, 'Legal recommendation ' + uci + ' for ' + position.fen()).toBeDefined()
  await expect(button).toContainText(move!.san)
  return move!
}

/** "Best here" in a trial line: a legal move for the side to move in the displayed position. */
async function bestHere(page: Page, position: Chess) {
  const button = page.locator('#play-best')
  await expect(button).toBeEnabled({ timeout: 45000 })
  await expect(page.locator('#board')).toHaveAttribute('data-fen', position.fen())
  await expect(button).toHaveAttribute('data-fen', position.fen())
  const uci = await button.getAttribute('data-uci')
  const move = position.moves({ verbose: true }).find((candidate) => candidate.lan === uci)
  expect(move, 'Legal best move ' + uci + ' for ' + position.fen()).toBeDefined()
  await expect(page.locator('#best-text')).toContainText('Best here:')
  await expect(page.locator('#best-text')).toContainText(move!.san.replace(/^[NBRQK]/, ''))
  return move!
}

const step = (page: Page, n: number) => page.locator(`.trial [data-step="${n}"]`)
const resume = (page: Page) => page.locator('#review-advance')

test('explore, follow Stockfish, replace a continuation and restore the recorded game', async ({
  page,
  root,
}) => {
  test.setTimeout(240000)
  await review(page, root, '1. d4 d5 2. c4 1-0')
  const current = async (n: number) =>
    expect(step(page, n)).toHaveAttribute('aria-current', 'step')
  const recorded = page.locator('[data-ply]')
  const original = await recorded.allTextContents()
  expect(original).toHaveLength(3)
  const start = await page.locator('#evaluation').innerText()
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(resume(page)).not.toContainText('Resume')

  const line = new Chess()
  await suggestion(page, line)
  await play(page, 'e2', 'e4', true)
  line.move('e4')
  await expect(resume(page)).toContainText('Resume')
  await expect(step(page, 0)).toBeVisible()
  await current(1)
  await expect(step(page, 1)).toHaveAttribute('data-san', 'e4')
  // A trial from the starting position sits above the first game row.
  await expect(page.locator('.moves > .trial + .pair')).toHaveCount(1)
  await bestHere(page, line)

  await play(page, 'e7', 'e5')
  line.move('e5')
  await current(2)
  await expect(step(page, 2)).toHaveAttribute('data-san', 'e5')
  const reply = await bestHere(page, line)
  // The drawer no longer repeats the bubble's Play best inside a trial line.
  await expect(page.locator('#play-reply')).toBeHidden()
  await page.locator('#play-best').click()
  line.move(reply.lan)
  await current(3)
  await expect(step(page, 3)).toHaveAttribute('data-san', reply.san)
  await bestHere(page, line)

  await page.keyboard.press('ArrowLeft')
  await current(2)
  await page.keyboard.press('ArrowRight')
  await current(3)
  await page.locator('#previous').click()
  await current(2)
  await page.locator('#previous').click()
  await current(1)
  await page.locator('#next').click()
  await current(2)
  await step(page, 1).click()
  await current(1)
  line.undo()
  line.undo()
  await play(page, 'c7', 'c5')
  line.move('c5')
  await current(2)
  await expect(step(page, 2)).toHaveAttribute('data-san', 'c5')
  await expect(step(page, 3)).toHaveCount(0)
  await expect(page.locator('#next')).toBeDisabled()
  await bestHere(page, line)

  // The coach offers the reply on request, then plays it only when asked.
  await page.mouse.move(0, 0)
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(0)
  await page.locator('#best').click()
  await expect(page.locator('#verdict')).toContainText('White’s best reply')
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(1)
  await expect(step(page, 3)).toHaveCount(0)

  await resume(page).click()
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(0)
  await expect(page.locator('#evaluation')).toHaveText(start)
  await expect(page.locator('#chart')).toHaveAttribute('aria-valuenow', '0')
  await expect(recorded).toHaveText(original)
  await page.locator('#next').click()
  await expect(recorded.first()).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('.detail')).toContainText('d4')
  const game = new Chess()
  game.move('d4')
  await suggestion(page, game)
  await page.reload()
  await expect(page.locator('#status')).toHaveText('Cached review')
  await expect(recorded).toHaveText(original)
  await expect(page.locator('.trial')).toHaveCount(0)
})

test('a knight underpromotion yields a draw without overwriting the recorded mate', async ({
  page,
  root,
}) => {
  await review(page, root, '[SetUp "1"]\n[FEN "7k/P7/6K1/8/8/8/8/8 w - - 0 1"]\n\n1. a8=Q# 1-0')
  await play(page, 'a7', 'a8')
  const choice = page.locator('#promotion-choice')
  await expect(choice).toBeVisible()
  await choice.locator('[data-promotion="n"]').click()
  await expect(choice).toBeHidden()
  await expect(step(page, 1)).toHaveAttribute('data-san', 'a8=N')
  await expect(page.locator('.detail')).toContainText(/draw|insufficient material/i)
  await expect(page.locator('#evaluation')).toContainText(/0\.0|draw/i)
  await expect(page.locator('#play-reply:visible:enabled')).toHaveCount(0)
  await expect(page.locator('#advice')).toBeHidden()
  await resume(page).click()
  await page.locator('[data-ply="1"]').click()
  await expect(page.locator('.detail')).toContainText('a8=Q#')
  await expect(page.locator('#evaluation')).toContainText('Checkmate, 1-0')
})

test('a deeper check applies only to the current position', async ({ page, root }) => {
  await review(page, root, '[SetUp "1"]\n[FEN "7k/P7/6K1/8/8/8/8/8 w - - 0 1"]\n\n1. a8=Q# 1-0')
  await page.locator('#deeper').click()
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', '22', { timeout: 30000 })
  await expect(page.locator('#depth')).toHaveValue('12')
  await page.reload()
  await expect(page.locator('#status')).toHaveText('Cached review')
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', '12')
})

test('a trial started while the original analysis runs keeps its line', async ({ page, root }) => {
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(readFileSync('tests/fixtures/benchmark/40.pgn', 'utf8'))
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption('12')
  // The summary board is view-only: a move there neither starts a line nor the review.
  await play(page, 'd2', 'd4')
  await expect(page.locator('.insights')).toHaveClass(/overview/)
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(page.locator('.summary-note')).toContainText('still being checked')
  await page.locator('#start-review').click({ timeout: 60000 })
  await page.keyboard.press('Home')
  await play(page, 'd2', 'd4')
  await expect(step(page, 1)).toHaveAttribute('data-san', 'd4')
  // Flip inside the line. Resume restores the orientation and the original move.
  await page.locator('#flip').click()
  await expect(page.locator('#board')).toHaveClass(/orientation-black/)
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
  await page.locator('#analysis summary').click()
  const position = new Chess()
  position.move('d4')
  await bestHere(page, position)
  await expect(step(page, 1)).toHaveAttribute('data-san', 'd4')
  await expect(step(page, 1)).toHaveAttribute('aria-current', 'step')
  await resume(page).click()
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(page.locator('#board')).toHaveClass(/orientation-white/)
  await expect(page.locator('#chart')).toHaveAttribute('aria-valuenow', '0')
  // Back from a trial line leaves it, and the summary board stays on the game.
  await page.locator('[data-ply="2"]').click()
  await play(page, 'g1', 'f3')
  await expect(page.locator('.trial')).toHaveCount(1)
  await page.locator('#back-summary').click()
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(page.locator('.summary-note')).toBeHidden()
})

test('a draw that went unclaimed in the recorded game does not block exploration', async ({
  page,
  root,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await review(page, root, '1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 1-0')
  await page.locator('[data-ply="8"]').click()
  await play(page, 'd2', 'd4')
  await expect(step(page, 1)).toHaveText('5. d4')
  const next = new Chess()
  for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'd4']) next.move(san)
  await bestHere(page, next)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ply="9"]')).toContainText('e4')
  expect(errors).toEqual([])
})

const savedReview = (page: Page) =>
  page.evaluate(async () => {
    const key = 'review:' + new URL(location.href).searchParams.get('gameId')
    const store = (globalThis as any).chrome.storage.local
    return JSON.stringify(await store.get(key))
  })

/** A legal move other than the engine's suggestion, so the grades vary. */
function another(position: Chess, avoid?: string) {
  const moves = position.moves({ verbose: true }).filter((m) => m.lan !== avoid && !m.promotion)
  return moves.find((m) => !m.captured && m.piece !== 'k') ?? moves[0]!
}

test('a trial line keeps coaching: grades, legal Best here, Play best, best line and Top choices', async ({
  page,
  root,
}) => {
  test.setTimeout(240000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(readFileSync('tests/fixtures/benchmark/40.pgn', 'utf8'))
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 120000 })
  await expect(page.locator('#status')).toHaveText('Analysis complete')
  const saved = await savedReview(page)
  expect(saved.length).toBeGreaterThan(1000)
  const labels = () =>
    page.locator('[data-ply]').evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.label))
  const recordedLabels = await labels()
  const counts = await page.locator('.grade-rows').textContent()

  await page.locator('#start-review').click()
  await page.locator('[data-ply="24"]').click()
  await page.locator('#flip').click()
  await expect(page.locator('#board')).toHaveClass(/orientation-black/)
  const moves = page.locator('.moves')
  const scroll = await moves.evaluate((list) => list.scrollTop)
  expect(scroll).toBeGreaterThan(0)
  const arrows = page.locator('#board .cg-shapes line')

  const line = new Chess((await page.locator('#board').getAttribute('data-fen'))!)
  // Main-line positions show no trial advice.
  await expect(page.locator('#advice')).toBeHidden()
  const grade = async (n: number) => {
    await expect(step(page, n)).toHaveAttribute('aria-current', 'step')
    await expect(step(page, n)).toHaveAttribute('data-label', /^[A-Z]/, { timeout: 45000 })
    const label = (await step(page, n).getAttribute('data-label'))!
    if (label !== 'Forced') await expect(page.locator('#verdict')).toContainText(label)
    return label
  }

  // 1. A move on the board.
  let best = await page.locator('#play-reply').getAttribute('data-uci')
  let move = another(line, best ?? undefined)
  await play(page, move.from, move.to, true)
  line.move(move.lan)
  await expect(step(page, 1)).toHaveAttribute('data-san', move.san)
  await grade(1)
  // No automatic arrows: one appears only while Play best or Best is hovered.
  await page.mouse.move(0, 0)
  await expect(arrows).toHaveCount(0)
  const first = await bestHere(page, line)
  await page.locator('#play-best').hover()
  await expect(arrows).toHaveCount(1)
  await page.mouse.move(0, 0)
  await expect(arrows).toHaveCount(0)
  await page.locator('#best').hover()
  await expect(arrows).toHaveCount(1)
  // Escape dismisses a pressed Best even while the pointer is still on it,
  // and stays in the trial. The next hover previews the arrow again.
  await page.locator('#best').click()
  await expect(page.locator('#best')).toHaveAttribute('aria-pressed', 'true')
  await expect(arrows).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('#best')).toHaveAttribute('aria-pressed', 'false')
  await expect(arrows).toHaveCount(0)
  await expect(step(page, 1)).toHaveAttribute('aria-current', 'step')
  await page.mouse.move(0, 0)
  await expect(arrows).toHaveCount(0)
  // Pressing Best again turns it off the same way, with the pointer still on it.
  await page.locator('#best').click()
  await expect(arrows).toHaveCount(1)
  await page.locator('#best').click()
  await expect(page.locator('#best')).toHaveAttribute('aria-pressed', 'false')
  await expect(arrows).toHaveCount(0)
  await page.mouse.move(0, 0)
  await expect(arrows).toHaveCount(0)
  await page.locator('#best').hover()
  await expect(arrows).toHaveCount(1)
  await page.mouse.move(0, 0)
  await expect(arrows).toHaveCount(0)

  // 2. Play best plays it as the next trial move.
  await page.locator('#play-best').click()
  line.move(first.lan)
  await expect(step(page, 2)).toHaveAttribute('data-san', first.san)
  await grade(2)
  const second = await bestHere(page, line)

  // 3. Another move on the board.
  await page.mouse.move(0, 0)
  move = another(line, second.lan)
  await play(page, move.from, move.to)
  line.move(move.lan)
  await expect(step(page, 3)).toHaveAttribute('data-san', move.san)
  await grade(3)
  await expect(arrows).toHaveCount(0)
  const third = await bestHere(page, line)

  // Top choices: a separate 3-line search for exactly this position.
  await page.locator('#analysis summary').click()
  const top = page.locator('#top-list button')
  await expect(page.locator('#top-depth')).toContainText('3-line search · depth', { timeout: 45000 })
  await expect(page.locator('#top-choices')).toHaveAttribute('data-fen', line.fen())
  const choices = await top.evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.uci))
  expect(choices.length).toBeGreaterThanOrEqual(1)
  expect(choices.length).toBeLessThanOrEqual(3)
  for (const uci of choices)
    expect(line.moves({ verbose: true }).some((m) => m.lan === uci), uci).toBe(true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'docs/screenshots/trial-coach.png' })
  await page.locator('#analysis summary').click()

  // Best line, collapsed by default: a click plays the line up to that move.
  await expect(page.locator('#best-line')).toBeHidden()
  await page.locator('#show-line').click()
  const lineButtons = page.locator('#best-line button')
  await expect(lineButtons.first()).toBeVisible()
  const pv = await lineButtons.evaluateAll((nodes) => nodes.map((n) => (n as HTMLElement).dataset.uci!))
  expect(pv[0]).toBe(third.lan)
  expect(pv.length).toBeGreaterThanOrEqual(2)
  await lineButtons.nth(1).click()
  for (const uci of pv.slice(0, 2)) line.move(uci)
  await expect(step(page, 5)).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#board')).toHaveAttribute('data-fen', line.fen())
  await bestHere(page, line)

  // Resume restores the exact move, orientation and scroll position.
  await page.locator('#flip').click()
  await expect(page.locator('#board')).toHaveClass(/orientation-white/)
  await page.locator('#review-advance').click()
  await expect(page.locator('.trial')).toHaveCount(0)
  await expect(page.locator('[data-ply="24"]')).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#board')).toHaveClass(/orientation-black/)
  expect(await moves.evaluate((list) => list.scrollTop)).toBe(scroll)
  await expect(page.locator('#advice')).toBeHidden()

  // Trial grades never touched the game: labels, counts and the saved review.
  expect(await labels()).toEqual(recordedLabels)
  expect(await page.locator('.grade-rows').textContent()).toBe(counts)
  expect(await savedReview(page)).toBe(saved)
})

test('fast navigation inside a trial never shows a suggestion from another position', async ({
  page,
  root,
}) => {
  test.setTimeout(240000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await review(page, root, '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0')
  await page.locator('[data-ply="6"]').click()
  await expect(page.locator('[data-ply="6"]')).toHaveAttribute('aria-current', 'step')
  // Log every visible suggestion together with the board position on screen.
  await page.evaluate(() => {
    const log: unknown[] = ((globalThis as any).__suggestions = [])
    const board = document.querySelector<HTMLElement>('#board')!
    const advice = document.querySelector<HTMLElement>('#advice')!
    const top = document.querySelector<HTMLElement>('#top-choices')!
    const record = () =>
      log.push({
        board: board.dataset.fen,
        advice: advice.hidden ? undefined : advice.dataset.fen,
        uci: advice.hidden ? undefined : document.querySelector<HTMLElement>('#play-best')!.dataset.uci,
        line: [...document.querySelectorAll<HTMLElement>('#best-line button')].map((b) => b.dataset.uci),
        topFen: top.hidden ? undefined : top.dataset.fen,
        top: top.hidden
          ? []
          : [...document.querySelectorAll<HTMLElement>('#top-list button')].map((b) => b.dataset.uci),
      })
    new MutationObserver(record).observe(document.querySelector('.page')!, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    })
  })
  const keys = async (...names: string[]) => {
    for (const name of names) await page.keyboard.press(name)
  }
  await play(page, 'b5', 'a4')
  await expect(step(page, 1), errors.join('\n')).toHaveAttribute('data-san', 'Ba4')
  await play(page, 'g8', 'f6')
  await play(page, 'e1', 'g1')
  await keys('ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowRight')
  await keys('ArrowLeft')
  await play(page, 'd2', 'd3')
  await keys('ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowLeft', 'ArrowRight')
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('#play-best')).toBeEnabled({ timeout: 45000 })
    await page.locator('#play-best').click()
    await keys('ArrowLeft', 'ArrowRight')
  }
  await expect(page.locator('#play-best')).toBeEnabled({ timeout: 45000 })
  await page.locator('#show-line').click()
  await page.locator('#best-line button').nth(1).click()
  await keys('ArrowLeft', 'ArrowLeft', 'End')
  await expect(page.locator('#play-best')).toBeEnabled({ timeout: 45000 })
  await expect(page.locator('#top-list button').first()).toBeVisible({ timeout: 45000 })

  const log: {
    board: string
    advice?: string
    uci?: string
    line: string[]
    topFen?: string
    top: string[]
  }[] = await page.evaluate(() => (globalThis as any).__suggestions)
  const legal = (fen: string, uci: string) =>
    new Chess(fen).moves({ verbose: true }).some((m) => m.lan === uci)
  let checked = 0
  for (const entry of log) {
    if (entry.advice !== undefined) expect(entry.advice).toBe(entry.board)
    if (entry.uci) {
      checked++
      expect(legal(entry.board, entry.uci), entry.uci + ' in ' + entry.board).toBe(true)
    }
    if (entry.line[0]) expect(entry.line[0]).toBe(entry.uci)
    if (entry.top.length) expect(entry.topFen).toBe(entry.board)
    for (const uci of entry.top) expect(legal(entry.board, uci), uci + ' in ' + entry.board).toBe(true)
  }
  expect(checked).toBeGreaterThan(5)
  expect(log.filter((e) => e.top.length).length).toBeGreaterThan(0)
})

// Phone portrait and landscape stack and may scroll vertically, never sideways.
const trialSizes = [
  { name: 'portrait', width: 390, height: 844 },
  { name: 'landscape', width: 844, height: 390 },
  { name: '1280', width: 1280, height: 800 },
  { name: 'desktop-1080', width: 1920, height: 1080 },
]

test('Best here, Best line and Play best fit at phone portrait, phone landscape, 1280×800 and 1920×1080', async ({
  page,
  root,
}) => {
  test.setTimeout(240000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(readFileSync('tests/fixtures/blackburne.pgn', 'utf8'))
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
  await page.locator('#start-review').click()
  // 5. Nxf7?: preview the better move, then try it, which starts a trial line.
  await page.locator('[data-ply="9"]').click()
  await page.locator('#best').click()
  await page.locator('#try-best').click()
  await expect(step(page, 1)).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#play-best')).toBeEnabled({ timeout: 45000 })
  // The tallest state: Best line expanded and Top choices listed in the drawer.
  await page.locator('#show-line').click()
  await expect(page.locator('#best-line button').nth(1)).toBeVisible()
  await page.locator('#analysis summary').click()
  await expect(page.locator('#top-list button').first()).toBeVisible({ timeout: 45000 })

  for (const { name, width, height } of trialSizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    const problems = await page.evaluate(() => {
      const found: string[] = []
      const box = (e: Element) => e.getBoundingClientRect()
      const shown = (selector: string) =>
        [...document.querySelectorAll(selector)].filter(
          (e) => e.getClientRects().length && !e.closest('[hidden]'),
        )
      const inside = (a: DOMRect, b: DOMRect) =>
        a.left >= b.left - 0.5 &&
        a.right <= b.right + 0.5 &&
        a.top >= b.top - 0.5 &&
        a.bottom <= b.bottom + 0.5
      const overlap = (a: DOMRect, b: DOMRect) =>
        a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5
      const width = document.documentElement.scrollWidth
      if (width !== innerWidth) found.push('page scrolls sideways: ' + width)
      const bubble = box(document.querySelector('.detail')!)
      const parts = shown('#best-text, #show-line, #play-best, #best-line button')
      if (parts.length < 5) found.push('missing parts: ' + parts.map((e) => e.id || 'line').join(' '))
      parts.forEach((part, i) => {
        const name = part.id || 'line ' + (part as HTMLElement).dataset.count
        if (!inside(box(part), bubble)) found.push(name + ' leaves the bubble')
        if (part.scrollWidth > part.clientWidth + 1) found.push(name + ' text is clipped')
        for (const other of parts.slice(i + 1))
          if (overlap(box(part), box(other)))
            found.push(name + ' overlaps ' + (other.id || 'line ' + (other as HTMLElement).dataset.count))
      })
      // The panel has a fixed height: nothing below the bubble may be pushed out of it.
      const panel = box(document.querySelector('.insights')!)
      for (const part of shown('.coach-actions button, .controls button, #analysis summary'))
        if (!inside(box(part), panel)) found.push((part.id || part.textContent) + ' is cut off')
      const actions = box(document.querySelector('.coach-actions')!)
      if (bubble.bottom > actions.top + 0.5) found.push('the bubble runs into the coach buttons')
      return found
    })
    expect(problems, name).toEqual([])
    await page.screenshot({ path: `docs/screenshots/trial-${name}.png`, fullPage: true })
  }
  // Phones: Best here on its own row, with Best line and Play best together below it.
  await page.setViewportSize({ width: 390, height: 844 })
  const text = (await page.locator('#best-text').boundingBox())!
  const play = (await page.locator('#play-best').boundingBox())!
  const toggle = (await page.locator('#show-line').boundingBox())!
  expect(play.y).toBeGreaterThanOrEqual(text.y + text.height - 1)
  expect(Math.abs(play.y - toggle.y)).toBeLessThan(1)
})
