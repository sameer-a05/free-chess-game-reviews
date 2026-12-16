import { test, expect } from './extension'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { DEPTH_STANDARD } from '../../src/lib/config'

// C1: the test profile blocks all external traffic, so the Lichess cloud is
// simulated: the opening is known, then the cloud misses.
const trap = readFileSync('tests/fixtures/blackburne.pgn', 'utf8')
const KNOWN = 6
const CLOUD_DEPTH = 40

function openingAnswers() {
  const game = new Chess()
  game.loadPgn(trap)
  const replay = new Chess()
  const answers = new Map<string, number>()
  game.history({ verbose: true }).forEach((move, i) => {
    if (i < KNOWN) answers.set(replay.fen(), i)
    replay.move(move.san)
  })
  return { answers, moves: game.history({ verbose: true }) }
}

test('cloud evaluations fill the opening one request at a time and stop at the first miss', async ({
  page,
  context,
  root,
}) => {
  const { answers, moves } = openingAnswers()
  const requests: number[] = []
  let inFlight = 0
  let concurrent = 0
  await context.route('https://lichess.org/api/cloud-eval**', async (route) => {
    const url = new URL(route.request().url())
    concurrent = Math.max(concurrent, ++inFlight)
    const index = answers.get(url.searchParams.get('fen')!)
    requests.push(index ?? -1)
    expect(url.searchParams.get('multiPv')).toBe('2')
    await new Promise((r) => setTimeout(r, 10))
    inFlight--
    if (index === undefined) return route.fulfill({ status: 404, json: { error: 'Not found' } })
    // Best line is the move played, with a close runner-up (so: Best, not Great).
    const played = moves[index]!
    const lan = played.from + played.to
    const other = index % 2 ? 'a7a6' : 'a2a3'
    return route.fulfill({
      json: {
        fen: url.searchParams.get('fen'),
        depth: CLOUD_DEPTH,
        knodes: 1000,
        pvs: [
          { moves: lan, cp: 20 },
          { moves: other, cp: 5 },
        ],
      },
    })
  })
  const depths: number[] = []
  page.on('console', (m) => {
    if (m.text().startsWith('Stockfish position')) depths.push(Number(m.text().split(' ').pop()))
  })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 150000 })
  // Never a burst: one request in flight, front to back, nothing after the miss.
  expect(concurrent).toBe(1)
  expect(requests).toEqual([0, 1, 2, 3, 4, 5, -1])
  expect(depths).toEqual([
    ...Array(KNOWN).fill(CLOUD_DEPTH),
    ...Array(14 - KNOWN).fill(DEPTH_STANDARD),
    0,
  ])
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', String(CLOUD_DEPTH))
  await page.waitForTimeout(300)
  expect(requests).toHaveLength(KNOWN + 1)
  // A cache hit starts no worker and asks Lichess nothing.
  let workers = 0
  page.on('worker', () => void workers++)
  await page.reload()
  await expect(page.locator('#status')).toHaveText('Cached review')
  await expect(page.locator('#evaluation')).toHaveAttribute('data-depth', String(CLOUD_DEPTH))
  expect(workers).toBe(0)
  expect(requests).toHaveLength(KNOWN + 1)
})

test('offline, the cloud fails once and the review runs fully local without an error', async ({
  page,
  context,
  root,
}) => {
  let requests = 0
  await context.route('https://lichess.org/api/cloud-eval**', (route) => {
    requests++
    return route.abort('internetdisconnected')
  })
  const depths: number[] = []
  page.on('console', (m) => {
    if (m.text().startsWith('Stockfish position')) depths.push(Number(m.text().split(' ').pop()))
  })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 150000 })
  expect(requests).toBe(1)
  expect(depths).toEqual([...Array(14).fill(DEPTH_STANDARD), 0])
  await expect(page.locator('[role=alert]:visible')).toHaveCount(0)
})

test('with cloud evaluations off, no request leaves for Lichess', async ({ page, context, root }) => {
  let requests = 0
  await context.route('https://lichess.org/**', (route) => {
    requests++
    return route.abort()
  })
  await page.goto(root + '/popup.html')
  const toggle = page.locator('#cloud-eval')
  await expect(toggle).toBeChecked()
  await page.locator('#settings summary').click()
  await toggle.uncheck()
  await expect(page.locator('#cloudNotice')).toHaveText('Saved for new reviews.')
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(trap)
  await page.locator('#paste button').click()
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 150000 })
  expect(requests).toBe(0)
})
