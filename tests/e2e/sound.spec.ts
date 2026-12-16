import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { DEPTH_QUICK } from '../../src/lib/config'
import { soundFor, type SoundEvent } from '../../src/lib/sound-events'
import { parsePgn } from '../../src/lib/pgn'
import { test, expect } from './extension'

// Legal's mate with castling first: quiet moves, a castle, two captures, a check and mate.
const legal = `[Event "Sound test"]
[White "Ana"]
[Black "Ben"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. O-O h6 6. Nxe5 Bxd1 7. Bxf7+ Ke7 8. Nd5# 1-0`
const trap = readFileSync('tests/fixtures/blackburne.pgn', 'utf8')

type Entry = { event: SoundEvent; at: number; status: string }
const log = (page: Page) => page.evaluate(() => (globalThis.__fcrSounds ?? []) as Entry[])
const played = async (page: Page) =>
  (await log(page)).filter((e) => e.status === 'played').map((e) => e.event)
const clear = (page: Page) => page.evaluate(() => void (globalThis.__fcrSounds = []))
/** Longer than the 80 ms throttle, so consecutive steps never coalesce. */
const settle = (page: Page) => page.waitForTimeout(150)
const press = async (page: Page, key: string) => {
  await page.keyboard.press(key)
  await settle(page)
}

async function open(page: Page, root: string, pgn: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/review.html')
  await page.locator('#pgn').fill(pgn)
  await page.locator('#paste button').click()
  await page.locator('#depth').selectOption(String(DEPTH_QUICK))
  await expect(page.locator('#status')).toHaveText('Analysis complete', { timeout: 90000 })
}

async function drag(page: Page, board: string, from: string, to: string) {
  const box = (await page.locator(board).boundingBox())!
  const center = (square: string): [number, number] => [
    box.x + ((square.charCodeAt(0) - 97 + 0.5) * box.width) / 8,
    box.y + ((8.5 - Number(square[1])) * box.height) / 8,
  ]
  await page.mouse.move(...center(from))
  await page.mouse.down()
  await page.mouse.move(...center(to), { steps: 10 })
  await page.mouse.up()
  await settle(page)
}

const move = (page: Page, n: number) => page.locator('[data-ply="' + n + '"]')

test('stepping forward plays each move’s sound, jumps are silent, End plays the game end once', async ({
  page,
  root,
}) => {
  const game = parsePgn(legal)
  const expected = game.plies.map((p, i) => soundFor(p, i === game.plies.length - 1))
  expect(expected).toEqual([
    ...Array(8).fill('move'),
    'castle',
    'move',
    'capture',
    'capture',
    'check',
    'move',
    'end',
  ])
  await open(page, root, legal)
  await page.locator('#start-review').click()
  await expect(move(page, 1)).toHaveAttribute('aria-current', 'step')
  await press(page, 'Home')
  await clear(page)

  // Right arrow through the whole game, one move at a time.
  for (let i = 0; i < expected.length; i++) await press(page, 'ArrowRight')
  expect(await played(page)).toEqual(expected)
  await page.screenshot({
    path: 'docs/screenshots/sound-header-1280.png',
    clip: { x: 0, y: 0, width: 1280, height: 70 },
  })

  // Back, Home, far clicks and graph clicks are silent.
  await clear(page)
  for (let i = 0; i < 3; i++) await press(page, 'ArrowLeft')
  await press(page, 'Home')
  await move(page, 9).click()
  await settle(page)
  const chart = (await page.locator('#chart').boundingBox())!
  const graphX = (i: number) => chart.x + 5 + ((chart.width - 10) * i) / expected.length
  await page.mouse.click(graphX(4), chart.y + chart.height / 2)
  await settle(page)
  await expect(move(page, 4)).toHaveAttribute('aria-current', 'step')
  // Even the graph's next point is a jump, not a step.
  await page.mouse.click(graphX(5), chart.y + chart.height / 2)
  await settle(page)
  await expect(move(page, 5)).toHaveAttribute('aria-current', 'step')
  expect(await log(page)).toEqual([])

  // Clicking the immediately next move in the list is a step forward.
  await move(page, 6).click()
  await settle(page)
  expect(await played(page)).toEqual(['move'])

  // End on the finished game plays the game end once; pressing it again adds nothing.
  await clear(page)
  await press(page, 'End')
  await press(page, 'End')
  expect(await played(page)).toEqual(['end'])
  // Next (the transport button) onto the mating move plays it too.
  await press(page, 'ArrowLeft')
  await page.locator('#next').click()
  await settle(page)
  expect(await played(page)).toEqual(['end', 'end'])

  // Playback steps forward and sounds each move.
  await clear(page)
  await move(page, 8).click()
  await page.locator('#playback').click()
  await expect(move(page, 10)).toHaveAttribute('aria-current', 'step', { timeout: 5000 })
  await page.locator('#playback').click()
  expect(await played(page)).toEqual(['castle', 'move'])

  // A burst of steps never stacks: at most one sound per 80 ms, the latest wins.
  await press(page, 'Home')
  await clear(page)
  await page.evaluate(() => {
    for (let i = 0; i < 12; i++)
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      )
  })
  await page.waitForTimeout(300)
  await expect(move(page, 12)).toHaveAttribute('aria-current', 'step')
  const burst = await log(page)
  const sounded = burst.filter((e) => e.status === 'played')
  expect(sounded.map((e) => e.event)).toEqual(['move', 'capture'])
  expect(sounded[1]!.at - sounded[0]!.at).toBeGreaterThanOrEqual(79)
  expect(burst.filter((e) => e.status === 'dropped')).toHaveLength(10)

  // Real key presses as fast as Playwright can send them: never closer than 80 ms.
  await press(page, 'Home')
  await clear(page)
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  const fast = (await log(page)).filter((e) => e.status === 'played')
  for (let i = 1; i < fast.length; i++)
    expect(fast[i]!.at - fast[i - 1]!.at).toBeGreaterThanOrEqual(79)
  // The last step (8… g6) always sounds, whatever was coalesced before it.
  expect(fast.at(-1)?.event).toBe('move')
  expect(fast.length).toBeLessThanOrEqual(8)

  /** Send keys within one task, so all of them land inside the 80 ms gap. */
  const burstOf = (keys: string[]) =>
    page.evaluate((keys) => {
      for (const key of keys)
        document.body.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        )
    }, keys)
  // Right, Right, Home: the second step's sound is still waiting when the
  // board jumps home, so it is dropped and nothing plays over the start position.
  await press(page, 'Home')
  await clear(page)
  await burstOf(['ArrowRight', 'ArrowRight', 'Home'])
  await page.waitForTimeout(300)
  await expect(page.locator('#counter')).toHaveText('0 / ' + expected.length)
  expect((await log(page)).map((e) => e.event + ' ' + e.status)).toEqual([
    'move played',
    'move dropped',
  ])
  // Holding Right through the end: the extra presses at the final position
  // repeat it rather than leave it, so the waiting game-end sound still plays.
  await clear(page)
  await burstOf(Array(expected.length + 3).fill('ArrowRight'))
  await page.waitForTimeout(300)
  await expect(move(page, expected.length)).toHaveAttribute('aria-current', 'step')
  expect(await played(page)).toEqual(['move', 'end'])
})

test('trial moves, illegal drags, mute and volume persist and sync with the popup', async ({
  page,
  root,
  context,
}) => {
  await open(page, root, legal)
  await page.locator('#start-review').click()
  await move(page, 2).click()
  await settle(page)
  await clear(page)

  // A trial move from the board, a reply capture, then back and forward inside the trial.
  await drag(page, '#board cg-board', 'd2', 'd4')
  await expect(page.locator('#review-advance')).toHaveClass(/resume/)
  await drag(page, '#board cg-board', 'e5', 'd4')
  expect(await played(page)).toEqual(['move', 'capture'])
  await press(page, 'ArrowLeft')
  await press(page, 'ArrowRight')
  expect(await played(page)).toEqual(['move', 'capture', 'capture'])
  // An illegal drop (a blocked rook) snaps back with the illegal sound; a
  // drop back on its own square or off the board is a cancel.
  await clear(page)
  await drag(page, '#board cg-board', 'a1', 'a5')
  expect(await played(page)).toEqual(['illegal'])
  await drag(page, '#board cg-board', 'a1', 'a1')
  expect(await played(page)).toEqual(['illegal'])
  // Resume is a jump back to the game: silent.
  await page.locator('#review-advance').click()
  await settle(page)
  expect(await played(page)).toEqual(['illegal'])

  // Mute is one click and persists across a reload.
  const mute = page.locator('#sound-mute')
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  await mute.click()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(() => page.evaluate(() => (globalThis as any).chrome.storage.local.get('soundMuted')))
    .toEqual({ soundMuted: true })
  await page.reload()
  await expect(page.locator('#status')).toHaveText('Cached review')
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#sound-volume')).toHaveClass(/off/)
  await page.locator('#start-review').click()
  await press(page, 'ArrowRight')
  const muted = await log(page)
  expect(muted.map((e) => e.status)).toEqual(['muted', 'muted'])

  // The popup shows the same settings, and its changes reach the open review.
  const popup = await context.newPage()
  await popup.goto(root + '/popup.html')
  await expect(popup.locator('#sound-mute')).toHaveAttribute('aria-pressed', 'true')
  await popup.locator('#sound-mute').click()
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  // The slider is keyboard-operable: one step left is 5 %.
  await popup.locator('#sound-volume').focus()
  await popup.keyboard.press('ArrowLeft')
  await expect(popup.locator('#sound-volume')).toHaveAttribute('aria-valuetext', '55%')
  await expect(page.locator('#sound-volume')).toHaveValue('55')
  expect(
    await popup.evaluate(() =>
      (globalThis as any).chrome.storage.local.get(['soundMuted', 'soundVolume']),
    ),
  ).toEqual({
    soundMuted: false,
    soundVolume: 0.55,
  })
  // No focus ring or hover in the documentation screenshot.
  await popup.locator('#sound-volume').blur()
  await popup.mouse.move(0, 0)
  await popup.locator('#app').screenshot({ path: 'docs/screenshots/sound-popup.png' })
  await popup.close()
  await clear(page)
  await press(page, 'ArrowRight')
  expect(await played(page)).toEqual(['move'])

  // The volume slider in the header also works from the keyboard, and the
  // arrow keys move the slider rather than the game.
  await page.locator('#sound-volume').focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#sound-volume')).toHaveValue('60')
  expect(await played(page)).toEqual(['move'])

  // The header fits with the new controls on a phone.
  await page.locator('#sound-volume').blur()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  const header = (await page.locator('header').boundingBox())!
  await page.screenshot({
    path: 'docs/screenshots/sound-header-390.png',
    clip: { x: 0, y: 0, width: 390, height: header.y + header.height + 8 },
  })
  for (const control of ['#sound-mute', '#sound-volume', '#flip', '#depth']) {
    const box = (await page.locator(control).boundingBox())!
    expect(box.x + box.width, control).toBeLessThanOrEqual(390)
    expect(box.y + box.height, control).toBeLessThanOrEqual(header.y + header.height)
  }
})

test('practice moves and illegal practice drags play sounds', async ({ page, root }) => {
  await page.goto(root + '/review.html')
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ username: 'Evelyn' }))
  await open(page, root, trap)
  await page.locator('#practice').click()
  const board = '#exercise cg-board'
  await expect(page.locator('#exercise')).toHaveClass(/orientation-white/)
  // Which of Evelyn's moves is a practice task depends on the analysis (at the
  // quick depth 4.Nxe5 may not count as a mistake), so read it from the dialog.
  const turn = (await page.locator('#turn').textContent())!
  const number = /White to move · (\d+)\.$/.exec(turn)?.[1]
  const task = parsePgn(trap).plies.find(
    (p) => p.color === 'w' && p.fenBefore.split(' ')[5] === number,
  )!
  expect(task, turn).toBeDefined()
  /** The sound Practice should play for a move (from, to) in the task position. */
  const sound = (from: string, to: string) => {
    const position = new Chess(task.fenBefore)
    const move = position.move({ from, to })
    return soundFor(move, position.isGameOver())
  }
  // Evelyn's a1 rook stays boxed in by her own pieces in every task position.
  expect(() => new Chess(task.fenBefore).move({ from: 'a1', to: 'a4' })).toThrow()

  await clear(page)
  await drag(page, board, 'a1', 'a4')
  expect(await played(page)).toEqual(['illegal'])
  // The game move is the mistake: a wrong answer, still sounded.
  const [from, to] = [task.uci.slice(0, 2), task.uci.slice(2, 4)]
  await drag(page, board, from, to)
  await expect(page.locator('#feedback')).toContainText('Best move was', { timeout: 45000 })
  const feedback = (await page.locator('#feedback').textContent())!
  const bestMove = new Chess(task.fenBefore).move(/Best move was (\S+)\. Try/.exec(feedback)![1]!)
  await page.locator('#retry-move').click()
  await drag(page, board, bestMove.from, bestMove.to)
  await expect(page.locator('#feedback')).toContainText('Correct!')
  const expected = ['illegal', sound(from, to), sound(bestMove.from, bestMove.to)]
  // Evelyn's early mistakes are captures (4.Nxe5, 5.Nxf7), so the test hears
  // more than plain moves; derived expectations must not collapse to the trivial list.
  expect(expected, turn).not.toEqual(['illegal', 'move', 'move'])
  expect(await played(page)).toEqual(expected)
})
