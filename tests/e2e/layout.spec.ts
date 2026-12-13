import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
const trap = readFileSync('tests/fixtures/blackburne.pgn', 'utf8')

// Desktop sizes must fit without scrolling. Narrow layouts stack and may scroll
// vertically, but never sideways.
const sizes = [
  { name: 'desktop-1080', width: 1920, height: 1080, fits: true },
  { name: 'portrait', width: 390, height: 844, fits: false },
  { name: 'landscape', width: 844, height: 390, fits: false },
]

test('summary and guided review at a large desktop, narrow portrait and landscape', async ({
  page,
  root,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption('12')
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
  for (const { name, width, height, fits } of sizes) {
    await page.setViewportSize({ width, height })
    if (!(await page.locator('.insights.overview').count()))
      await page.locator('#back-summary').click()
    for (const view of ['summary', 'review']) {
      if (view === 'review') {
        await page.locator('#start-review').click()
        await page.locator('[data-ply="9"]').click()
        await page.locator('#best').click()
      }
      await page.waitForTimeout(300)
      const [w, h] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ])
      expect(w, name + ' ' + view + ' width').toBe(width)
      if (fits) expect(h, name + ' ' + view + ' height').toBe(height)
      await page.screenshot({
        path: `docs/screenshots/${view}-${name}.png`,
        fullPage: !fits,
      })
    }
    await expect(page.locator('#start-review')).toBeHidden()
    await expect(page.locator('#review-advance')).toBeVisible()
  }
})
