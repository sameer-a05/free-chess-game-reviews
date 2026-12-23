// T2: trainer page, Home and Drill (plan 2.3 to 2.5, milestone T2).
import { candidates } from '../../src/trainer/lib/graph'
import { test, expect } from './extension'
import {
  builtPacks,
  clearSounds,
  expected,
  finishLine,
  firstPack,
  key,
  openTrainer,
  ownerTurn,
  play,
  session,
  sounds,
  wrongMove, shot } from './trainer-helpers'

const pack = firstPack()
const black = pack.color === 'b'
const card = (page: import('@playwright/test').Page) => page.locator(`.pack[data-pack="${pack.id}"]`)

test('home lists the repertoires with honest progress and no gamification', async ({ page, root }) => {
  await openTrainer(page, root)
  await expect(card(page)).toBeVisible()
  await expect(card(page)).toContainText('positions')
  await expect(card(page)).toContainText('0 due')
  await expect(card(page)).toContainText('0% learned')
  await expect(card(page).getByRole('button', { name: /^Drill/ })).toBeVisible()
  await expect(card(page).getByRole('button', { name: /^Learn/ })).toBeVisible()
  await expect(card(page).getByRole('button', { name: /^Play it out/ })).toBeVisible()
  await expect(page.locator('#drill-due')).toBeDisabled()
  await expect(page.locator('#report')).toBeVisible()
  await expect(page.locator('#to-reviews')).toHaveAttribute('href', 'review.html')
  const text = (await page.locator('body').innerText()).toLowerCase()
  for (const word of ['streak', ' xp', 'badge', 'level up', 'reminder']) expect(text).not.toContain(word)
  await shot(page, 'home-1280')
})

test('a correct move plays its sound, earns a check and the trainer replies', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  await expect(page.locator('#hint')).toBeEnabled()
  // No arrows in Drill.
  await expect(page.locator('#board .cg-shapes line')).toHaveCount(0)
  await clearSounds(page)
  const right = expected(pack, fen)
  await play(page, right.uci, black)
  await expect(page.locator('#verdict')).toHaveClass('ok')
  await expect(page.locator('#verdict')).toContainText(right.san)
  if (right.idea) await expect(page.locator('#comment')).toHaveText(right.idea)
  await expect(page.locator('.moves button.ok')).toHaveCount(1)
  const next = await ownerTurn(page, fen)
  expect(next).not.toBe(fen)
  const played = await sounds(page)
  // The owner's move and, unless the line ended, the trainer's reply.
  expect(played.length).toBeGreaterThanOrEqual(1)
  expect(played.every((e) => ['move', 'capture', 'castle', 'check', 'promote', 'end'].includes(e))).toBe(true)
  if ((await session(page).getAttribute('data-state')) === 'owner') expect(played.length).toBeGreaterThanOrEqual(2)
})

test('a wrong move goes back, names the repertoire move and is rescheduled', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  const right = expected(pack, fen)
  await clearSounds(page)
  await play(page, wrongMove(pack, fen), black)
  await expect(page.locator('#verdict')).toHaveText('Not your repertoire move')
  await expect(page.locator('#comment')).toContainText(right.san)
  await expect(session(page)).toHaveAttribute('data-state', 'owner')
  await expect(session(page)).toHaveAttribute('data-fen', fen)
  // The piece went back and the piece to move is marked (not an arrow).
  await expect(page.locator('#board square.hint')).toHaveCount(1)
  expect(await sounds(page)).toContain('illegal')
  const stored = await page.evaluate(async () => {
    const value = await (globalThis as any).chrome.storage.local.get('trainer.history.v1')
    return value['trainer.history.v1']
  })
  const scheduled = stored.cards[key(fen)]
  expect(scheduled.uci).toBe(right.uci)
  expect(scheduled.lapses).toBe(1)
  expect(scheduled.due - Date.now()).toBeLessThan(60 * 60 * 1000)
  // Playing the right move now continues the line, marked as missed.
  await play(page, right.uci, black)
  await ownerTurn(page, fen)
  await expect(page.locator('.moves button.miss')).toHaveCount(1)
})

test('hint: first press marks the piece, second shows the move, and it counts as a miss', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  const right = expected(pack, fen)
  await page.locator('#hint').click()
  await expect(page.locator('#verdict')).toHaveText('Hint')
  await expect(page.locator('#board square.hint')).toHaveCount(1)
  await expect(page.locator('#comment')).not.toContainText(right.san)
  await expect(page.locator('#comment')).toContainText(right.uci.slice(0, 2))
  await page.locator('#hint').click()
  await expect(page.locator('#verdict')).toContainText(right.san)
  await expect(page.locator('#hint')).toBeDisabled()
  await play(page, right.uci, black)
  await ownerTurn(page, fen)
  await expect(page.locator('.moves button.miss')).toHaveCount(1)
  const lapses = await page.evaluate(async (k) => {
    const value = await (globalThis as any).chrome.storage.local.get('trainer.history.v1')
    return value['trainer.history.v1'].cards[k].lapses
  }, key(fen))
  expect(lapses).toBe(1)
})

test('the end of a line shows its plan, then Next line (Space) starts another', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const end = await finishLine(page, pack)
  await expect(page.locator('#verdict')).toHaveText('Line complete')
  const plan = pack.nodes[key(end)]?.plan
  expect(plan).toBeTruthy()
  await expect(page.locator('#comment')).toHaveText(plan!)
  await expect(page.locator('#next-line')).toHaveClass(/primary/)
  await expect(page.locator('#prompt')).toContainText('found without help')
  await shot(page, 'drill-end-1280')
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Space')
  await expect(page.locator('#verdict')).not.toHaveText('Line complete')
  await expect(session(page)).toHaveAttribute('data-state', /owner|opponent/)
})

test('progress persists across a reload', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  await play(page, expected(pack, fen).uci, black)
  await ownerTurn(page, fen)
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveAttribute('data-learned', '1')
  await page.reload()
  await expect(card(page)).toHaveAttribute('data-learned', '1')
  await expect(card(page)).not.toContainText('No drills yet')
  await expect(card(page)).toContainText('Accuracy 100%')
})

test('deep links open a validated position and reject anything else', async ({ page, root }) => {
  // The first two plies of the pack's first owner line.
  const first = pack.nodes['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -']!.moves[0]!
  const reply = pack.nodes[first.next]!.moves.find((e) => !e.inactive && !e.disabled)!
  await openTrainer(page, root, `?pack=${pack.id}&path=${first.uci}.${reply.uci}&mode=drill`)
  const fen = await ownerTurn(page)
  if (!black) expect(key(fen)).toBe(reply.next)
  await expect(page.locator('.moves button').first()).toHaveAttribute('data-san', first.san)
  await expect(page.locator('.moves button').nth(1)).toHaveAttribute('data-san', reply.san)

  for (const bad of [
    `?pack=${pack.id}&path=e2e4.h7h5.zz&mode=drill`,
    `?pack=${pack.id}&path=a2a3&mode=drill`,
    `?pack=nope&mode=drill`,
    `?pack=${pack.id}&mode=fen`,
    `?pack=${pack.id}&fen=8/8/8/8/8/8/8/8&mode=drill&path=${encodeURIComponent('8/8/8')}`,
  ]) {
    await page.goto(root + '/trainer.html' + bad)
    await expect(page.locator('#notice')).toBeVisible()
    await expect(page.locator('.session')).toHaveCount(0)
  }
})

test('Escape goes back home and the page has a layout at a large desktop size', async ({ page, root }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await openTrainer(page, root)
  await shot(page, 'home-1920')
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  await page.locator('#drawer summary').click()
  await expect(page.locator('#opt-due')).toBeChecked()
  await expect(page.locator('.tree button[aria-current]')).toHaveCount(1)
  await play(page, expected(pack, fen).uci, black)
  await ownerTurn(page, fen)
  await shot(page, 'drill-1920')
  const board = (await page.locator('#board').boundingBox())!
  const panel = (await page.locator('.panel').boundingBox())!
  expect(board.width).toBeGreaterThan(700)
  expect(panel.x).toBeGreaterThan(board.x + board.width)
  await page.keyboard.press('Escape')
  await expect(page.locator('.home')).toBeVisible()
})

test('drill at 1280x800 fits the window', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Drill/ }).click()
  const fen = await ownerTurn(page)
  await play(page, expected(pack, fen).uci, black)
  await ownerTurn(page, fen)
  const board = (await page.locator('#board').boundingBox())!
  const panel = (await page.locator('.panel').boundingBox())!
  expect(board.y + board.height).toBeLessThanOrEqual(800)
  expect(panel.x + panel.width).toBeLessThanOrEqual(1280)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280)
  await shot(page, 'drill-1280')
})

test('report card without an account: Check recent games is plainly disabled with a hint, sections are spaced', async ({ page, root }) => {
  await openTrainer(page, root)
  const report = page.locator('#report')
  const check = report.getByRole('button', { name: 'Check recent games' })
  await expect(check).toBeDisabled()
  await expect(check).toHaveAttribute('aria-disabled', 'true')
  await expect(check).toHaveAttribute('aria-describedby', 'games-report-hint')
  await expect(report.locator('#games-report-hint')).toHaveText('Add a username first')
  // Disabled does not look like the accent-coloured main action.
  const look = await check.evaluate((b) => getComputedStyle(b).backgroundColor)
  const accent = await page.locator('.pack button.primary').first().evaluate((b) => getComputedStyle(b).backgroundColor)
  expect(look).not.toBe(accent)
  await expect(page.locator('#drill-due')).toBeDisabled()
  expect(await page.locator('#drill-due').evaluate((b) => getComputedStyle(b).backgroundColor)).not.toBe(accent)
  await report.locator('.gr-details > summary').click()
  const headings = report.locator('.gr-details h3')
  await expect(headings).toHaveCount(3)
  for (const h of await headings.all()) {
    const gap = await h.evaluate((el) => {
      const block = el.parentElement!
      const prev = block.previousElementSibling!
      return block.getBoundingClientRect().top - prev.getBoundingClientRect().bottom
    })
    expect(gap).toBeGreaterThanOrEqual(14)
  }
  const table = (await report.locator('.gr-coverage').boundingBox())!
  const card = (await report.boundingBox())!
  expect(table.width).toBeGreaterThan(card.width * 0.8)
  await shot(page, 'report-1280')
})

test('Drill everything due reaches a timed sideline despite saved filters, then stops', async ({ page, root }) => {
  // Find a card no main-only drill can reach.
  const main = candidates(pack, { mainOnly: true, dueFirst: true, includeRare: false })
  const common = new Set(main.flatMap((line) => line.prompts.map((p) => p.key)))
  const target = candidates(pack).flatMap((line) => line.prompts).find((p) => !common.has(p.key))!
  expect(target).toBeTruthy()
  await openTrainer(page, root)
  await page.evaluate(async (target) => {
    await (globalThis as any).chrome.storage.local.set({
      'trainer.ui.v1': { pack: 'caro', mainOnly: true, includeRare: false, dueFirst: false },
      'trainer.history.v1': {
        cards: { [target.key]: { uci: target.uci, streak: 0, lapses: 1, interval: 600000, due: Date.now() + 500 } },
        attempts: [], seen: [],
      },
    })
  }, target)
  await page.reload()
  await expect(page.locator('#drill-due .count')).toHaveText('1')
  await page.locator('#drill-due').click()
  await expect(page.locator('#pack-name')).toContainText(pack.name)
  await finishLine(page, pack)
  await page.locator('#next-line').click()
  await expect(page.locator('#verdict')).toHaveText('All caught up')
  await expect(page.locator('#next-line')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(page.locator('#drill-due')).toBeDisabled()
})

for (const mode of ['learn', 'drill']) {
  test(`${mode}: hints name the square and a failed save remains visible after the reply`, async ({ page, root }) => {
    await openTrainer(page, root, `?pack=${pack.id}&mode=${mode}`)
    if (mode === 'learn') {
      await expect(session(page)).toHaveAttribute('data-state', 'watch')
      await page.locator('#recall').click()
    }
    const fen = await ownerTurn(page)
    const move = expected(pack, fen)
    await page.evaluate(() => {
      ;(globalThis as any).chrome.storage.local.set = async () => { throw new Error('Storage full') }
    })
    await page.locator('#hint').click()
    await expect(page.locator('#comment')).toContainText(move.uci.slice(0, 2))
    await play(page, move.uci, black)
    await ownerTurn(page, fen)
    await expect(page.locator('#save-error[role=alert]')).toBeVisible()
    await expect(page.locator('#save-error')).toContainText('could not be saved')
  })
}

test('a regular drill lets the player switch packs or return to all on the next line', async ({ page, root }) => {
  const other = builtPacks().find((p) => p.color !== pack.color)!
  await openTrainer(page, root, `?pack=${pack.id}&mode=drill`)
  await ownerTurn(page)
  await page.locator('#drawer summary').click()
  const select = page.locator('#opt-pack')
  await expect(select).toHaveValue(pack.id)
  await select.selectOption(other.id)
  await expect(page.locator('#pack-name')).toContainText(pack.name)
  await page.locator('#next-line').click()
  await expect(page.locator('#pack-name')).toContainText(other.name)
  expect((await ownerTurn(page)).split(' ')[1]).toBe(other.color)
  await select.selectOption('')
  await expect(select).toHaveValue('')
})
