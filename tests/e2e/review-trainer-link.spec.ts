// Review page link to the Opening Trainer (plan 6.2, lead). Uses the bundled Alapin pack.
import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { test, expect } from './extension'

const alapin = existsSync('src/trainer/repertoires/alapin.json')
const pgn = (white: string) => `[Event "Test"]
[White "${white}"]
[Black "Opponent"]
[Result "1-0"]

1. e4 c5 2. c3 d5 3. exd5 Qxd5 4. Nf3 Nc6 5. d4 Bg4 6. Be2 e6 7. O-O Nf6 8. h3 Bh5 1-0`

test('a game that left the Alapin shows one summary line that opens the drill there', async ({ page, root, context }) => {
  test.skip(!alapin, 'needs the bundled Alapin pack')
  const pack = JSON.parse(readFileSync('src/trainer/repertoires/alapin.json', 'utf8'))
  const path = ['e2e4', 'c7c5', 'c2c3', 'd7d5', 'e4d5', 'd8d5']
  const board = new Chess()
  for (const uci of path) board.move(uci)
  const key = board.fen().split(' ').slice(0, 4).join(' ')
  const expected = pack.nodes[key].moves.find((m: { inactive?: boolean }) => !m.inactive)
  expect(expected.san).toBe('d4')

  await page.goto(root + '/review.html')
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ username: 'Tester' }))
  await page.locator('#pgn').fill(pgn('Tester'))
  await page.locator('#paste button').click()

  const line = page.locator('.start-footer .trainer-link')
  await expect(line).toContainText(`${pack.name}. You left your repertoire on move 4 (played 4.Nf3, your line is 4.d4).`)
  const link = line.getByRole('link', { name: 'Practice this line' })
  const href = (await link.getAttribute('href'))!
  const url = new URL(href)
  expect(url.pathname).toBe('/trainer.html')
  expect(url.searchParams.get('pack')).toBe('alapin')
  expect(url.searchParams.get('path')).toBe(path.join('.'))
  expect(url.searchParams.get('mode')).toBe('drill')
  // The summary still fits the 1280 x 800 window.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(800)

  // All ten grade rows stay in view next to the link, down to Blunder.
  for (const [width, height] of [[1280, 720], [1366, 768], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height })
    const hidden = await page.locator('.grade-rows').evaluate((rows) => {
      let box: HTMLElement | null = rows as HTMLElement
      while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement
      return box && box !== document.body && box !== document.documentElement ? box.scrollHeight - box.clientHeight : 0
    })
    expect(hidden, `${width}x${height}`).toBeLessThanOrEqual(0)
  }
  await page.setViewportSize({ width: 1280, height: 800 })

  const [trainer] = await Promise.all([context.waitForEvent('page'), link.click()])
  await trainer.waitForLoadState()
  const session = trainer.locator('.session')
  await expect(session).toHaveAttribute('data-mode', 'drill')
  await expect(session).toHaveAttribute('data-state', 'owner')
  await expect(session).toHaveAttribute('data-fen', new RegExp('^' + key.replace(/[/]/g, '\\/').replace(/ /g, ' ')))
})

test('no line when the game used no repertoire or the player is not in it', async ({ page, root }) => {
  test.skip(!alapin, 'needs the bundled Alapin pack')
  await page.goto(root + '/review.html')
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ username: 'Someone else' }))
  const scripts: string[] = []
  page.on('request', (r) => scripts.push(r.url()))
  await page.locator('#pgn').fill(pgn('Tester'))
  await page.locator('#paste button').click()
  await expect(page.locator('#start-review')).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.locator('.trainer-link')).toHaveCount(0)
  // The packs are not loaded for a game that cannot match.
  expect(scripts.some((url) => /review-link-/.test(url))).toBe(true)
  expect(scripts.filter((url) => /\/(packs|lib)-[^/]*\.js/.test(url))).toEqual([])
})
