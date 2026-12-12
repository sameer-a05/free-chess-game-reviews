import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
test('Lichess public export waits until completion and opens the correct review', async ({
  context,
  page,
}) => {
  const meta = JSON.parse(readFileSync('tests/fixtures/lichess-meta.json', 'utf8'))
  let finished = false,
    moves = 0
  await context.route('https://lichess.org/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/q7ZvsdUF/black')
      return route.fulfill({ contentType: 'text/html', body: '<body>Game</body>' })
    if (url.pathname !== '/game/export/q7ZvsdUF') return route.abort()
    if (url.searchParams.get('moves') === 'false')
      return route.fulfill({ json: finished ? meta : { ...meta, status: 'started' } })
    moves++
    return route.fulfill({ body: readFileSync('tests/fixtures/lichess.pgn', 'utf8') })
  })
  await page.goto('https://lichess.org/q7ZvsdUF/black')
  const opened = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Free Review' }).click()
  const tab = await opened
  await expect(tab.getByRole('alert')).toContainText('Only finished')
  expect(moves).toBe(0)
  expect(tab.workers()).toHaveLength(0)
  finished = true
  await tab.locator('#retry').click()
  await expect(tab.locator('#White strong')).toHaveText('Lance5500')
  await expect(tab.locator('#Black strong')).toHaveText('TryingHard87')
  await expect(tab.locator('.moves button')).toHaveCount(125)
  await expect(tab.locator('#source')).toHaveAttribute('href', 'https://lichess.org/q7ZvsdUF')
  expect(moves).toBe(1)
})
