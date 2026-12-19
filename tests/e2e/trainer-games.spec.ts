// Repertoire report on the trainer home, with intercepted public archives.
// Assertions rely only on facts every Alapin pack has (1.e4 c5 2.c3) and on 1...e6
// and 2...a5 not being covered. The players and games are invented.
import { existsSync } from 'node:fs'
import { test, expect } from './extension'
import { OWNER, chesscomGame, lichessRecord, ndjson } from '../trainer/games-fixtures'

// TRAINER_GAMES_PAGE lets a local harness page stand in during isolated development.
const PAGE = process.env.TRAINER_GAMES_PAGE ?? '/trainer.html'
test.skip(!existsSync('.output/chrome-mv3' + PAGE), 'The trainer page is not built.')

const name = OWNER.toLowerCase()
const chesscom = [
  chesscomGame(301, 'e4 c5 Nf3 d6 d4', 'w'),
  chesscomGame(302, 'e4 e6 d4 d5', 'w'),
  chesscomGame(303, 'e4 c5 c3 a5 d4', 'w'),
]
const lichess = [lichessRecord('abcdefgh', 'e4 c5 Nf3 e6', 'w')]

test('reads archives only on request, adds up and makes departures due once', async ({ context, page, root }) => {
  const requests: string[] = []
  await context.route(/^https:\/\/(api\.chess\.com|lichess\.org)\//, (route) => {
    const url = route.request().url()
    requests.push(url)
    if (url.startsWith(`https://api.chess.com/pub/player/${name}/games/`)) {
      const current = url.endsWith(new Date().toISOString().slice(0, 7).replace('-', '/'))
      const games = current ? chesscom.map((g) => ({ ...g, end_time: Math.floor(Date.now() / 1000) - 600 + (g.end_time % 100) })) : []
      return route.fulfill({ json: { games } })
    }
    if (url.startsWith(`https://lichess.org/api/games/user/${name}?`))
      return route.fulfill({ contentType: 'application/x-ndjson', body: ndjson(lichess) })
    return route.fulfill({ status: 404, body: '' })
  })

  // The UI's test fixture (an Alapin sample) stands in when no pack is built.
  await page.goto(root + PAGE)
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ 'trainer.fixture.v1': true }))
  await page.reload()
  const report = page.locator('.games-report')
  const check = report.getByRole('button', { name: 'Check recent games' })
  await expect(report).toContainText('Save your Chess.com username')
  await expect(check).toBeDisabled()

  await page.evaluate((username) => (globalThis as any).chrome.storage.local.set({ username }), OWNER)
  await page.reload()
  await expect(check).toBeEnabled()
  await expect(report).toContainText('when you press the button')
  expect(requests).toEqual([])

  await check.click()
  await expect(report.getByRole('status').first()).toContainText('Checked 3 games')
  expect(requests.every((url) => url.startsWith(`https://api.chess.com/pub/player/${name}/games/`))).toBe(true)
  await expect(report.locator('.gr-summary')).toContainText('White: ')

  await report.getByText('Detailed report').click()
  for (const row of await report.locator('.gr-coverage tbody tr').all()) {
    const cells = (await row.locator('td').allTextContents()).map((t) => parseInt(t, 10))
    expect(cells[1]! + cells[2]! + cells[3]!).toBe(cells[0])
  }
  await expect(report.locator('.gr-coverage tr[data-color="w"] td').first()).toHaveText('3')
  await expect(report.locator('li[data-kind="gap"]')).toContainText(['1.e4 e6'])
  await expect(report.locator('li[data-kind="opponent"]')).toContainText(['2...a5'])
  const owner = report.locator('li[data-kind="owner"]')
  await expect(owner).toHaveCount(1)
  await expect(owner).toContainText('you played 2.Nf3; your line is 2.c3')

  const history = async () =>
    (await page.evaluate(() => (globalThis as any).chrome.storage.local.get('trainer.history.v1')))['trainer.history.v1'] as {
      seen: string[]
      cards: Record<string, { uci: string; due: number }>
    }
  const first = await history()
  expect(first.seen).toEqual(['chesscom:301'])
  expect(Object.values(first.cards).filter((c) => c.uci === 'c2c3' && c.due <= Date.now())).toHaveLength(1)

  // The snapshot survives a reload without any archive traffic.
  const before = requests.length
  await page.reload()
  await expect(report.locator('.gr-summary')).toContainText('White: ')
  expect(requests).toHaveLength(before)

  // An optional Lichess account joins the next refresh; the due card is not duplicated.
  await report.getByText('Detailed report').click()
  await report.getByLabel('Lichess username (optional)').fill(OWNER)
  await report.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(report.getByRole('status').first()).toContainText('Lichess username saved')
  await check.click()
  await expect(report.getByRole('status').first()).toContainText('Checked 4 games')
  expect(requests.some((url) => url.startsWith(`https://lichess.org/api/games/user/${name}?`))).toBe(true)
  const second = await history()
  expect(second.seen).toEqual(['chesscom:301', 'lichess:abcdefgh'])
  expect(Object.keys(second.cards)).toEqual(Object.keys(first.cards))

  // The detailed report stays open across the refresh.
  await report.locator('li[data-kind="owner"]').first().getByRole('button', { name: 'Drill' }).click()
  await expect.poll(() => page.url()).toMatch(/[?&]path=e2e4\.c7c5(&|$)/)
  expect(page.url()).toMatch(/[?&]mode=drill(&|$)/)
})
