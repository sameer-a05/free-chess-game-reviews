import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
import type { Review } from '../../src/lib/types'
import { DEPTH_STANDARD, DROP_LIMITS } from '../../src/lib/config'
import { DISPLAY_GRADES } from '../../src/lib/classify'
const trap = readFileSync('tests/fixtures/blackburne.pgn', 'utf8')
test('Blackburne trap: summary first, guided review, Best, trial line and Explain', async ({
  page,
  root,
}) => {
  const depths: number[] = []
  page.on('console', (m) => {
    if (m.text().startsWith('Stockfish position')) depths.push(Number(m.text().split(' ').pop()))
  })
  await page.goto(root + '/review.html')
  // Practice White’s two errors even if Black also crosses the Mistake threshold.
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ username: 'Evelyn' }))
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()

  // The summary appears immediately, in the fixed order, before any result.
  const panel = page.locator('.insights')
  await expect(panel).toHaveClass(/overview/)
  await expect(page.locator('.grade-rows [role=rowheader]')).toHaveText([...DISPLAY_GRADES])
  await expect(page.locator('#start-review')).toBeVisible()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 150000 })
  expect(depths).toEqual([...Array(14).fill(DEPTH_STANDARD), 0])
  const snapshot = async (name: string) => {
    await page.waitForTimeout(400)
    await page.screenshot({ path: 'docs/screenshots/' + name + '.png' })
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollHeight,
        document.documentElement.scrollWidth,
      ]),
    ).toEqual([800, 1280])
  }
  const move = (n: number) => page.locator('[data-ply="' + n + '"]')
  const arrows = page.locator('#board .cg-shapes line')
  await expect(page.locator('#start-review')).toBeEnabled()
  // Counts reconcile: seven moves each, every one graded, with real zeroes.
  for (const side of [1, 2]) {
    const cells = await page.locator(`.grade-rows b:nth-of-type(${side})`).allTextContents()
    expect(cells.map(Number).reduce((a, b) => a + b)).toBe(7)
  }
  await expect(page.locator('#count-Blunder b').first()).toHaveText('1')
  await expect(page.locator('#count-Brilliant b').first()).toHaveText('0')
  // The sticky button never covers the Blunder row.
  const blunder = (await page.locator('#count-Blunder').boundingBox())!
  const start = (await page.locator('#start-review').boundingBox())!
  expect(blunder.y + blunder.height).toBeLessThanOrEqual(start.y)
  await snapshot('summary')

  await page.locator('#start-review').click()
  await expect(panel).not.toHaveClass(/overview/)
  await expect(move(1)).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#verdict')).toContainText('Book')
  await expect(arrows).toHaveCount(0)
  await page.keyboard.press('Home')
  const pieces = page.locator('#board cg-board piece')
  await expect(pieces).toHaveCount(32)
  const artwork = await pieces.evaluateAll(async (nodes) => {
    const images = new Set(nodes.map((node) => getComputedStyle(node).backgroundImage))
    for (const source of images) {
      const image = new Image()
      image.src = source.slice(5, -2) // Chromium serializes these as url("...")
      await image.decode()
    }
    return images.size
  })
  expect(artwork).toBe(12)
  await snapshot('start')

  await move(5).click()
  await expect(page.locator('#opening')).toContainText('Italian Game')
  await expect(move(5).locator('.badge.Book')).toBeVisible()
  await expect(page.locator('#comment')).toContainText('Italian Game')
  // A book move only needs Next.
  await expect(page.locator('#best')).toBeHidden()
  await expect(page.locator('#review-advance')).toHaveClass(/wide/)

  // No automatic arrows. The comment describes the consequence only.
  await move(9).click()
  await expect(arrows).toHaveCount(0)
  await expect(page.locator('#comment')).toContainText('rook on h1')
  await snapshot('mid-game')

  // Best previews the earlier position with one green arrow and never plays it.
  await page.locator('#best').click()
  await expect(arrows).toHaveCount(1)
  await expect(page.locator('#verdict')).toContainText('White’s best move · Bxf7+')
  await expect(move(9)).toHaveAttribute('aria-current', 'step')
  await page.locator('#try-best').click()
  const trial = page.locator('.trial')
  await expect(trial.locator('[data-step="1"]')).toHaveAttribute('data-san', 'Bxf7+')
  await expect(trial.locator('[data-step="1"]')).toHaveAttribute('aria-current', 'step')
  // The branch sits directly under the move it starts from.
  await expect(page.locator('.pair').nth(3).locator('+ .trial')).toHaveCount(1)
  await expect(page.locator('#review-advance')).toContainText('Resume')
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', '18', { timeout: 30000 })
  await page.locator('#best').click()
  await expect(arrows).toHaveCount(1)
  await expect(page.locator('#verdict')).toContainText('Black’s best reply')
  await snapshot('variation')
  await page.keyboard.press('Escape')
  await expect(arrows).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(trial).toHaveCount(0)
  await expect(move(9)).toHaveAttribute('aria-current', 'step')

  // Explain draws amber arrows for the idea, and navigation clears them.
  await move(10).click()
  await page.locator('#local-explain').click()
  await expect(arrows).toHaveCount(2)
  await expect(page.locator('#comment')).toContainText('forks the rook on h1')
  await page.keyboard.press('ArrowRight')
  await expect(arrows).toHaveCount(0)

  await page.keyboard.press('End')
  for (const selector of ['#bar', '#evaluation']) {
    await expect(page.locator(selector)).toContainText('Checkmate, 0-1')
  }
  await expect(page.locator('.detail')).toContainText('Checkmate')
  await snapshot('end')
  // At depth 18, 3...Nd4 can land on either side of the opening loss limit
  // as the number of engine workers changes. Check the rule against this run.
  const trapMove = await page.evaluate(async () => {
    const key = 'review:' + new URL(location.href).searchParams.get('gameId')
    const cache = await (globalThis as any).chrome.storage.local.get(key)
    return (cache[key] as Review).plies[5]!
  })
  expect(trapMove.openingName).toContain('Blackburne')
  const loss = trapMove.winBefore - trapMove.winAfter
  expect(Number.isFinite(loss)).toBe(true)
  const expected = loss <= DROP_LIMITS.inaccuracy ? 'Book' : 'Mistake'
  expect(trapMove.displayGrade).toBe(expected)
  await expect(move(6)).toHaveAttribute('data-label', expected)
  await expect(move(7)).toHaveAttribute('data-label', /Mistake|Blunder/)
  await expect(move(8)).toHaveAttribute('data-label', 'Great')
  await expect(move(9)).toHaveAttribute('data-label', 'Blunder')
  await expect(move(9)).toHaveAttribute('data-best', 'Bxf7+')
  await expect(move(14)).toHaveAttribute('data-label', 'Best')
  await page.locator('#chart').click()
  await expect(move(7)).toHaveAttribute('aria-current', 'step')
  await page.keyboard.press('ArrowLeft')
  await expect(move(6)).toHaveAttribute('aria-current', 'step')
  await page.locator('#flip').click()
  await expect(page.locator('#board')).toHaveClass(/orientation-black/)

  // Back returns to the summary without restarting the analysis.
  await page.locator('#back-summary').click()
  await expect(panel).toHaveClass(/overview/)
  await expect(page.locator('#status')).toHaveText('Analysis complete')
  await page.locator('#start-review').click()
  await expect(move(6)).toHaveAttribute('aria-current', 'step')

  await page.locator('#practice').click()
  const exercise = page.locator('#exercise')
  await expect(exercise.locator('line')).toHaveCount(0)
  await expect(page.locator('dialog')).not.toContainText('Nxd4')
  const box = (await exercise.boundingBox())!
  const drag = async (a: number, b: number, x: number, y: number) => {
    await page.mouse.move(box.x + (box.width * (a + 0.5)) / 8, box.y + (box.height * (b + 0.5)) / 8)
    await page.mouse.down()
    await page.mouse.move(box.x + (box.width * (x + 0.5)) / 8, box.y + (box.height * (y + 0.5)) / 8, {
      steps: 12,
    })
    await page.mouse.up()
  }
  await drag(5, 5, 4, 3) // Nxe5
  await expect(page.locator('#feedback')).toContainText('Best move was Nxd4', { timeout: 45000 })
  await page.locator('#retry-move').click()
  await drag(5, 5, 3, 4)
  await expect(page.locator('#feedback')).toContainText('Correct!')
  await page.locator('#advance').click()
  await drag(2, 4, 5, 1)
  await expect(page.locator('#score')).toContainText('1 / 2')
  await page.locator('#advance').click()
  await expect(page.locator('#turn')).toHaveText('Practice complete')
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.goto(root + '/trends.html')
  await expect(page.locator('#caption')).toContainText('1 reviewed game')
  await expect(page.locator('#classes')).toContainText('Blitz')
  await expect(page.locator('#phases')).toContainText('Opening')
  await expect(page.locator('#types meter').first()).toHaveAttribute('value', '1')
  await page.screenshot({ path: 'docs/screenshots/trends.png' })
})

test('a cached review opens on the summary with Start Review ready', async ({ page, root }) => {
  let workers = 0
  page.on('worker', () => workers++)
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0')
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption('12')
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 60000 })
  workers = 0
  await page.reload()
  await expect(page.locator('#status')).toHaveText('Cached review')
  await expect(page.locator('.insights')).toHaveClass(/overview/)
  await expect(page.locator('#start-review')).toBeEnabled()
  await expect(page.locator('#count-Blunder b').nth(1)).not.toHaveText('–')
  expect(workers).toBe(0)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-ply="1"]')).toHaveAttribute('aria-current', 'step')
})
