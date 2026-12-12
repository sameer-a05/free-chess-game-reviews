import type { Page } from '@playwright/test'
import { Chess, type Square } from 'chess.js'
import { DEPTH_QUICK } from '../../src/lib/config'
import { test, expect } from './extension'

async function review(page: Page, root: string, pgn: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(pgn)
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
  await expect(page.locator('#board')).toHaveClass(/orientation-white/)
}

async function play(page: Page, from: Square, to: Square, drag = false) {
  const box = (await page.locator('#board cg-board').boundingBox())!
  function center(square: Square): [number, number] {
    return [
      box.x + ((square.charCodeAt(0) - 'a'.charCodeAt(0) + 0.5) * box.width) / 8,
      box.y + ((8.5 - Number(square[1])) * box.height) / 8,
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

test('explore, follow Stockfish, replace a continuation and restore the recorded game', async ({
  page,
  root,
}) => {
  test.setTimeout(240000)
  await review(page, root, '1. d4 d5 2. c4 1-0')
  const step = (n: number) => page.locator(`#variation [data-step="${n}"]`)
  const current = async (n: number) => expect(step(n)).toHaveAttribute('aria-current', 'step')
  const recorded = page.locator('[data-ply]')
  const original = await recorded.allTextContents()
  expect(original).toHaveLength(3)
  const start = await page.locator('#evaluation').innerText()
  await expect(page.locator('#return-game')).toBeHidden()

  const line = new Chess()
  await suggestion(page, line)
  await play(page, 'e2', 'e4', true)
  line.move('e4')
  await expect(page.locator('#return-game')).toBeVisible()
  await expect(step(0)).toBeVisible()
  await current(1)
  await expect(step(1)).toContainText('e4')
  await suggestion(page, line)

  await play(page, 'e7', 'e5')
  line.move('e5')
  await current(2)
  await expect(step(2)).toContainText('e5')
  const reply = await suggestion(page, line)
  await page.locator('#play-reply').click()
  line.move(reply.lan)
  await current(3)
  await expect(step(3)).toContainText(reply.san)
  await suggestion(page, line)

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
  await step(1).click()
  await current(1)
  line.undo()
  line.undo()
  await play(page, 'c7', 'c5')
  line.move('c5')
  await current(2)
  await expect(step(2)).toContainText('c5')
  await expect(step(3)).toHaveCount(0)
  await expect(page.locator('#next')).toBeDisabled()
  await suggestion(page, line)

  await page.locator('#return-game').click()
  await expect(page.locator('#return-game')).toBeHidden()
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
  await expect(page.locator('#return-game')).toBeHidden()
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
  await expect(page.locator('#variation [data-step="1"]')).toContainText('a8=N')
  await expect(page.locator('.detail')).toContainText(/draw|insufficient material/i)
  await expect(page.locator('#evaluation')).toContainText(/0\.0|draw/i)
  await expect(page.locator('#play-reply:visible:enabled')).toHaveCount(0)
  await page.locator('#return-game').click()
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

test('moving ahead while the original analysis runs cannot replace an active line', async ({
  page,
  root,
}) => {
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill('1. e4 e5 2. Nf3 1-0')
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption('12')
  await page.locator('[data-ply="2"]').click()
  await play(page, 'b1', 'c3')
  await expect(page.locator('#variation [data-step="1"]')).toHaveText('2. Nc3')
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 30000 })
  const position = new Chess()
  position.loadPgn('1. e4 e5 2. Nc3 *')
  await suggestion(page, position)
  await expect(page.locator('#variation [data-step="1"]')).toHaveText('2. Nc3')
  await page.locator('#return-game').click()
  await expect(page.locator('[data-ply="2"]')).toHaveAttribute('aria-current', 'step')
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
  await expect(page.locator('#variation [data-step="1"]')).toHaveText('5. d4')
  const next = new Chess()
  next.move('d4')
  await suggestion(page, next)
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ply="9"]')).toContainText('e4')
  expect(errors).toEqual([])
})
