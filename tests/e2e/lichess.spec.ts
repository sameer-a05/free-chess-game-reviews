import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
test('Lichess public export waits until completion and opens the correct review', async ({
  context,
  page,
}) => {
  const meta = JSON.parse(readFileSync('tests/fixtures/lichess-meta.json', 'utf8'))
  let checks = 0,
    finished = false,
    moves = 0
  await context.route('https://lichess.org/**', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/q7ZvsdUF/black')
      return route.fulfill({ contentType: 'text/html', body: '<body>Game</body>' })
    if (url.pathname !== '/game/export/q7ZvsdUF') return route.abort()
    if (url.searchParams.get('moves') === 'false') {
      checks++
      return route.fulfill({ json: finished ? meta : { ...meta, status: 'started' } })
    }
    moves++
    return route.fulfill({ body: readFileSync('tests/fixtures/lichess.pgn', 'utf8') })
  })
  await page.goto('https://lichess.org/q7ZvsdUF/black')
  const opened = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Free Review' }).click()
  const tab = await opened
  await expect(tab).toHaveURL(/review\.html\?gameId=li-q7ZvsdUF&type=lichess/)
  await expect(tab.getByRole('alert')).toBeVisible()
  // If Chromium started the request before route interception, the network was
  // blocked. Replay once in the attached tab and require the fixture response.
  if (checks === 0) await tab.reload()
  await expect(tab.getByRole('alert')).toContainText('Only finished')
  expect(checks).toBe(1)
  expect(moves).toBe(0)
  expect(tab.workers()).toHaveLength(0)
  finished = true
  await tab.locator('#retry').click()
  await expect(tab.locator('#White strong')).toHaveText('Lance5500')
  await expect(tab.locator('#Black strong')).toHaveText('TryingHard87')
  await expect(tab.locator('.moves button')).toHaveCount(125)
  await expect(tab.locator('#source')).toHaveAttribute('href', 'https://lichess.org/q7ZvsdUF')
  expect(checks).toBe(2)
  expect(moves).toBe(1)
})
