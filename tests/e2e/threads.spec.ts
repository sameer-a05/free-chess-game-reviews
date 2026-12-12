import { test, expect } from './extension'
import { ENGINE_THREADS, DEPTH_STANDARD } from '../../src/lib/config'
test('optional threaded WASM search reaches the configured depth under MV3 isolation', async ({
  root,
  page,
}) => {
  const workers: string[] = [],
    messages: string[] = []
  page.on('worker', (worker) => workers.push(worker.url()))
  page.on('console', (msg) => messages.push(msg.text()))
  await page.goto(root + '/popup.html')
  await page.locator('#settings summary').click()
  await expect(page.locator('#threads')).not.toBeChecked()
  await page.locator('#threads').check()
  await expect(page.locator('#threadsNotice')).toContainText('Saved')
  await page.goto(root + '/review.html')
  expect(
    await page.evaluate(() => crossOriginIsolated && typeof SharedArrayBuffer !== 'undefined'),
  ).toBe(true)
  await page.locator('#pgn').fill('[SetUp "1"]\n[FEN "7k/5K2/6Q1/8/8/8/8/8 w - - 0 1"]\n\n1. Qg7# 1-0')
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 30000 })
  expect(workers.some((url) => url.endsWith('/stockfish-19-lite.js'))).toBe(true)
  expect(workers.some((url) => url.includes('lite-single'))).toBe(false)
  expect(messages).toContain('Stockfish ready with threads ' + ENGINE_THREADS)
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', String(DEPTH_STANDARD))
  await expect(page.locator('#evaluation')).toHaveText('#1')
})

test('a failed threaded worker restarts in single-threaded mode', async ({ root, page }) => {
  await page.goto(root + '/popup.html')
  await page.locator('#settings summary').click()
  await page.locator('#threads').check()
  await expect(page.locator('#threadsNotice')).toContainText('Saved')
  await page.goto(root + '/review.html')
  const workers: string[] = []
  page.on('worker', (worker) => workers.push(worker.url()))
  await page.evaluate(() => {
    const RealWorker = Worker
    window.Worker = class extends RealWorker {
      constructor(url: string | URL, opts?: WorkerOptions) {
        if (String(url).endsWith('stockfish-19-lite.js')) throw new Error('Threading unavailable')
        super(url, opts)
      }
    }
  })
  await page.locator('#pgn').fill('[SetUp "1"]\n[FEN "7k/5K2/6Q1/8/8/8/8/8 w - - 0 1"]\n\n1. Qg7# 1-0')
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 30000 })
  expect(workers.some((url) => url.endsWith('stockfish-19-lite-single.js'))).toBe(true)
})
