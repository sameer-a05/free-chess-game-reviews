// Every bundled pack, White and Black: its Home card and one full drill line. Runs on whichever
// packs the build contains.
import { test, expect } from './extension'
import { builtPacks, finishLine, key, openTrainer, ownerTurn, session, shot } from './trainer-helpers'

const packs = builtPacks()

test('home lists every bundled pack once, White packs before Black', async ({ page, root }) => {
  await openTrainer(page, root)
  const ids = await page.locator('.pack').evaluateAll((cards) => cards.map((c) => (c as HTMLElement).dataset.pack))
  expect(ids).toEqual(packs.map((p) => p.id))
})

for (const pack of packs) {
  test(`${pack.id}: a full drill line ends with its plan`, async ({ page, root }) => {
    await openTrainer(page, root)
    const card = page.locator(`.pack[data-pack="${pack.id}"]`)
    const cards = Object.entries(pack.nodes).filter(([k, n]) => k.split(' ')[1] === pack.color && n.moves.some((e) => !e.inactive))
    await expect(card).toContainText(`${cards.length} positions`)
    await card.getByRole('button', { name: /^Drill/ }).click()
    const first = await ownerTurn(page)
    expect(first.split(' ')[1]).toBe(pack.color)
    const end = await finishLine(page, pack)
    await expect(page.locator('#verdict')).toHaveText('Line complete')
    await expect(page.locator('#comment')).toHaveText(pack.nodes[key(end)]!.plan!)
    await expect(session(page)).toHaveAttribute('data-state', 'done')
    await shot(page, `drill-${pack.id}-1280`)
  })
}
