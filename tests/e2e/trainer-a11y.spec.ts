// T7: narrow layouts, keyboard use, focus, reduced motion and live regions on the trainer page.
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import { test, expect } from './extension'
import { expected, firstPack, openTrainer, ownerTurn, play, session, shot } from './trainer-helpers'

const pack = firstPack()
const black = pack.color === 'b'
const card = (page: Page) => page.locator(`.pack[data-pack="${pack.id}"]`)
const focusedId = (page: Page) => page.evaluate(() => document.activeElement?.id ?? '')
const san = (fen: string, uci: string) => new Chess(fen).move(uci).san

async function noOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: innerWidth }))
  expect(scroll).toBeLessThanOrEqual(width)
}

for (const [width, height] of [
  [390, 844],
  [768, 1024],
] as const) {
  test(`${width}px: every view stacks the board over the panel with no sideways scroll`, async ({ page, root }) => {
    await page.setViewportSize({ width, height })
    await openTrainer(page, root)
    await expect(card(page)).toBeVisible()
    await noOverflow(page)
    await shot(page, `home-${width}`)
    for (const mode of ['drill', 'learn', 'play', 'edit']) {
      await page.goto(root + `/trainer.html?pack=${pack.id}&mode=${mode}`)
      await expect(session(page)).toHaveAttribute('data-mode', mode)
      await expect(session(page)).toHaveAttribute('data-state', /owner|watch|done|thinking/)
      await page.locator('#drawer summary').click()
      const board = (await page.locator('#board').boundingBox())!
      const panel = (await page.locator('.panel').boundingBox())!
      expect(board.x).toBeGreaterThanOrEqual(0)
      expect(board.x + board.width).toBeLessThanOrEqual(width)
      expect(panel.y).toBeGreaterThanOrEqual(board.y + board.height)
      expect(panel.x + panel.width).toBeLessThanOrEqual(width)
      await noOverflow(page)
      if (mode === 'drill') await shot(page, `drill-${width}`)
    }
  })
}

test('keyboard only: type moves, H for hints, S to skip, Space for the next line, Escape home', async ({ page, root }) => {
  await openTrainer(page, root)
  await expect(page.locator('.home h1')).toBeFocused()
  // Tab from the heading to the pack card's Drill button.
  for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement?.getAttribute('data-mode') === 'drill')); i++) await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(session(page)).toHaveAttribute('data-mode', 'drill')
  await expect(page.locator('#opening-heading')).toBeFocused()
  let fen = await ownerTurn(page)

  // Tab to the move box and type the repertoire move.
  for (let i = 0; i < 20 && (await focusedId(page)) !== 'move-input'; i++) await page.keyboard.press('Tab')
  expect(await focusedId(page)).toBe('move-input')
  await page.keyboard.type('Zz9')
  await page.keyboard.press('Enter')
  await expect(page.locator('#move-error')).toContainText('not a legal move')
  await expect(page.locator('#move-input')).toHaveAttribute('aria-invalid', 'true')
  await page.locator('#move-input').fill(san(fen, expected(pack, fen).uci))
  await page.keyboard.press('Enter')
  await expect(page.locator('#verdict')).toHaveClass('ok')
  fen = await ownerTurn(page, fen)
  if ((await session(page).getAttribute('data-state')) === 'owner') {
    // Shortcuts are ignored while typing: H goes into the box.
    await page.locator('#move-input').focus()
    await page.keyboard.press('h')
    await expect(page.locator('#move-input')).toHaveValue('h')
    await expect(page.locator('#verdict')).not.toHaveText('Hint')
    // Escape leaves the box without leaving the drill.
    await page.keyboard.press('Escape')
    await expect(session(page)).toBeVisible()
    await expect(page.locator('#move-input')).not.toBeFocused()
    await page.keyboard.press('h')
    await expect(page.locator('#verdict')).toHaveText('Hint')
    await page.keyboard.press('h')
    await expect(page.locator('#verdict')).toContainText('Play ')
    await page.keyboard.press('s')
    await expect(page.locator('#verdict')).toContainText('Shown:')
    fen = await ownerTurn(page, fen)
  }
  // Finish the line with typed moves.
  for (let guard = 0; guard < 60 && (await session(page).getAttribute('data-state')) !== 'done'; guard++) {
    await page.locator('#move-input').fill(expected(pack, fen).uci)
    await page.locator('#move-input').press('Enter')
    fen = await ownerTurn(page, fen)
  }
  await expect(page.locator('#verdict')).toHaveText('Line complete')
  await expect(page.locator('#next-line')).toBeFocused()
  await page.locator('#opening-heading').focus()
  await page.keyboard.press('Space')
  await expect(page.locator('#verdict')).toHaveText(/New line|Hint|Not your|\d/)
  await expect(session(page)).toHaveAttribute('data-state', /owner|opponent/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.home h1')).toBeFocused()
  await expect(page).toHaveTitle(/^Repertoires/)
})

test('Learn steps with the arrow keys and focus lands on the heading after each route change', async ({ page, root }) => {
  await openTrainer(page, root)
  await card(page).getByRole('button', { name: /^Learn/ }).click()
  await expect(page.locator('#opening-heading')).toBeFocused()
  await expect(page).toHaveTitle(/^Learn/)
  await expect(session(page)).toHaveAttribute('data-state', 'watch')
  const moves = page.locator('.moves button')
  await expect(moves).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(moves).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await expect(moves).toHaveCount(2)
  await page.keyboard.press('ArrowLeft')
  await expect(moves).toHaveCount(1)
  await page.goBack()
  await expect(page.locator('.home h1')).toBeFocused()
  await page.goForward()
  await expect(page.locator('#opening-heading')).toBeFocused()
})

test('coach messages and results are announced through live regions', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&mode=drill`)
  const live = page.locator('.coach .detail')
  await expect(live).toHaveAttribute('aria-live', 'polite')
  await expect(live).toHaveAttribute('aria-atomic', 'true')
  await expect(page.locator('#prompt')).toHaveAttribute('aria-live', 'polite')
  await expect(page.locator('#move-error')).toHaveAttribute('aria-live', 'assertive')
  const fen = await ownerTurn(page)
  const wrong = new Chess(fen).moves({ verbose: true }).find((m) => m.lan !== expected(pack, fen).uci && !m.promotion)!.lan
  await play(page, wrong, black)
  await expect(live.locator('#verdict')).toHaveText('Not your repertoire move')
  await expect(live.locator('#comment')).toContainText('Your move here is')
  // Labels on the tree and on icon-only controls.
  await page.locator('#drawer summary').click()
  // Large packs render thousands of controls. Read each set in one browser
  // round trip instead of rebuilding every nth locator for every attribute.
  const tree = page.locator('.tree button')
  await expect(tree.first()).toBeVisible()
  const unlabeledTree = await tree.evaluateAll((buttons) =>
    buttons.filter((b) => !b.getAttribute('aria-label')?.trim()).map((b) => b.outerHTML.slice(0, 120)),
  )
  expect(unlabeledTree).toEqual([])
  const unnamed = await page.locator('button:visible').evaluateAll((buttons) =>
    buttons.filter((b) => !(b.getAttribute('aria-label') ?? (b as HTMLElement).innerText).trim())
      .map((b) => b.outerHTML.slice(0, 120)),
  )
  expect(unnamed).toEqual([])
})

test('editor dialogs keep focus inside and give it back on close', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&mode=edit`)
  await page.locator('#export').focus()
  await page.keyboard.press('Enter')
  const dialog = page.locator('dialog.editor-dialog')
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog')))).toBe(true)
  }
  await page.keyboard.press('Shift+Tab')
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog')))).toBe(true)
  // Escape closes the dialog only, not the editor.
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(session(page)).toHaveAttribute('data-mode', 'edit')
  await expect(page.locator('#export')).toBeFocused()
})

/** Milliseconds from the owner's first move to the trainer's reply. */
async function replyTime(page: Page) {
  const fen = await ownerTurn(page)
  const started = Date.now()
  await play(page, expected(pack, fen).uci, black)
  await ownerTurn(page, fen)
  return Date.now() - started
}

test('reduced motion: no transitions and a minimal reply delay', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&mode=drill`)
  const fast = await replyTime(page)
  const transition = await page.locator('#hint').evaluate((b) => getComputedStyle(b).transitionDuration)
  expect(transition.split(',').every((t) => parseFloat(t) === 0)).toBe(true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.reload()
  const slow = await replyTime(page)
  expect(slow - fast).toBeGreaterThan(200)
})

test('Space does not drop a drill line mid-way; Space then Escape in Learn leaves cleanly', async ({ page, root }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openTrainer(page, root, `?pack=${pack.id}&mode=drill`)
  const fen = await ownerTurn(page)
  const moves = await page.locator('.moves button').count()
  await page.locator('#opening-heading').focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(300)
  await expect(session(page)).toHaveAttribute('data-fen', fen)
  await expect(page.locator('.moves button')).toHaveCount(moves)
  await expect(page.locator('#next-line')).toHaveAttribute('title', /without scoring/)
  for (let i = 0; i < 5; i++) {
    await page.goto(root + `/trainer.html?pack=${pack.id}&mode=learn`)
    await expect(session(page)).toHaveAttribute('data-state', 'watch')
    await page.keyboard.press('Space')
    await page.keyboard.press('Escape')
    await expect(page.locator('.home h1')).toBeFocused()
  }
  await page.waitForTimeout(300)
  expect(errors).toEqual([])
})
