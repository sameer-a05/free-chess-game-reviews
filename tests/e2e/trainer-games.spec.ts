// Repertoire report on the trainer home, with intercepted public archives.
// The games are derived from the packs in the build (or the UI's Alapin fixture when none
// is built): the White pack that answers 1.e4 c5, its own move there, an owner deviation,
// an opponent reply it does not cover (2...a5 when free) and a first reply that no White
// pack covers (1...e6 when free). The players and games are invented.
import { existsSync } from 'node:fs'
import type { BrowserContext, Page } from '@playwright/test'
import { Chess } from 'chess.js'
import type { Pack } from '../../src/trainer/types'
import { test, expect } from './extension'
import { builtPacks, key } from './trainer-helpers'
import { OWNER, chesscomGame, lichessRecord, ndjson } from '../trainer/games-fixtures'

// TRAINER_GAMES_PAGE lets a local harness page stand in during isolated development.
const PAGE = process.env.TRAINER_GAMES_PAGE ?? '/trainer.html'
test.skip(!existsSync('.output/chrome-mv3' + PAGE), 'The trainer page is not built.')

const fenOf = (path: string[]) => {
  const board = new Chess()
  for (const uci of path) board.move(uci)
  return board.fen()
}
const stored = (pack: Pack, path: string[]) => new Set(pack.nodes[key(fenOf(path))]?.moves.map((e) => e.uci) ?? [])
const active = (pack: Pack, path: string[]) =>
  pack.nodes[key(fenOf(path))]?.moves.find((e) => !e.inactive && !e.disabled)

/** A legal move at `path` that `taken` does not contain, `preferred` first. */
function free(path: string[], taken: Set<string>, preferred: string) {
  const legal = new Chess(fenOf(path)).moves({ verbose: true }).filter((m) => !m.promotion).map((m) => m.lan)
  return legal.includes(preferred) && !taken.has(preferred) ? preferred : legal.find((uci) => !taken.has(uci))!
}

/** SAN moves for a route, then any of `tail` that are legal in turn (keeps games a few plies longer). */
function sans(path: string[], ...tail: string[]) {
  const board = new Chess()
  const out = path.map((uci) => board.move(uci).san)
  for (const uci of tail) {
    try {
      out.push(board.move(uci).san)
    } catch {
      break
    }
  }
  return out.join(' ')
}

const white = builtPacks().filter((p) => p.color === 'w')
const pack = white.find((p) => active(p, [])?.uci === 'e2e4' && stored(p, ['e2e4']).has('c7c5') && active(p, ['e2e4', 'c7c5']))
const OPEN = ['e2e4', 'c7c5']
const own = pack && active(pack, OPEN)!
const deviation = pack && free(OPEN, stored(pack, OPEN), 'g1f3')
const reply = pack && own && free([...OPEN, own.uci], stored(pack, [...OPEN, own.uci]), 'a7a5')
const covered = new Set(white.flatMap((p) => [...stored(p, ['e2e4'])]))
const gap = free(['e2e4'], covered, 'e7e6')
const sanAt = (path: string[], uci: string) => new Chess(fenOf(path)).move(uci).san

test.skip(!pack, 'No White pack in the build answers 1.e4 c5.')

const name = OWNER.toLowerCase()
const chesscom = pack
  ? [
      chesscomGame(301, sans([...OPEN, deviation!], 'd7d6', 'd2d4'), 'w'),
      chesscomGame(302, sans(['e2e4', gap], 'd2d4', 'd7d5'), 'w'),
      chesscomGame(303, sans([...OPEN, own!.uci, reply!], 'd2d4'), 'w'),
    ]
  : []
const lichess = pack ? [lichessRecord('abcdefgh', sans([...OPEN, deviation!], 'e7e6'), 'w')] : []

/** Serves the invented archives and records every archive request. */
async function archives(context: BrowserContext) {
  const requests: string[] = []
  await context.route(/^https:\/\/(api\.chess\.com|lichess\.org)\//, (route) => {
    const url = route.request().url()
    requests.push(url)
    if (url.startsWith(`https://api.chess.com/pub/player/${name}/games/`)) {
      const current = url.endsWith(new Date().toISOString().slice(0, 7).replace('-', '/'))
      const games = current ? chesscom.map((g) => ({ ...g, end_time: Math.floor(Date.now() / 1000) - 600 + (g.end_time % 100) })) : []
      return route.fulfill({ json: { games } })
    }
    if (url.startsWith(`https://lichess.org/api/games/user/${name}?`))
      return route.fulfill({ contentType: 'application/x-ndjson', body: ndjson(lichess) })
    return route.fulfill({ status: 404, body: '' })
  })
  return requests
}

/** Opens the trainer home; the UI's fixture flag only matters when no pack is built. */
async function openHome(page: Page, root: string, username?: string) {
  await page.goto(root + PAGE)
  await page.evaluate(
    (username) => (globalThis as any).chrome.storage.local.set({ 'trainer.fixture.v1': true, ...(username ? { username } : {}) }),
    username,
  )
  await page.reload()
  return page.locator('.games-report')
}

async function checkGames(page: Page, root: string) {
  const report = await openHome(page, root, OWNER)
  await report.getByRole('button', { name: 'Check recent games' }).click()
  await expect(report.getByRole('status').first()).toContainText('Checked 3 games')
  await report.getByText('Detailed report').click()
  return report
}

const overlays = (page: Page) =>
  page.evaluate(async () => {
    const all = (await (globalThis as any).chrome.storage.local.get(null)) as Record<string, unknown>
    return Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('trainer.overlay.v1.'))) as Record<
      string,
      { added: Record<string, string[]>; active: Record<string, string> }
    >
  })

test('reads archives only on request, adds up and makes departures due once', async ({ context, page, root }) => {
  const requests = await archives(context)
  const report = await openHome(page, root)
  const check = report.getByRole('button', { name: 'Check recent games' })
  await expect(report).toContainText('Save your Chess.com username')
  await expect(check).toBeDisabled()

  await page.evaluate((username) => (globalThis as any).chrome.storage.local.set({ username }), OWNER)
  // The popup can save a name while the trainer is already open.
  await expect(check).toBeEnabled()
  await expect(report).toContainText('when you press the button')
  expect(requests).toEqual([])

  await check.click()
  await expect(report.getByRole('status').first()).toContainText('Checked 3 games')
  expect(requests.every((url) => url.startsWith(`https://api.chess.com/pub/player/${name}/games/`))).toBe(true)
  await expect(report.locator('.gr-summary')).toContainText('White: ')

  await report.getByText('Detailed report').click()
  for (const row of await report.locator('.gr-coverage tbody tr').all()) {
    const cells = (await row.locator('td').allTextContents()).map((t) => parseInt(t, 10))
    expect(cells[1]! + cells[2]! + cells[3]!).toBe(cells[0])
  }
  await expect(report.locator('.gr-coverage tr[data-color="w"] td').first()).toHaveText('3')
  await expect(report.locator('li[data-kind="gap"]')).toContainText([`1.e4 ${sanAt(['e2e4'], gap)}`])
  await expect(report.locator('li[data-kind="opponent"]')).toContainText([`2...${sanAt([...OPEN, own!.uci], reply!)}`])
  const owner = report.locator('li[data-kind="owner"]')
  await expect(owner).toHaveCount(1)
  await expect(owner).toContainText(`you played 2.${sanAt(OPEN, deviation!)}; your line is 2.${own!.san}`)

  const history = async () =>
    (await page.evaluate(() => (globalThis as any).chrome.storage.local.get('trainer.history.v1')))['trainer.history.v1'] as {
      seen: string[]
      cards: Record<string, { uci: string; due: number }>
    }
  const first = await history()
  expect(first.seen).toEqual(['chesscom:301'])
  expect(Object.values(first.cards).filter((c) => c.uci === own!.uci && c.due <= Date.now())).toHaveLength(1)

  // Scheduling from the report updates Home in place, including its global action.
  await expect(page.locator('#drill-due')).toBeEnabled()
  await expect(page.locator('#drill-due .count')).toHaveText('1')
  await expect(page.locator(`.pack[data-pack="${pack!.id}"]`)).toHaveAttribute('data-due', '1')
  await expect(report.locator('.gr-details')).toHaveAttribute('open', '')

  // The snapshot survives a reload without any archive traffic.
  const before = requests.length
  await page.reload()
  await expect(report.locator('.gr-summary')).toContainText('White: ')
  expect(requests).toHaveLength(before)

  // An optional Lichess account joins the next refresh; the due card is not duplicated.
  await report.getByText('Detailed report').click()
  await report.getByLabel('Lichess username (optional)').fill(OWNER)
  await report.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(report.getByRole('status').first()).toContainText('Lichess username saved')
  await check.click()
  await expect(report.getByRole('status').first()).toContainText('Checked 4 games')
  expect(requests.some((url) => url.startsWith(`https://lichess.org/api/games/user/${name}?`))).toBe(true)
  const second = await history()
  expect(second.seen).toEqual(['chesscom:301', 'lichess:abcdefgh'])

  // Clearing the name removes its games from storage and from the open report.
  const total = report.locator('.gr-coverage tr[data-color="w"] td').first()
  await expect(total).toHaveText('4')
  await report.getByLabel('Lichess username (optional)').fill('')
  await report.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(report.getByRole('status').first()).toContainText('Lichess username removed')
  await expect(total).toHaveText('3')
  expect(Object.keys(second.cards)).toEqual(Object.keys(first.cards))

  // The detailed report stays open across the refresh.
  await report.locator('li[data-kind="owner"]').first().getByRole('button', { name: 'Drill' }).click()
  await expect.poll(() => page.url()).toMatch(new RegExp(`[?&]path=${OPEN.join('\\.')}(&|$)`))
  expect(page.url()).toMatch(/[?&]mode=drill(&|$)/)
})

test('Add this reply stores the opponent reply and opens the editor on it', async ({ context, page, root }) => {
  await archives(context)
  const report = await checkGames(page, root)
  const path = [...OPEN, own!.uci, reply!]
  await report.locator('li[data-kind="opponent"]').filter({ hasText: `2...${sanAt([...OPEN, own!.uci], reply!)}` })
    .getByRole('button', { name: 'Add this reply' }).click()

  await expect.poll(() => page.url()).toMatch(new RegExp(`[?&]path=${path.join('\\.')}(&|$)`))
  expect(page.url()).toMatch(new RegExp(`[?&]pack=${pack!.id}(&|$)`))
  expect(page.url()).toMatch(/[?&]mode=edit(&|$)/)
  await expect(page.locator('.session')).toHaveAttribute('data-mode', 'edit')
  // The owner is to move after the new reply, and nothing is stored there yet.
  await expect(page.locator('#choices-title')).toHaveText('Your move here')
  await expect(page.locator('#choices li[data-uci]')).toHaveCount(0)

  const saved = (await overlays(page))['trainer.overlay.v1.' + pack!.id]
  expect(saved?.added[key(fenOf([...OPEN, own!.uci]))]).toEqual([reply])
  // The added reply is part of the pack after a reload, so the deep link still opens.
  await page.reload()
  await expect(page.locator('.session')).toHaveAttribute('data-mode', 'edit')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator(`#choices li[data-uci="${reply}"]`)).toHaveAttribute('data-state', 'on')
})

test('Add a line stores an uncovered first reply and a checked answer', async ({ context, page, root }) => {
  await archives(context)
  const report = await checkGames(page, root)
  const row = report.locator('li[data-kind="gap"]').filter({ hasText: `1.e4 ${sanAt(['e2e4'], gap)}` })
  await row.getByRole('button', { name: 'Add a line' }).click()

  // Local Stockfish checks the owner's usual answer (2.d4 in these games) or picks its own,
  // then the editor opens on the new reply.
  const path = ['e2e4', gap]
  await expect.poll(() => page.url(), { timeout: 90000 }).toMatch(new RegExp(`[?&]path=${path.join('\\.')}(&|$)`))
  expect(page.url()).toMatch(/[?&]mode=edit(&|$)/)
  await expect(page.locator('.session')).toHaveAttribute('data-mode', 'edit')
  await expect(page.locator('#choices-title')).toHaveText('Your move here')

  const all = await overlays(page)
  const [id, saved] = Object.entries(all).find(([, o]) => o.added[key(fenOf(['e2e4']))]?.includes(gap)) ?? []
  expect(id, 'an overlay holds the new reply').toBeTruthy()
  const answer = saved!.added[key(fenOf(path))]
  expect(answer).toHaveLength(1)
  expect(new Chess(fenOf(path)).moves({ verbose: true }).map((m) => m.lan)).toContain(answer![0])
  await expect(page.locator(`#choices li[data-uci="${answer![0]}"]`)).toHaveAttribute('data-state', 'active')
  expect(page.url()).toMatch(new RegExp(`[?&]pack=${id!.slice('trainer.overlay.v1.'.length)}(&|$)`))
})

test('leaving Home while Add a line is checking stops it: no edit, no jump to the editor', async ({ context, page, root }) => {
  await archives(context)
  const report = await checkGames(page, root)
  await expect(report.locator('li[data-kind="gap"]').getByRole('button', { name: 'Add a line' }).first()).toBeEnabled()
  // Both clicks in one task, so Drill always wins the race against the engine check.
  await page.evaluate((id) => {
    document.querySelector<HTMLButtonElement>('.games-report li[data-kind="gap"] button')!.click()
    document.querySelector<HTMLButtonElement>(`.pack[data-pack="${id}"] button[data-mode="drill"]`)!.click()
  }, pack!.id)
  await expect(page.locator('.session')).toHaveAttribute('data-mode', 'drill')
  const drill = page.url()
  expect(drill).toMatch(/[?&]mode=drill(&|$)/)
  // Well past the time the engine check takes on this page (about a second).
  await page.waitForTimeout(5000)
  expect(page.url()).toBe(drill)
  await expect(page.locator('.session')).toHaveAttribute('data-mode', 'drill')
  const all = await overlays(page)
  expect(Object.values(all).some((o) => o.added?.[key(fenOf(['e2e4']))]?.includes(gap))).toBe(false)
})

test('an open report drops the previous player when the popup switches accounts', async ({ context, page, root }) => {
  const requests = await archives(context)
  const report = await checkGames(page, root)
  const before = requests.length
  await page.evaluate(() => (globalThis as any).chrome.storage.local.set({ username: 'different_user' }))
  await expect(report.locator('.gr-meta')).toContainText('different_user')
  await expect(report.locator('.gr-meta')).not.toContainText('3 games')
  await expect(report.locator('li[data-kind]')).toHaveCount(0)
  expect(requests.length).toBe(before)
})
