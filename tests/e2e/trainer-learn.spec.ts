// T4: Learn mode (plan 2.4).
import type { Page } from '@playwright/test'
import { test, expect } from './extension'
import { clearSounds, expected, finishLine, firstPack, key, openTrainer, ownerTurn, play, session, sounds, wrongMove, shot } from './trainer-helpers'

const pack = firstPack()
const black = pack.color === 'b'
const arrows = (page: Page) => page.locator('#board .cg-shapes line')
const fenOf = async (page: Page) => (await session(page).getAttribute('data-fen'))!
const ownerToMove = (fen: string) => fen.split(' ')[1] === pack.color

async function startLearn(page: Page, root: string) {
  await openTrainer(page, root)
  await page.locator(`.pack[data-pack="${pack.id}"]`).getByRole('button', { name: /^Learn/ }).click()
  await expect(session(page)).toHaveAttribute('data-state', 'watch')
  await expect(session(page)).toHaveAttribute('data-mode', 'learn')
}

test('Learn walks a line with ideas and a green arrow, then the owner plays it back from memory', async ({ page, root }) => {
  await startLearn(page, root)
  await clearSounds(page)
  let steps = 0
  let owners = 0
  for (; steps < 60; steps++) {
    const fen = await fenOf(page)
    if ((await page.locator('#verdict').textContent()) === 'Line complete') break
    if (ownerToMove(fen)) {
      const edge = expected(pack, fen)
      owners++
      await expect(arrows(page)).toHaveCount(1)
      await expect(page.locator('#verdict')).toContainText(edge.san)
      if (edge.idea) await expect(page.locator('#comment')).toHaveText(edge.idea)
    } else {
      await expect(arrows(page)).toHaveCount(0)
    }
    await page.keyboard.press('ArrowRight')
    await expect(session(page)).not.toHaveAttribute('data-fen', fen)
    await page.waitForTimeout(100)
  }
  expect(owners).toBeGreaterThan(0)
  expect((await sounds(page)).length).toBeGreaterThan(0)
  const end = await fenOf(page)
  await expect(page.locator('#comment')).toHaveText(pack.nodes[key(end)]!.plan!)
  await expect(page.locator('#recall')).toHaveClass(/primary/)
  await expect(page.locator('#move-input')).toBeDisabled()
  await expect(page.locator('#move-form button')).toBeDisabled()
  await shot(page, 'learn-1280')

  // Arrow keys step back and forth, Home goes to the start.
  await page.keyboard.press('ArrowLeft')
  await expect(session(page)).not.toHaveAttribute('data-fen', end)
  await expect(page.locator('#move-input')).toBeEnabled()
  await page.keyboard.press('End')
  await expect(session(page)).toHaveAttribute('data-fen', end)
  await page.keyboard.press('Home')
  await expect(page.locator('.moves button')).toHaveCount(0)

  // Play it back without arrows.
  await page.locator('#recall').click()
  await expect(session(page)).toHaveAttribute('data-state', /owner|opponent/)
  const first = await ownerTurn(page)
  expect(ownerToMove(first)).toBe(true)
  await expect(arrows(page)).toHaveCount(0)
  await finishLine(page, pack)
  await expect(page.locator('#verdict')).toHaveText('Line learned')
  await expect(page.locator('.moves button.ok')).toHaveCount(owners)
  await page.keyboard.press('Escape')
  await expect(page.locator(`.pack[data-pack="${pack.id}"]`)).toHaveAttribute('data-learned', String(owners))
})

test('Learn: the arrowed move can be played on the board, and a recall mistake is corrected', async ({ page, root }) => {
  await startLearn(page, root)
  // Step to the first owner move.
  for (let i = 0; i < 4 && !ownerToMove(await fenOf(page)); i++) await page.keyboard.press('ArrowRight')
  const fen = await fenOf(page)
  await play(page, expected(pack, fen).uci, black)
  await expect(session(page)).not.toHaveAttribute('data-fen', fen)
  await expect(page.locator('.moves button')).not.toHaveCount(0)

  await page.locator('#recall').click()
  const start = await ownerTurn(page)
  await play(page, wrongMove(pack, start), black)
  await expect(page.locator('#verdict')).toHaveText('Not this one')
  await expect(page.locator('#comment')).toContainText(expected(pack, start).san)
  await expect(session(page)).toHaveAttribute('data-state', 'owner')
  await expect(page.locator('#board square.hint')).toHaveCount(1)
  await play(page, expected(pack, start).uci, black)
  await ownerTurn(page, start)
  await expect(page.locator('#prompt')).toContainText(black ? 'White played' : 'Black played')
  const reply = await page.locator('.moves button').last().getAttribute('data-san')
  await expect(page.locator('#prompt')).toContainText(reply!)
  await expect(page.locator('.moves button.miss')).toHaveCount(1)
})

test('Learn deep link starts at the linked position', async ({ page, root }) => {
  const rootKey = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
  const first = pack.nodes[rootKey]!.moves[0]!
  const reply = pack.nodes[first.next]!.moves.find((e) => !e.inactive && !e.disabled)!
  await openTrainer(page, root, `?pack=${pack.id}&path=${first.uci}.${reply.uci}&mode=learn`)
  await expect(session(page)).toHaveAttribute('data-state', 'watch')
  expect(key(await fenOf(page))).toBe(reply.next)
  await expect(page.locator('.moves button')).toHaveCount(2)
})
