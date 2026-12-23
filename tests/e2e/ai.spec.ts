import { test, expect } from './extension'
import { AI_ORIGIN } from '../../src/lib/config'

test('explanations require an explicit key, host grant and click, and render untrusted text safely', async ({
  page,
  root,
  context,
}) => {
  let requests = 0
  await context.route('https://api.openai.com/**', (route) => {
    requests++
    return route.fulfill({
      json: { output: [{ content: [{ type: 'output_text', text: '<em>Checkmate.</em>' }] }] },
    })
  })
  await page.goto(root + '/popup.html')
  const review = await context.newPage()
  await review.goto(root + '/review.html')
  await review.locator('#pgn').fill('[SetUp "1"]\n[FEN "7k/5K2/6Q1/8/8/8/8/8 w - - 0 1"]\n\n1. Qg7# 1-0')
  await review.locator('#paste button').click()
  await expect(review.locator('#status')).toHaveText('Analysis complete', { timeout: 30000 })
  // Start Review opens on the first (and here, last) move.
  await review.locator('#start-review').click()
  await review.locator('#analysis summary').click()
  await expect(review.locator('#explain')).toBeHidden()
  // Simulate the browser grant UI. Never call a real provider or use a real key.
  await page.locator('#settings summary').click()
  await expect(page.locator('#keyNotice')).toContainText('Explain with OpenAI')
  await expect(page.locator('#keyNotice')).toContainText('works offline')
  await page.locator('#apiKey').fill('testing-only')
  await page.evaluate(() => {
    Object.assign((globalThis as unknown as { chrome: { permissions: object } }).chrome.permissions, {
      request: async () => false,
    })
  })
  await page.locator('#saveKey').click()
  await expect(page.locator('#keyStatus')).toContainText('denied')
  await page.evaluate((origin) => {
    Object.assign((globalThis as unknown as { chrome: { permissions: object } }).chrome.permissions, {
      request: async (p: { origins: string[] }) => p.origins.length === 1 && p.origins[0] === origin,
      remove: async () => true,
      contains: async () => false,
    })
  }, AI_ORIGIN)
  await review.evaluate(() => {
    Object.assign((globalThis as unknown as { chrome: { permissions: object } }).chrome.permissions, {
      contains: async () => true,
    })
  })
  await page.locator('#saveKey').click()
  await expect(page.locator('#keyStatus')).toContainText('Key saved')
  await expect(review.locator('#explain')).toBeVisible()
  expect(requests).toBe(0)
  await review.locator('#explain').click()
  await expect(review.locator('dialog p')).toHaveText('<em>Checkmate.</em>')
  expect(requests).toBe(1)
  await review.keyboard.press('Escape')
  await page.locator('#removeKey').click()
  await expect(page.locator('#keyStatus')).toContainText('Key removed')
  await expect(review.locator('#explain')).toBeHidden()
})
