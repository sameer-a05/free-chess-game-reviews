// T4: Play it out (plan 2.4). The real bundled Stockfish runs in the extension. The test
// records the UCI commands posted to engine workers to check the limited strength.
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { readFileSync } from 'node:fs'
import { test, expect } from './extension'
import { finishLine, firstPack, openTrainer, play, session, shot } from './trainer-helpers'

// LEVELS from src/trainer/play.ts (that module needs the extension runtime, so read its source).
const LEVELS = [...readFileSync('src/trainer/play.ts', 'utf8').matchAll(/elo: (\d+), depth: (\d+)/g)].map((m) => ({
  elo: Number(m[1]),
  depth: Number(m[2]),
}))
const pack = firstPack()
const black = pack.color === 'b'
const posted = (page: Page) => page.evaluate(() => ((globalThis as { __uci?: string[] }).__uci ?? []) as string[])

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const g = globalThis as { __uci?: string[] }
    g.__uci = []
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: unknown[]) {
      if (typeof message === 'string') g.__uci!.push(message)
      return (post as (...args: unknown[]) => void).call(this, message, ...rest)
    } as typeof Worker.prototype.postMessage
  })
})

/** Waits for the owner's turn and plays the first legal move there. */
async function playAnyMove(page: Page) {
  await expect(session(page)).toHaveAttribute('data-state', 'owner', { timeout: 60000 })
  const fen = (await session(page).getAttribute('data-fen'))!
  const move = new Chess(fen).moves({ verbose: true })[0]!
  await play(page, move.lan, black)
  await expect(session(page)).not.toHaveAttribute('data-fen', fen)
  return fen
}

test('Play it out uses the chosen limited strength, the owner stops and gets a graded review', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&mode=play`)
  await expect(session(page)).toHaveAttribute('data-mode', 'play')
  await expect(page.locator('#level option')).toHaveCount(LEVELS.length)
  await page.locator('#level').selectOption('1')
  const before = await page.locator('.moves button').count()
  expect(before).toBeGreaterThan(0)
  await playAnyMove(page)
  // Stockfish answers at the chosen level, then it is the owner's move again.
  await playAnyMove(page)
  const uci = await posted(page)
  expect(uci).toContain('setoption name UCI_LimitStrength value true')
  expect(uci).toContain('setoption name UCI_Elo value ' + LEVELS[1]!.elo)
  expect(uci.some((m) => m === 'go depth ' + LEVELS[1]!.depth)).toBe(true)
  await page.locator('#stop').click()
  await expect(session(page)).toHaveAttribute('data-state', 'done', { timeout: 120000 })
  await expect(page.locator('#graded li')).toHaveCount(2)
  for (const item of await page.locator('#graded .grade').all()) await expect(item).not.toBeEmpty()
  await expect(page.locator('#verdict')).toHaveText('Your moves')
  await expect(page.locator('#stop')).toBeDisabled()
  await shot(page, 'playout-1280')
  // The level is remembered.
  await page.reload()
  await expect(page.locator('#level')).toHaveValue('1')
})

test('the owner can stop before moving, or while Stockfish is thinking', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&mode=play`)
  await expect(session(page)).toHaveAttribute('data-state', /owner|thinking/)
  await page.locator('#stop').click()
  await expect(page.locator('#verdict')).toHaveText('Stopped')
  await expect(session(page)).toHaveAttribute('data-state', 'done')

  await page.locator('#restart').click()
  await playAnyMove(page)
  await page.locator('#stop').click()
  await expect(session(page)).toHaveAttribute('data-state', 'done', { timeout: 120000 })
  await expect(page.locator('#graded li')).toHaveCount(1)
})

test('Play it out opens from the end of a drilled line', async ({ page, root }) => {
  await openTrainer(page, root)
  await page.locator(`.pack[data-pack="${pack.id}"]`).getByRole('button', { name: /^Drill/ }).click()
  const end = await finishLine(page, pack)
  const count = await page.locator('.moves button').count()
  await page.locator('#play-out').click()
  await expect(session(page)).toHaveAttribute('data-mode', 'play')
  await expect(session(page)).toHaveAttribute('data-fen', end)
  await expect(page.locator('.moves button')).toHaveCount(count)
  expect(page.url()).toContain('mode=play')
})
