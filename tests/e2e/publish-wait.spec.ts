import { readFileSync } from 'node:fs'
import { test, expect } from './extension'
import type { ArchiveGame } from '../../src/lib/chesscom-api'

// C3: Chess.com publishes a finished game to the public archive minutes after
// it ends. A Free Review click on a watched game page waits, with a visible
// elapsed time, and starts the review as soon as the archive has the game.
const archive = JSON.parse(readFileSync('tests/fixtures/archive-sample.json', 'utf8'))
  .games as ArchiveGame[]
const record = archive[1]!
const url = 'https://www.chess.com/game/live/100122095751'

test('Free Review right after a game waits for Chess.com to publish it, in one tab', async ({
  context,
  page,
  root,
}) => {
  test.setTimeout(120000)
  let games: ArchiveGame[] = []
  await context.route('https://www.chess.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body>Game over</body>' }),
  )
  await context.route('https://api.chess.com/**', (route) => {
    if (!route.request().url().includes('/games/'))
      return route.fulfill({ json: { username: 'Hikaru' } })
    return route.fulfill({ json: { games } })
  })
  await page.goto(root + '/popup.html')
  await page.locator('#username').fill('Hikaru')
  await page.locator('#save').click()
  await expect(page.locator('#validation')).toContainText('✓')

  await page.goto(url)
  const opened = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Free Review' }).click()
  const review = await opened
  await expect(review.locator('.recovery p')).toContainText(
    /Waiting for Chess\.com to publish the game · \d:\d\d/,
    { timeout: 15000 },
  )
  games = [{ ...record, end_time: Math.floor(Date.now() / 1000) }]
  await expect(review.locator('#White strong')).toHaveText('Hikaru', { timeout: 40000 })
  await expect(review).toHaveURL(root + '/review.html?gameId=100122095751')
  // The background check sees this tab and does not open a second one.
  await page.waitForTimeout(2000)
  const reviews = context.pages().filter((p) => p.url().includes('/review.html'))
  expect(reviews).toHaveLength(1)
})
