import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
import { DEPTH_STANDARD } from '../../src/lib/config'
const trap = readFileSync('tests/fixtures/blackburne.pgn', 'utf8')
test('Blackburne trap reaches depth on every search and skips final mate', async ({ page, root }) => {
  const depths: number[] = []
  page.on('console', (m) => {
    if (m.text().startsWith('Stockfish position')) depths.push(Number(m.text().split(' ').pop()))
  })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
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
  await snapshot('start')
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
  await move(5).click()
  await expect(page.locator('#opening')).toContainText('Book · C50 · Italian Game')
  await expect(move(5).locator('.book')).toBeVisible()
  await move(9).click()
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(2)
  await expect(page.locator('#comment')).toContainText('the queen attacks the rook on h1')
  await snapshot('mid-game')
  await page.locator('#retry-ply').click()
  await expect(page.locator('#variation [data-step="0"]')).toHaveAttribute('aria-current', 'step')
  await expect(page.locator('#play-reply')).toContainText('Bxf7+')
  await page.locator('#return-game').click()
  await expect(move(9)).toHaveAttribute('aria-current', 'step')
  await page.locator('#try-best').click()
  await expect(page.locator('#variation [data-step="1"]')).toContainText('Bxf7+')
  await expect(page.locator('#play-reply')).toBeEnabled({ timeout: 30000 })
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', '18', { timeout: 30000 })
  await snapshot('variation')
  await page.keyboard.press('Escape')
  await expect(page.locator('#variation')).toBeHidden()
  await expect(move(9)).toHaveAttribute('aria-current', 'step')
  await page.keyboard.press('End')
  for (const selector of ['#bar', '.detail', '#evaluation'])
    await expect(page.locator(selector)).toContainText('Checkmate, 0-1')
  await snapshot('end')
  await expect(move(6)).toHaveAttribute('data-label', /Inaccuracy|Mistake|Blunder/)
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
  await page.locator('.controls label').click()
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(1)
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
