import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
const archive = readFileSync('tests/fixtures/archive-sample.json', 'utf8')
test('validate and persist username, render a real finished game', async ({ context, page, root }) => {
  await context.route('https://api.chess.com/pub/player/hikaru**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: route.request().url().includes('/games/') ? archive : JSON.stringify({ username: 'hikaru' }),
    }),
  )
  await page.goto(root + '/popup.html')
  await page.locator('#username').fill('Hikaru')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('#validation')).toContainText('✓')
  await page.goto(root + '/review.html?gameId=100122095751&type=live')
  for (const text of ['Hikaru', 'Goi_Manne', '1-0'])
    await expect(page.locator('body')).toContainText(text)
  // The move list shows figurines. Full SAN stays in data and accessible names.
  for (const san of ['Nxf7', 'Bxf7#']) await expect(page.locator(`[data-san="${san}"]`)).toHaveCount(1)
})
test('missing game can retry, change player and use a finished PGN', async ({ page, root, context }) => {
  let calls = 0
  await context.route('https://api.chess.com/**', (route) => {
    calls++
    return route.fulfill({ json: { games: [] } })
  })
  await page.goto(root + '/review.html?gameId=9876')
  await page.locator('#player').fill('guest')
  await page.locator('#other button').click()
  await expect(page.getByRole('alert')).toContainText('Game not found yet')
  expect(calls).toBe(2)
  await page.locator('#retry').click()
  await expect(page.locator('#paste')).toBeVisible()
  await page.locator('#pgn').fill('1. e4 e5 2. Nf3 *')
  await page.locator('#paste button').click()
  await expect(page.getByRole('alert')).not.toBeEmpty()
  await page.locator('#pgn').fill('1. f3 e5 2. g4 Qh4# 0-1')
  await page.locator('#paste button').click()
  await expect(page.locator('[data-san="Qh4#"]')).toHaveCount(1)
})
