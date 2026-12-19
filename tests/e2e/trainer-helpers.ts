// Shared helpers for the trainer page tests (UI agent).
import type { Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import type { Pack } from '../../src/trainer/types'
import { fixturePack } from '../../src/trainer/ui/fixture'
import { expect } from './extension'

const IDS = ['vienna', 'fantasy', 'alapin', 'kid', 'caro']

/** The packs the build contains, in registry order, or the test fixture when none is built. */
export function builtPacks(): Pack[] {
  const found = IDS.map((id) => `src/trainer/repertoires/${id}.json`)
    .filter((file) => existsSync(file))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')) as Pack)
  return found.length ? found : [fixturePack]
}
export const firstPack = () => builtPacks()[0]!

export const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

/** The active repertoire move at an owner-to-move position. */
export function expected(pack: Pack, fen: string) {
  const edge = pack.nodes[key(fen)]?.moves.find((e) => !e.inactive && !e.disabled)
  if (!edge) throw new Error('No repertoire move at ' + fen)
  return edge
}

/** Any legal move that is not the repertoire move. */
export function wrongMove(pack: Pack, fen: string) {
  const right = expected(pack, fen).uci
  const move = new Chess(fen).moves({ verbose: true }).find((m) => m.lan !== right && !m.promotion)
  return move!.lan
}

export type Entry = { event: string; at: number; status: string }
export const sounds = (page: Page) =>
  page.evaluate(() => ((globalThis as { __fcrSounds?: Entry[] }).__fcrSounds ?? []).filter((e) => e.status === 'played').map((e) => e.event))
export const clearSounds = (page: Page) => page.evaluate(() => void ((globalThis as { __fcrSounds?: Entry[] }).__fcrSounds = []))

/** Opens the trainer with a clean profile. The fixture flag only matters when no pack is built. */
export async function openTrainer(page: Page, root: string, search = '') {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(root + '/trainer.html')
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ 'trainer.fixture.v1': true }))
  await page.goto(root + '/trainer.html' + search)
}

export const session = (page: Page) => page.locator('.session')

/** Waits until it is the owner's move at a position other than `previous`. */
export async function ownerTurn(page: Page, previous?: string) {
  await expect(session(page)).toHaveAttribute('data-state', /owner|done/)
  if (previous) await expect(session(page)).not.toHaveAttribute('data-fen', previous)
  await expect(session(page)).toHaveAttribute('data-state', /owner|done/)
  return (await session(page).getAttribute('data-fen'))!
}

/** Plays a UCI move on the board by clicking the two squares. */
export async function play(page: Page, uci: string, black = false) {
  const box = (await page.locator('#board').boundingBox())!
  const center = (sq: string) => {
    const file = sq.charCodeAt(0) - 97
    const rank = Number(sq[1])
    const x = black ? 7 - file : file
    const y = black ? rank - 1 : 8 - rank
    return [box.x + ((x + 0.5) * box.width) / 8, box.y + ((y + 0.5) * box.height) / 8] as const
  }
  await page.mouse.click(...center(uci.slice(0, 2)))
  await page.mouse.click(...center(uci.slice(2, 4)))
}

/** Plays the repertoire move for every owner turn until the line ends. Returns the final FEN. */
export async function finishLine(page: Page, pack: Pack) {
  let fen = await ownerTurn(page)
  for (let guard = 0; guard < 60; guard++) {
    if ((await session(page).getAttribute('data-state')) === 'done') return fen
    await play(page, expected(pack, fen).uci, pack.color === 'b')
    fen = await ownerTurn(page, fen)
  }
  throw new Error('Line did not end')
}

/** Writes docs/screenshots/trainer-<name>.png only when TRAINER_SCREENSHOTS=1, so routine runs
 * in other worktrees leave the committed screenshots alone. */
export async function shot(page: Page, name: string) {
  if (process.env.TRAINER_SCREENSHOTS === '1') await page.screenshot({ path: `docs/screenshots/trainer-${name}.png` })
}
