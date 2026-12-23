// T5: repertoire editor (plan 5). Edits are stored as the logic overlay in chrome.storage.local.
import type { Page } from '@playwright/test'
import { Chess } from 'chess.js'
import type { Pack } from '../../src/trainer/types'
import { test, expect } from './extension'
import { firstPack, openTrainer, play, session, shot } from './trainer-helpers'

const pack = firstPack()
const black = pack.color === 'b'
const ROOT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
const active = (p: Pack, k: string) => p.nodes[k]?.moves.find((e) => !e.inactive && !e.disabled)

/** Positions along the pack's main path: [path, fen, key, ownerToMove]. */
function mainPath() {
  const out: { path: string[]; fen: string; owner: boolean }[] = []
  const board = new Chess()
  let k = ROOT
  const path: string[] = []
  for (let i = 0; i < 30; i++) {
    const edge = active(pack, k)
    if (!edge) break
    out.push({ path: [...path], fen: board.fen(), owner: board.turn() === pack.color })
    board.move(edge.uci)
    path.push(edge.uci)
    k = edge.next
  }
  return out
}
const positions = mainPath()
const ownerAt = positions.find((p) => p.owner)!
const opponentAt = positions.find((p) => !p.owner)!

/** A legal move not stored at the position. */
function newMove(fen: string, path: string[]) {
  const k = fen.split(' ').slice(0, 4).join(' ')
  const stored = new Set(pack.nodes[k]?.moves.map((e) => e.uci))
  void path
  return new Chess(fen).moves({ verbose: true }).find((m) => !stored.has(m.lan) && !m.promotion && !m.captured)!
}

/** A piece move to a square an enemy pawn attacks, along the main path: a clear engine warning. */
function blunder() {
  for (const p of positions.filter((x) => x.owner)) {
    const board = new Chess(p.fen)
    for (const m of board.moves({ verbose: true })) {
      if (m.piece === 'p' || m.piece === 'k' || m.captured || m.promotion) continue
      board.move(m.lan)
      const hit = board.moves({ verbose: true }).some((r) => r.piece === 'p' && r.to === m.to)
      board.undo()
      if (hit) return { ...p, move: m }
    }
  }
  throw new Error('No blunder found')
}

const link = (path: string[]) => `?pack=${pack.id}${path.length ? '&path=' + path.join('.') : ''}&mode=edit`
const row = (page: Page, uci: string) => page.locator(`#choices li[data-uci="${uci}"]`)
const overlay = (page: Page) =>
  page.evaluate(async (name) => (await (globalThis as any).chrome.storage.local.get(name))[name], 'trainer.overlay.v1.' + pack.id)

test('choose a stored alternative after playing a new move', async ({ page, root }) => {
  await openTrainer(page, root, link(ownerAt.path))
  await expect(session(page)).toHaveAttribute('data-mode', 'edit')
  const old = active(pack, ownerAt.fen.split(' ').slice(0, 4).join(' '))!
  await expect(row(page, old.uci)).toHaveAttribute('data-state', 'active')
  const move = newMove(ownerAt.fen, ownerAt.path)
  await play(page, move.lan, black)
  // The new move is saved and the editor follows it.
  await expect(page.locator('#prompt')).toHaveText('This is now your move here.')
  await expect(page.locator('#warning')).toHaveClass(/warn|fine/, { timeout: 60000 })
  await page.keyboard.press('ArrowLeft')
  await expect(row(page, move.lan)).toHaveAttribute('data-state', 'active')
  await expect(row(page, old.uci)).toHaveAttribute('data-state', 'stored')
  await row(page, old.uci).getByRole('button', { name: /^Use/ }).click()
  await expect(row(page, old.uci)).toHaveAttribute('data-state', 'active')
  await expect(row(page, move.lan)).toHaveAttribute('data-state', 'stored')
  // Survives a reload.
  await page.reload()
  await expect(row(page, move.lan)).toHaveAttribute('data-state', 'stored')
})

test('a much worse new move gets a non-blocking engine warning', async ({ page, root }) => {
  const bad = blunder()
  await openTrainer(page, root, link(bad.path))
  await play(page, bad.move.lan, black)
  await expect(page.locator('#warning')).toHaveClass('warn', { timeout: 60000 })
  await expect(page.locator('#warning')).toContainText('pawns worse than')
  await shot(page, 'editor-1280')
  // Not blocked: it is the active move now.
  await page.keyboard.press('ArrowLeft')
  await expect(row(page, bad.move.lan)).toHaveAttribute('data-state', 'active')
})

test('add an opponent reply and turn a line off', async ({ page, root }) => {
  await openTrainer(page, root)
  const card = page.locator(`.pack[data-pack="${pack.id}"]`)
  const total = Number(await card.getAttribute('data-total'))
  await card.getByRole('button', { name: /^Edit repertoire/ }).click()
  await expect(session(page)).toHaveAttribute('data-mode', 'edit')
  await page.goto(root + '/trainer.html' + link(opponentAt.path))
  const reply = newMove(opponentAt.fen, opponentAt.path)
  await play(page, reply.lan, black)
  await expect(page.locator('#prompt')).toContainText('Reply added')
  await page.keyboard.press('ArrowLeft')
  await expect(row(page, reply.lan)).toHaveAttribute('data-state', 'on')
  expect(await overlay(page)).toBeTruthy()

  const first = active(pack, opponentAt.fen.split(' ').slice(0, 4).join(' '))!
  await row(page, first.uci).getByRole('button', { name: /^Turn off/ }).click()
  await expect(row(page, first.uci)).toHaveAttribute('data-state', 'off')
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  expect(Number(await card.getAttribute('data-total'))).toBeLessThan(total)
  // Turn it back on from a deep link through the switched-off edge.
  await page.goto(root + '/trainer.html' + link([...opponentAt.path, first.uci]))
  await expect(session(page)).toHaveAttribute('data-mode', 'edit')
  await page.keyboard.press('ArrowLeft')
  await row(page, first.uci).getByRole('button', { name: /^Turn on/ }).click()
  await expect(row(page, first.uci)).toHaveAttribute('data-state', 'on')
})

test('PGN export and import round trip, and Reset this repertoire', async ({ page, root }) => {
  await openTrainer(page, root, link(opponentAt.path))
  const reply = newMove(opponentAt.fen, opponentAt.path)
  await play(page, reply.lan, black)
  await expect(page.locator('#prompt')).toContainText('Reply added')
  await page.keyboard.press('ArrowLeft')

  await page.locator('#export').click()
  const pgn = await page.locator('#pgn-out').inputValue()
  expect(pgn).toContain(reply.san)
  await page.locator('.editor-dialog .close').click()

  await page.locator('#reset').click()
  await page.locator('#reset-confirm').click()
  await expect(page.locator('#prompt')).toHaveText('Repertoire reset to the bundled version.')
  await expect(row(page, reply.lan)).toHaveCount(0)
  expect(await overlay(page)).toBeUndefined()

  await page.locator('#import').click()
  await page.locator('#pgn-in').fill(pgn)
  await page.locator('#import-form button').click()
  await expect(page.locator('#prompt')).toHaveText('PGN imported.')
  await expect(row(page, reply.lan)).toHaveCount(1)

  // A broken PGN is refused with a readable message and changes nothing.
  await page.locator('#import').click()
  await page.locator('#pgn-in').fill('1. e4 e5 2. Ke3 Ke6 3. Qh9')
  await page.locator('#import-form button').click()
  await expect(page.locator('#import-error')).toBeVisible()
  await expect(page.locator('#import-error')).not.toBeEmpty()
})

test('edit links reject paths that are not in the pack', async ({ page, root }) => {
  await openTrainer(page, root, `?pack=${pack.id}&path=h2h4.h7h5&mode=edit`)
  await expect(page.locator('#notice')).toBeVisible()
  await expect(session(page)).toHaveCount(0)
})

test('every line turned off: Drill and Learn explain instead of failing', async ({ page, root }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await openTrainer(page, root, link([]))
  await expect(session(page)).toHaveAttribute('data-mode', 'edit')
  // Turn off every move at the start position.
  for (;;) {
    const on = page.locator('#choices li:not([data-state="off"])')
    if (!(await on.count())) break
    const uci = (await on.first().getAttribute('data-uci'))!
    await on.first().getByRole('button', { name: /^Turn off/ }).click()
    await expect(row(page, uci)).toHaveAttribute('data-state', 'off')
  }
  await page.goto(root + `/trainer.html?pack=${pack.id}&mode=drill`)
  await expect(page.locator('#verdict')).toHaveText('No lines to drill')
  await expect(page.locator('#comment')).toContainText('Edit repertoire')
  await expect(page.locator('#hint')).toBeDisabled()
  await page.keyboard.press('Space')
  await expect(page.locator('#verdict')).toHaveText('No lines to drill')
  await page.goto(root + `/trainer.html?pack=${pack.id}&mode=learn`)
  await expect(page.locator('#verdict')).toHaveText('Nothing to learn here')
  await expect(page.locator('#recall')).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Space')
  await expect(page.locator('#verdict')).toHaveText('Nothing to learn here')
  // Home still renders with zero positions.
  await page.goto(root + '/trainer.html')
  await expect(page.locator(`.card.pack[data-pack="${pack.id}"]`)).toHaveAttribute('data-total', '0')
  expect(errors).toEqual([])
})

test('edit the idea of your move: shown in the editor and in Learn, kept as text', async ({ page, root }) => {
  await openTrainer(page, root, link(ownerAt.path))
  const k = ownerAt.fen.split(' ').slice(0, 4).join(' ')
  const mine = active(pack, k)!
  const text = '<b>Grab space</b> & keep the c-pawn back.'
  await row(page, mine.uci).getByRole('button', { name: /(Edit|Add) the idea/ }).click()
  const dialog = page.locator('dialog.editor-dialog')
  await expect(dialog.locator('#idea-in')).toBeFocused()
  await expect(dialog.locator('#idea-in')).toHaveValue(mine.idea ?? '')
  await dialog.locator('#idea-in').fill(text)
  await dialog.getByRole('button', { name: 'Save idea' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row(page, mine.uci).locator('.idea')).toHaveText(text)
  await expect(row(page, mine.uci)).toHaveAttribute('data-state', 'active')
  expect((await overlay(page)).ideas).toBeTruthy()
  // Learn shows it as plain text at that position.
  await page.goto(root + `/trainer.html?pack=${pack.id}${ownerAt.path.length ? '&path=' + ownerAt.path.join('.') : ''}&mode=learn`)
  await expect(page.locator('#comment')).toHaveText(text)
  await expect(page.locator('#comment b')).toHaveCount(0)
  // An empty idea removes it.
  await page.goto(root + '/trainer.html' + link(ownerAt.path))
  await row(page, mine.uci).getByRole('button', { name: /Edit the idea/ }).click()
  await page.locator('#idea-in').fill('')
  await page.getByRole('button', { name: 'Save idea' }).click()
  await expect(page.locator('#prompt')).toContainText('removed')
  await expect(row(page, mine.uci).locator('.idea')).toHaveCount(0)
})

test('a rejected edit restores the board and never claims the move was saved', async ({ page, root }) => {
  await openTrainer(page, root, link(ownerAt.path))
  await expect(session(page)).toHaveAttribute('data-fen', ownerAt.fen)
  const move = newMove(ownerAt.fen, ownerAt.path)
  const board = page.locator('#board cg-board')
  const pieces = () => board.locator('piece').evaluateAll((nodes) =>
    nodes.map((node) => node.className + (node as HTMLElement).style.transform).sort())
  const before = await pieces()
  expect(before.length).toBeGreaterThan(0)
  await page.evaluate(() => {
    ;(globalThis as any).chrome.storage.local.set = async () => { throw new Error('Storage full') }
  })
  await play(page, move.lan, black)
  await expect(page.locator('#verdict')).toHaveText('Could not change that')
  await expect(page.locator('#comment')).toHaveText('Storage full')
  await expect(page.locator('#warning')).toBeHidden()
  await expect.poll(pieces).toEqual(before)
  expect(await overlay(page)).toBeUndefined()
})

test('finishing a pending edit cannot navigate away from Home', async ({ page, root }) => {
  await openTrainer(page, root, link(ownerAt.path))
  await expect(session(page)).toHaveAttribute('data-fen', ownerAt.fen)
  const move = newMove(ownerAt.fen, ownerAt.path)
  await page.evaluate(() => {
    const world = globalThis as any
    const local = world.chrome.storage.local
    const set = local.set.bind(local)
    local.set = async (values: object) => {
      await new Promise((resolve) => { world.resumeEdit = resolve })
      return set(values)
    }
  })
  await play(page, move.lan, black)
  await page.waitForFunction(() => !!(globalThis as any).resumeEdit)
  await page.locator('#back').click()
  await expect(page.locator('.home')).toBeVisible()
  await page.evaluate(() => (globalThis as any).resumeEdit())
  await expect.poll(() => overlay(page)).toBeTruthy()
  await expect(page).toHaveURL(root + '/trainer.html')
})
