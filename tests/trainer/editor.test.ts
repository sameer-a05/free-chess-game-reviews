import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  OVERLAY_PREFIX,
  ROOT,
  applyOverlay,
  cards,
  diffOverlay,
  edit,
  editPack,
  emptyHistory,
  emptyOverlay,
  isDue,
  lines,
  loadPacks,
  nodeAt,
  pickLine,
  progress,
  resetPack,
  sanitizeOverlay,
  schedule,
  targets,
  toggleLine,
  togglePack,
  validatePack,
  walk,
} from '../../src/trainer/lib'
import type { Pack } from '../../src/trainer/types'
import { add, alapin, deepFreeze, fixture, memoryStorage, uci } from './logic-fixture'

const STORE = `${OVERLAY_PREFIX}alapin`
let storage: ReturnType<typeof memoryStorage>
let base: Pack

beforeEach(() => {
  storage = memoryStorage()
  vi.stubGlobal('navigator', {})
  base = deepFreeze(alapin())
})
afterEach(() => vi.unstubAllGlobals())

const afterC5 = uci('e4 c5')
const afterC3 = uci('e4 c5 c3')
const free = { dueFirst: false, mainOnly: false, includeRare: true }

it('loads bundled packs unchanged when there are no edits', async () => {
  expect(validatePack(base, true)).toEqual([])
  const [pack] = await loadPacks([base])
  expect(pack).toBe(base)
  expect(await loadPacks([])).toEqual([])
})

it('chooses a stored alternative, stores only that choice, and retires the old schedule', async () => {
  await loadPacks([base])
  const pos = walk(base, afterC5)!
  const history = emptyHistory()
  history.cards[pos] = schedule(undefined, 'c2c3', true, 0)
  expect(isDue(history, pos, 'c2c3', 2 * 86_400_000)).toBe(true)
  const learned = progress(base, history, 0).learned

  const pack = await edit(base, afterC5, 'g1f3')
  expect(storage.data[STORE]).toEqual({ ...emptyOverlay(), active: { [pos]: 'g1f3' } })
  const node = nodeAt(pack, afterC5)!
  expect(node.moves.map((e) => [e.uci, !!e.inactive])).toEqual([
    ['c2c3', true],
    ['g1f3', false],
  ])
  expect(targets(pack).get(pos)).toBe('g1f3')
  // Everything after 2.c3 is now unreachable in drills, but still stored for the editor.
  expect(lines(pack).every((l) => l.path[2] === 'g1f3')).toBe(true)
  expect(nodeAt(pack, afterC3)).toBeDefined()
  // The old card (for 2.c3) is stale: not due, not learned, and the next answer starts fresh.
  expect(isDue(history, pos, 'g1f3', 2 * 86_400_000)).toBe(false)
  expect(progress(pack, history, 0).learned).toBeLessThan(learned)
  expect(schedule(history.cards[pos], 'g1f3', true, 5)).toMatchObject({ streak: 1, lapses: 0 })
  // Choosing the bundled move again leaves nothing to store.
  const back = await edit(pack, afterC5, 'c2c3')
  expect(back).toEqual(base)
  expect(storage.data[STORE]).toBeUndefined()
})

it('adds a new owner move with its idea and makes it the only active move', async () => {
  await loadPacks([base])
  const path = uci('e4 c5 c3 e6 d4 d5')
  const pos = walk(base, path)!
  const pack = await edit(base, path, 'e4d5', '  Trade in the centre and play against the isolated pawn.  ')
  const node = nodeAt(pack, path)!
  expect(node.moves.filter((e) => !e.inactive).map((e) => e.uci)).toEqual(['e4d5'])
  expect(node.moves.find((e) => e.uci === 'e4d5')).toMatchObject({
    san: 'exd5',
    tag: 'main',
    weight: 0,
    idea: 'Trade in the centre and play against the isolated pawn.',
  })
  expect(storage.data[STORE]).toEqual({
    ...emptyOverlay(),
    active: { [pos]: 'e4d5' },
    added: { [pos]: ['e4d5'] },
    ideas: { [`${pos}|e4d5`]: 'Trade in the centre and play against the isolated pawn.' },
  })
  expect(cards(pack)).toContain(pos)
  expect(lines(pack).some((l) => l.path.join() === [...path, 'e4d5'].join())).toBe(true)
  expect(validatePack(pack, true)).toEqual([])
  // Editing only the idea of an existing move.
  const renamed = await edit(pack, path, 'e4d5', '')
  expect(nodeAt(renamed, path)!.moves.find((e) => e.uci === 'e4d5')!.idea).toBeUndefined()
})

it('adds an opponent reply the owner keeps facing, then a whole new line after it', async () => {
  await loadPacks([base])
  let pack = await edit(base, afterC3, 'g7g6')
  const reply = nodeAt(pack, afterC3)!.moves.find((e) => e.uci === 'g7g6')!
  // 10% of the 850 bundled games at this position, so it is not filtered out as rare.
  expect(reply).toMatchObject({ san: 'g6', tag: 'sideline', weight: 85 })
  expect(nodeAt(pack, [...afterC3, 'g7g6'])).toEqual({ moves: [] })
  const strict = { ...free, includeRare: false }
  expect(pickLine([pack], emptyHistory(), strict, 0, () => 0.999)?.path).toEqual([...afterC3, 'g7g6'])
  pack = await edit(pack, [...afterC3, 'g7g6'], 'd2d4', 'Take the whole centre.')
  pack = await edit(pack, [...afterC3, 'g7g6', 'd2d4'], 'c5d4')
  pack = await edit(pack, [...afterC3, 'g7g6', 'd2d4', 'c5d4'], 'c3d4', 'Recapture toward the centre.')
  const path = [...afterC3, 'g7g6', 'd2d4', 'c5d4', 'c3d4']
  expect(lines(pack).map((l) => l.path.join())).toContain(path.join())
  expect(cards(pack)).toContain(walk(pack, path.slice(0, -1)))
  // The stored overlay rebuilds the same pack on the next start.
  expect(await loadPacks([base])).toEqual([pack])
  // An opponent edit never touches owner choices.
  expect(validatePack(pack, true)).toEqual([])
})

it('turns a line off and on, and an empty overlay is removed from storage', async () => {
  await loadPacks([base])
  const path = uci('e4 c5 c3 Nf6')
  const off = await toggleLine(base, path, false)
  expect(nodeAt(off, afterC3)!.moves.find((e) => e.uci === 'g8f6')!.disabled).toBe(true)
  expect(lines(off).some((l) => l.path[3] === 'g8f6')).toBe(false)
  expect(lines(off).length).toBeLessThan(lines(base).length)
  expect(storage.data[STORE]).toMatchObject({ disabled: [`${walk(base, afterC3)}|g8f6`] })
  // Switched-off lines stay visible to the editor.
  expect(walk(off, [...path, 'e4e5'])).toBeDefined()
  const on = await toggleLine(off, path, true)
  expect(on).toEqual(base)
  expect(storage.data[STORE]).toBeUndefined()
  // Re-adding a switched-off reply in the editor switches it back on.
  await toggleLine(base, path, false)
  expect(await edit(base, afterC3, 'g8f6')).toEqual(base)
})

it('resets one repertoire without touching others or the bundled data', async () => {
  const other = { ...fixture(), id: 'vienna' }
  add(other, 'e4 e5 Nc3')
  deepFreeze(other)
  await loadPacks([base, other])
  await edit(base, afterC5, 'g1f3')
  await toggleLine(other, uci('e4 e5'), false)
  await resetPack('alapin')
  const [pack, vienna] = await loadPacks([base, other])
  expect(pack).toBe(base)
  expect(vienna).not.toBe(other)
  expect(storage.data[`${OVERLAY_PREFIX}vienna`]).toBeDefined()
})

it('keeps personal edits across a bundled update where they still fit and drops the rest', async () => {
  await loadPacks([base])
  const e6 = uci('e4 c5 c3 e6 d4 d5')
  await edit(base, afterC5, 'g1f3') // stays: the alternative still exists
  await edit(base, afterC5, 'c2c3') // (undo, so the drill still reaches 2.c3)
  await edit(base, e6, 'e4d5', 'Isolated pawn plan.') // stays
  await edit(base, uci('e4 c5 c3 d5 exd5 Qxd5'), 'g1f3') // bundled later: deduplicated
  await edit(base, afterC3, 'a7a6') // its position stays, the reply stays
  await toggleLine(base, uci('e4 c5 c3 Nf6 e5 Nd5 d4 Nc6'), false) // that line is removed later
  const before = (await loadPacks([base]))[0]!

  // The update: the 4...Nc6 sideline is gone, 4.Nf3 is now bundled as an alternative after
  // 3...Qxd5, 2...e6 got a new bundled continuation, and plans were rewritten.
  const next = structuredClone(alapin())
  const nf6 = nodeAt(next, uci('e4 c5 c3 Nf6 e5 Nd5 d4'))!
  nf6.moves = nf6.moves.filter((e) => e.uci !== 'b8c6')
  const qxd5 = walk(next, uci('e4 c5 c3 d5 exd5 Qxd5'))!
  const nf3 = add(next, 'e4 c5 c3 d5 exd5 Qxd5 Nf3').last
  next.nodes[qxd5]!.moves.at(-1)!.inactive = true
  next.nodes[nf3]!.plan = 'New bundled plan.'
  add(next, 'e4 c5 c3 e6 d4 d5 e5 Nc6 Nf3')
  for (const node of Object.values(next.nodes)) if (node.plan) node.plan += ' Updated.'
  deepFreeze(next)

  const [updated] = await loadPacks([next])
  expect(validatePack(updated!, true)).toEqual([])
  expect(walk(updated!, uci('e4 c5 c3 Nf6 e5 Nd5 d4 Nc6'))).toBeUndefined()
  expect(nodeAt(updated!, e6)!.moves.filter((e) => !e.inactive).map((e) => e.uci)).toEqual(['e4d5'])
  expect(nodeAt(updated!, e6)!.moves.find((e) => e.uci === 'e4d5')!.idea).toBe('Isolated pawn plan.')
  const atQxd5 = updated!.nodes[qxd5]!.moves
  expect(atQxd5.filter((e) => e.uci === 'g1f3')).toHaveLength(1)
  expect(atQxd5.filter((e) => !e.inactive).map((e) => e.uci)).toEqual(['g1f3'])
  expect(updated!.nodes[nf3]!.plan).toBe('New bundled plan. Updated.')
  expect(nodeAt(updated!, afterC3)!.moves.some((e) => e.uci === 'a7a6')).toBe(true)
  expect(before.nodes[qxd5]!.moves.find((e) => e.uci === 'g1f3')!.tag).toBe('main')
  // The next edit stores a clean delta against the new bundled data.
  await edit(next, afterC3, 'a7a6')
  const overlay = sanitizeOverlay(storage.data[STORE])
  expect(overlay.disabled).toEqual([])
  expect(overlay.added[qxd5]).toBeUndefined()
  expect(overlay.active[qxd5]).toBe('g1f3')
})

it('applies overlays leniently: junk, illegal moves, missing positions and loops are skipped', async () => {
  storage.data[STORE] = { active: 7, added: { [ROOT]: ['e2e5', 'd2d4', 3] }, disabled: ['nope', 4] }
  const [pack] = await loadPacks([base])
  expect(pack!.nodes[ROOT]!.moves.map((e) => e.uci)).toEqual(['e2e4', 'd2d4'])
  // An added owner move without a stored choice is kept as an alternative, never a second answer.
  expect(pack!.nodes[ROOT]!.moves[1]!.inactive).toBe(true)
  expect(validatePack(pack!, true)).toEqual([])
  const loop = fixture()
  add(loop, 'Nf3 Nf6 Ng1')
  const atNg1 = walk(loop, uci('Nf3 Nf6 Ng1'))!
  const overlay = { ...emptyOverlay(), added: { [atNg1]: ['f6g8'], missing: ['e2e4'] } }
  expect(applyOverlay(loop, overlay)).toEqual(loop)
  expect(sanitizeOverlay(null)).toEqual(emptyOverlay())
})

it('skips an added move into a position not visited yet that leads back through stored edges', () => {
  // 1.Nf3 Nf6 reaches P; 1.Nc3 Nf6 2.Nb1 Ng4 3.Nf3 Nf6 reaches X (after 2.Nb1) and then P too.
  const pack = fixture('b')
  const p = add(pack, 'Nf3 Nf6').last
  const x = add(pack, 'Nc3 Nf6 Nb1').last
  add(pack, 'Nc3 Nf6 Nb1 Ng4 Nf3 Nf6')
  expect(validatePack(pack, true)).toEqual([])
  // 3.Ng1 at P would reach X, which is only visited later in the walk: P -> X -> ... -> P.
  const result = applyOverlay(pack, { ...emptyOverlay(), added: { [p]: ['f3g1'] } })
  expect(result).toEqual(pack)
  expect(result.nodes[p]!.moves.some((e) => e.next === x)).toBe(false)
  expect(validatePack(result)).toEqual([])
})

it('rejects edits that are illegal, off the tree or loop back, and leaves storage alone', async () => {
  await loadPacks([base])
  await expect(edit(base, afterC5, 'e2e5')).rejects.toThrow('not legal')
  await expect(edit(base, ['e2e4', 'h7h5'], 'd2d4')).rejects.toThrow('not in this repertoire')
  await expect(toggleLine(base, [], false)).rejects.toThrow('not in this repertoire')
  await expect(toggleLine(base, ['d2d4'], false)).rejects.toThrow('not in this repertoire')
  const loop = fixture()
  add(loop, 'Nf3 Nf6 Ng1')
  expect(() => editPack(loop, uci('Nf3 Nf6 Ng1'), 'f6g8')).toThrow('repeats an earlier position')
  expect(storage.local.set).not.toHaveBeenCalled()
  await expect(edit({ ...base, id: 'unknown-pack' }, [], 'e2e4')).rejects.toThrow('Unknown repertoire')
})

it('serializes concurrent edits so none is lost', async () => {
  await loadPacks([base])
  await Promise.all([
    edit(base, afterC3, 'g7g6'),
    toggleLine(base, uci('e4 c5 c3 e6'), false),
    edit(base, afterC5, 'g1f3'),
  ])
  const [pack] = await loadPacks([base])
  const node = nodeAt(pack!, afterC3)!
  expect(node.moves.some((e) => e.uci === 'g7g6')).toBe(true)
  expect(node.moves.find((e) => e.uci === 'e7e6')!.disabled).toBe(true)
  expect(targets(pack!).get(walk(base, afterC5)!)).toBe('g1f3')
})

it('diff and apply are inverse for editor results, and pure helpers never mutate input', () => {
  let pack = editPack(base, afterC3, 'g7g6')
  pack = editPack(pack, [...afterC3, 'g7g6'], 'd2d4', 'Centre.')
  pack = editPack(pack, [...afterC3, 'g7g6'], 'g1f3', 'Develop first.')
  pack = togglePack(pack, uci('e4 c5 c3 Nf6'), false)
  pack = editPack(pack, afterC5, 'g1f3')
  const effective = applyOverlay(base, diffOverlay(base, pack))
  expect(applyOverlay(base, diffOverlay(base, effective))).toEqual(effective)
  // The added move chosen last is active and listed first among the added moves.
  const node = nodeAt(effective, [...afterC3, 'g7g6'])!
  expect(node.moves.map((e) => [e.uci, !!e.inactive])).toEqual([
    ['g1f3', false],
    ['d2d4', true],
  ])
  expect(validatePack(effective, true)).toEqual([])
})
