import { readFileSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import { test, expect } from './extension'
import type { ArchiveGame } from '../../src/lib/chesscom-api'

const archive = JSON.parse(readFileSync('tests/fixtures/archive-sample.json', 'utf8'))
  .games as ArchiveGame[]
const record = archive[1]!
const url = 'https://www.chess.com/game/live/100122095751'
const now = () => Math.floor(Date.now() / 1000)

async function setup(context: BrowserContext, page: Page, root: string) {
  const calls: string[] = []
  let games: ArchiveGame[] = []
  await context.route('https://www.chess.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body>Playing online</body>' }),
  )
  await context.route('https://api.chess.com/**', (route) => {
    if (!route.request().url().includes('/games/'))
      return route.fulfill({ json: { username: 'Hikaru' } })
    calls.push(route.request().url())
    return route.fulfill({ json: { games } })
  })
  await page.goto(root + '/popup.html')
  await expect(page.locator('#auto-review')).toBeChecked()
  await page.locator('#username').fill('Hikaru')
  await page.locator('#save').click()
  await expect(page.locator('#validation')).toContainText('✓')
  return {
    calls,
    publish: (archive: ArchiveGame[]) => {
      games = archive
    },
  }
}

test('saved player gets one background review of this finished game with no click or PGN', async ({
  context,
  page,
  root,
}) => {
  const { calls, publish } = await setup(context, page, root)
  publish([
    { ...record, end_time: now() },
    { ...archive[2]!, end_time: now() },
  ])
  const opened = context.waitForEvent('page', { timeout: 12000 })
  await page.goto(url)
  const review = await opened
  await expect(review.locator('#White strong')).toHaveText('Hikaru')
  await expect(review.locator('#Black strong')).toHaveText('Goi_Manne')
  await expect(review).toHaveURL(root + '/review.html?gameId=100122095751')
  await expect(page.getByRole('button', { name: 'Free Review' })).toBeVisible()
  expect(
    await review.evaluate(async () => (await (globalThis as any).chrome.tabs.getCurrent())?.active),
  ).toBe(false)
  expect(calls).toHaveLength(1)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Free Review' })).toBeVisible()
  await expect(review.locator('#evaluation')).toHaveAttribute('data-depth', '18', { timeout: 60000 })
  expect(context.pages().filter((t) => t.url().startsWith(root + '/review.html'))).toHaveLength(1)
  expect(calls).toHaveLength(1)
  await page.getByRole('button', { name: 'Free Review' }).click()
  await expect
    .poll(() =>
      review.evaluate(async () => (await (globalThis as any).chrome.tabs.getCurrent())?.active),
    )
    .toBe(true)
  expect(context.pages().filter((t) => t.url().startsWith(root + '/review.html'))).toHaveLength(1)
})

test('an archive delay on Play Online survives leaving the site, without analyzing an unfinished game', async ({
  context,
  page,
  root,
}) => {
  const { calls, publish } = await setup(context, page, root)
  publish([
    { ...record, end_time: now() - 3600 },
    { ...archive[2]!, end_time: 0 },
  ])
  await page.goto('https://www.chess.com/play/online')
  await expect.poll(() => calls.length).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Free Review' })).toHaveCount(0)
  const second = await context.newPage()
  await second.goto('https://www.chess.com/play/online')
  await page.goto('about:blank')
  await second.close()
  expect(context.pages().some((p) => p.url().includes('review.html'))).toBe(false)
  const done = now()
  publish([
    { ...record, end_time: done },
    { ...archive[2]!, end_time: done, pgn: '1. e4 *' },
    { ...archive[0]!, end_time: done, url: 'https://www.chess.com/game/daily/44' },
  ])
  const review = await context.waitForEvent('page', { timeout: 75000 })
  await expect(review.locator('#Black strong')).toHaveText('Goi_Manne')
  await expect(review).toHaveURL(root + '/review.html?gameId=100122095751')
  expect(context.pages().filter((t) => t.url().startsWith(root + '/review.html'))).toHaveLength(1)
  expect(calls.length).toBeGreaterThanOrEqual(2)
})

test('turning auto-review off stops automatic lookups and preserves the one-click button', async ({
  page,
  root,
  context,
}) => {
  const { calls } = await setup(context, page, root)
  await page.locator('#auto-review').uncheck()
  await expect(page.locator('#auto-review')).toBeEnabled()
  await page.reload()
  await expect(page.locator('#auto-review')).not.toBeChecked()
  await page.goto(url)
  const button = page.getByRole('button', { name: 'Free Review' })
  await expect(button).toBeVisible()
  expect(calls).toHaveLength(0)
  // Newly created extension tabs can bypass Chromium's context-level route
  // even after attaching. Hold the archive lock while installing the monthly
  // fixture in this tab. Leave automatic lookups on the original context route.
  const worker = context.serviceWorkers()[0]!
  const unlock = await worker.evaluateHandle(async () => {
    const acquired = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    void navigator.locks.request('chesscom-pubapi', () => {
      acquired.resolve()
      return release.promise
    }).catch(acquired.reject)
    await acquired.promise
    return () => release.resolve()
  })
  const [review] = await Promise.all([context.waitForEvent('page'), button.click()])
  await expect(review.getByText('Fetching game…')).toBeVisible()
  const requested = await review.evaluateHandle((game) => {
    const urls: string[] = []
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (!url.startsWith('https://api.chess.com/')) return original(input, init)
      urls.push(url)
      return Promise.resolve(Response.json({ games: [game] }))
    }
    return urls
  }, { ...record, end_time: now() })
  await unlock.evaluate((release) => release())
  await unlock.dispose()
  await expect(review).toHaveURL(root + '/review.html?gameId=100122095751')
  await expect(review.locator('#Black strong')).toHaveText('Goi_Manne')
  expect(await requested.jsonValue()).toEqual([
    expect.stringMatching(/^https:\/\/api\.chess\.com\/pub\/player\/hikaru\/games\/\d{4}\/\d{2}$/),
  ])
  expect(calls).toHaveLength(0)
})

test('disabling auto-review while the archive is responding prevents a tab from opening', async ({
  context,
  page,
  root,
}) => {
  const { publish } = await setup(context, page, root)
  publish([{ ...record, end_time: now() }])
  const pending = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await context.route('https://api.chess.com/**/games/**', async (route) => {
    pending.resolve()
    await release.promise
    await route.fallback()
  })
  const game = await context.newPage()
  await game.goto(url)
  await pending.promise
  await page.locator('#auto-review').uncheck()
  await expect(page.locator('#auto-review')).toBeEnabled()
  release.resolve()
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await (globalThis as any).chrome.storage.session.get('autoState')).autoState,
      ),
    )
    .toBeUndefined()
  expect(context.pages().some((p) => p.url().includes('review.html'))).toBe(false)
})

test('a manual click during a pending archive check focuses its one automatic tab', async ({
  context,
  page,
  root,
}) => {
  const { calls, publish } = await setup(context, page, root)
  publish([{ ...record, end_time: now() }])
  const pending = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await context.route('https://api.chess.com/**/games/**', async (route) => {
    pending.resolve()
    await release.promise
    await route.fallback()
  })
  await page.goto(url)
  await pending.promise
  const opening = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Free Review' }).click()
  release.resolve()
  const review = await opening
  await expect(review.locator('#Black strong')).toHaveText('Goi_Manne')
  await expect
    .poll(() =>
      review.evaluate(async () => (await (globalThis as any).chrome.tabs.getCurrent())?.active),
    )
    .toBe(true)
  expect(context.pages().filter((t) => t.url().startsWith(root + '/review.html'))).toHaveLength(1)
  expect(calls).toHaveLength(1)
})

test('saving a username immediately starts checks on an already open Play Online tab', async ({
  context,
  page,
  root,
}) => {
  const lobby = await context.newPage()
  await context.route('https://www.chess.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body>Lobby</body>' }),
  )
  await lobby.goto('https://www.chess.com/play/online')
  const { calls } = await setup(context, page, root)
  await expect.poll(() => calls.length, { timeout: 5000 }).toBeGreaterThan(0)
})
