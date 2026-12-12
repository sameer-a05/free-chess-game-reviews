import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
import { DEPTH_QUICK, DEPTH_STANDARD } from '../../src/lib/config'

test('popup PGN, depth selection and instant reload without worker', async ({ page, context, root }) => {
  await page.goto(root + '/popup.html')
  await page.locator('#app').screenshot({ path: 'docs/screenshots/popup.png' })
  const input = page.locator('#pgn')
  await input.fill('1. e4 *')
  await page.locator('#paste button').click()
  await expect(page.locator('#pasteError')).toContainText('finished')
  await input.fill('[SetUp "1"]\n[FEN "7k/5K2/6Q1/8/8/8/8/8 w - - 0 1"]\n\n1. Qg7# 1-0')
  const opened = context.waitForEvent('page')
  await page.locator('#paste button').click()
  const tab = await opened
  await expect(tab.locator('#status')).toHaveText('Analysis complete', { timeout: 30000 })
  await expect(tab).toHaveURL(/\/review\.html\?gameId=pgn-[a-f0-9]{64}$/)
  await expect(tab.locator('#evaluation')).toHaveAttribute('data-depth', String(DEPTH_STANDARD))
  await tab.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(tab.locator('#evaluation')).toHaveAttribute('data-depth', String(DEPTH_QUICK))
  await expect(tab.locator('#status')).toHaveText('Analysis complete')
  let workers = 0
  tab.on('worker', () => {
    workers++
  })
  await tab.reload()
  await expect(tab.locator('#status')).toHaveText('Cached review')
  await expect(tab.locator('#depth')).toHaveValue(String(DEPTH_QUICK))
  expect(workers).toBe(0)
})

test('review last game sends one monthly request and uses the highest end_time', async ({
  page,
  root,
  context,
}) => {
  const archive = readFileSync('tests/fixtures/archive-sample.json', 'utf8')
  let requests = 0
  await context.route('https://api.chess.com/**', (route) => {
    if (route.request().url().includes('/games/')) {
      requests++
      return route.fulfill({ contentType: 'application/json', body: archive })
    }
    return route.fulfill({ json: { username: 'hikaru' } })
  })
  await page.goto(root + '/popup.html')
  await page.locator('#username').fill('Hikaru')
  const opened = context.waitForEvent('page')
  await page.locator('#last').click()
  const tab = await opened
  await expect(tab.locator('#Black strong')).toHaveText('Jospem')
  await expect(tab).toHaveURL(/gameId=100122731971$/)
  expect(requests).toBe(1)
})

test('popup opens trends with a clear empty state', async ({ page, root, context }) => {
  await page.goto(root + '/popup.html')
  const opened = context.waitForEvent('page')
  await page.locator('.trends-link').click()
  const tab = await opened
  await expect(tab.locator('#caption')).toContainText('Review a finished game')
})
