/**
 * Personal repertoire edits, stored as an overlay of deltas on the bundled packs.
 *
 * The overlay for pack <id> lives in chrome.storage.local under `trainer.overlay.v1.<id>` and
 * holds only what differs from the bundled data, keyed by position (first four FEN fields) and
 * UCI, never by line or array index:
 *
 * - `active`: owner position -> chosen repertoire move (a stored alternative or an added move),
 * - `added`: position -> moves the owner added (owner moves or opponent replies), in order,
 * - `ideas` / `plans`: replacement texts ('' removes the bundled text),
 * - `disabled` / `enabled`: `position|uci` edges switched off / back on.
 *
 * Applying an overlay never writes bundled data. When the bundled packs are updated, every
 * entry whose position and move still exist applies again; entries that no longer fit (the
 * position is gone, the move became illegal there, or it would create a cycle) are skipped, and
 * dropped for good at the next edit.
 */
import type { Edge, Pack } from '../types'
import { ROOT, isOwner, play, walk } from './graph'
import { locked } from './storage'
import { packById } from '../packs'

export const OVERLAY_PREFIX = 'trainer.overlay.v1.'

export interface Overlay {
  active: Record<string, string>
  added: Record<string, string[]>
  ideas: Record<string, string>
  plans: Record<string, string>
  disabled: string[]
  enabled: string[]
}

/** An added opponent reply counts as this share of the position's bundled sample, so a reply
 * the owner keeps facing is drilled regularly and is not filtered out as rare. */
export const ADDED_SHARE = 0.1

export function emptyOverlay(): Overlay {
  return { active: {}, added: {}, ideas: {}, plans: {}, disabled: [], enabled: [] }
}

export function isEmptyOverlay(overlay: Overlay) {
  return (
    !overlay.disabled.length &&
    !overlay.enabled.length &&
    [overlay.active, overlay.added, overlay.ideas, overlay.plans].every(
      (map) => !Object.keys(map).length,
    )
  )
}

export function edgeId(pos: string, uci: string) {
  return `${pos}|${uci}`
}

function splitId(id: string): [string, string] {
  const at = id.lastIndexOf('|')
  return [id.slice(0, at), id.slice(at + 1)]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

function strings(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'string')) as Record<
    string,
    string
  >
}

/** Accepts anything read from storage; malformed parts are ignored rather than trusted. */
export function sanitizeOverlay(raw: unknown): Overlay {
  if (!isRecord(raw)) return emptyOverlay()
  const list = (value: unknown) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.includes('|')) : []
  const added: Overlay['added'] = {}
  if (isRecord(raw.added)) {
    for (const [pos, moves] of Object.entries(raw.added)) {
      if (Array.isArray(moves)) {
        const valid = moves.filter((m): m is string => typeof m === 'string')
        if (valid.length) added[pos] = valid
      }
    }
  }
  return {
    active: strings(raw.active),
    added,
    ideas: strings(raw.ideas),
    plans: strings(raw.plans),
    disabled: list(raw.disabled),
    enabled: list(raw.enabled),
  }
}

function findEdge(pack: Pack, id: string): Edge | undefined {
  const [pos, uci] = splitId(id)
  return pack.nodes[pos]?.moves.find((edge) => edge.uci === uci)
}

/** The effective pack: bundled data with the overlay applied. Pure; `base` is not modified. */
export function applyOverlay(base: Pack, overlay: Overlay): Pack {
  const pack: Pack = structuredClone(base)
  const nodes = pack.nodes
  // Added moves can hang off positions that other added moves create, so they are applied
  // while walking the graph from the start. 1 = on the current path, 2 = finished.
  const state = new Map<string, 1 | 2>()
  const visit = (pos: string) => {
    state.set(pos, 1)
    const added = overlay.added[pos]
    if (added?.length) {
      const node = (nodes[pos] ??= { moves: [] })
      const owner = isOwner(pack, pos)
      const sample = node.moves.reduce((n, edge) => n + edge.weight, 0)
      const chosen = overlay.active[pos]
      const ordered =
        chosen && added.includes(chosen) ? [chosen, ...added.filter((u) => u !== chosen)] : added
      for (const uci of ordered) {
        if (node.moves.some((edge) => edge.uci === uci)) continue
        const move = play(pos, uci)
        // Skip a move back to a position on the current path, or to one not visited yet that
        // leads back here through stored edges: either would make a cycle.
        if (!move || state.get(move.next) === 1 || reaches(pack, move.next, pos)) continue
        const edge: Edge = {
          uci,
          san: move.san,
          next: move.next,
          tag: owner ? 'main' : 'sideline',
          weight: owner ? 0 : Math.max(1, Math.ceil(sample * ADDED_SHARE)),
        }
        // An added owner move that was not chosen is a stored alternative, never a second answer.
        if (owner && uci !== chosen && node.moves.some((e) => !e.inactive)) edge.inactive = true
        node.moves.push(edge)
        nodes[move.next] ??= { moves: [] }
      }
    }
    for (const edge of nodes[pos]?.moves ?? []) {
      if (!state.has(edge.next)) visit(edge.next)
    }
    state.set(pos, 2)
  }
  visit(ROOT)
  for (const [pos, uci] of Object.entries(overlay.active)) {
    const node = nodes[pos]
    if (!node || !isOwner(pack, pos) || !node.moves.some((edge) => edge.uci === uci)) continue
    for (const edge of node.moves) {
      if (edge.uci === uci) delete edge.inactive
      else edge.inactive = true
    }
  }
  for (const id of overlay.disabled) {
    const edge = findEdge(pack, id)
    if (edge) edge.disabled = true
  }
  for (const id of overlay.enabled) {
    const edge = findEdge(pack, id)
    if (edge) delete edge.disabled
  }
  for (const [id, idea] of Object.entries(overlay.ideas)) {
    const edge = findEdge(pack, id)
    if (!edge) continue
    if (idea) edge.idea = idea
    else delete edge.idea
  }
  for (const [pos, plan] of Object.entries(overlay.plans)) {
    const node = nodes[pos]
    if (!node) continue
    if (plan) node.plan = plan
    else delete node.plan
  }
  return pack
}

/** The overlay that turns `base` into `pack`. Inverse of applyOverlay for any pack produced by
 * the editor or a PGN import. Bundled moves missing from a non-empty position count as switched
 * off, because an overlay never deletes bundled data. */
export function diffOverlay(base: Pack, pack: Pack): Overlay {
  const overlay = emptyOverlay()
  for (const [pos, node] of Object.entries(pack.nodes)) {
    const bundled = base.nodes[pos]
    if ((node.plan ?? '') !== (bundled?.plan ?? '')) overlay.plans[pos] = node.plan ?? ''
    for (const edge of node.moves) {
      const original = bundled?.moves.find((e) => e.uci === edge.uci)
      const id = edgeId(pos, edge.uci)
      if (!original) {
        ;(overlay.added[pos] ??= []).push(edge.uci)
        if (edge.idea) overlay.ideas[id] = edge.idea
      } else if ((edge.idea ?? '') !== (original.idea ?? '')) {
        overlay.ideas[id] = edge.idea ?? ''
      }
      if (!!edge.disabled !== !!original?.disabled) {
        ;(edge.disabled ? overlay.disabled : overlay.enabled).push(id)
      }
    }
    if (node.moves.length) {
      for (const original of bundled?.moves ?? []) {
        if (!original.disabled && !node.moves.some((e) => e.uci === original.uci)) {
          overlay.disabled.push(edgeId(pos, original.uci))
        }
      }
    }
    if (isOwner(pack, pos) && node.moves.length) {
      const chosen = node.moves.find((edge) => !edge.inactive)
      const standard = bundled?.moves.find((edge) => !edge.inactive)
      if (chosen && chosen.uci !== standard?.uci) overlay.active[pos] = chosen.uci
    }
  }
  return overlay
}

/** Pure editor step. At an owner-to-move position, makes `uci` the active move (choosing a
 * stored alternative or adding a new move). At an opponent-to-move position, adds the reply or
 * switches it back on. `idea` replaces the move's idea ('' removes it). Throws on an unknown
 * path, an illegal move, or a move that would loop back to an earlier position. */
export function editPack(pack: Pack, path: string[], uci: string, idea?: string): Pack {
  const pos = walk(pack, path)
  if (pos === undefined) throw new Error('That position is not in this repertoire.')
  const move = play(pos, uci)
  if (!move) throw new Error('That move is not legal here.')
  const result: Pack = structuredClone(pack)
  const node = (result.nodes[pos] ??= { moves: [] })
  const owner = isOwner(result, pos)
  let edge = node.moves.find((e) => e.uci === uci)
  if (!edge) {
    if (reaches(result, move.next, pos)) throw new Error('That move repeats an earlier position.')
    edge = { uci, san: move.san, next: move.next, tag: owner ? 'main' : 'sideline', weight: 0 }
    node.moves.push(edge)
    result.nodes[move.next] ??= { moves: [] }
  }
  delete edge.disabled
  if (owner) {
    for (const e of node.moves) {
      if (e === edge) delete e.inactive
      else e.inactive = true
    }
  }
  if (idea !== undefined) {
    const text = idea.trim()
    if (text) edge.idea = text
    else delete edge.idea
  }
  return result
}

/** Pure toggle of the last edge of `path` (and so everything that is only reachable through it). */
export function togglePack(pack: Pack, path: string[], enabled: boolean): Pack {
  const pos = path.length ? walk(pack, path.slice(0, -1)) : undefined
  const result: Pack = structuredClone(pack)
  const edge = pos === undefined ? undefined : result.nodes[pos]?.moves.find((e) => e.uci === path.at(-1))
  if (!edge) throw new Error('That line is not in this repertoire.')
  if (enabled) delete edge.disabled
  else edge.disabled = true
  return result
}

/** True when `target` is reachable from `from` through stored edges. */
export function reaches(pack: Pack, from: string, target: string) {
  const seen = new Set<string>()
  const stack = [from]
  while (stack.length) {
    const pos = stack.pop()!
    if (pos === target) return true
    if (seen.has(pos)) continue
    seen.add(pos)
    for (const edge of pack.nodes[pos]?.moves ?? []) stack.push(edge.next)
  }
  return false
}

// Bundled packs as last passed to loadPacks, so edits always diff against bundled data.
const bases = new Map<string, Pack>()

function baseOf(pack: Pack): Pack {
  const base = bases.get(pack.id) ?? packById(pack.id)
  if (!base) throw new Error(`Unknown repertoire ${pack.id}. Call loadPacks first.`)
  return base
}

async function readOverlay(id: string): Promise<Overlay> {
  const name = OVERLAY_PREFIX + id
  return sanitizeOverlay((await browser.storage.local.get(name))[name])
}

/** Effective packs: each bundled pack with its stored overlay. Registers the bundled packs as
 * the base for later edits. */
export async function loadPacks(base: Pack[]): Promise<Pack[]> {
  for (const pack of base) bases.set(pack.id, pack)
  if (!base.length) return []
  const names = base.map((pack) => OVERLAY_PREFIX + pack.id)
  const stored = await browser.storage.local.get(names)
  return base.map((pack) => {
    const overlay = sanitizeOverlay(stored[OVERLAY_PREFIX + pack.id])
    return isEmptyOverlay(overlay) ? pack : applyOverlay(pack, overlay)
  })
}

/** Read-modify-write of one pack's overlay under a Web Lock. `change` gets the current
 * effective pack and returns the edited one; the stored overlay becomes their delta. */
export async function updatePack(pack: Pack, change: (effective: Pack) => Pack): Promise<Pack> {
  const base = baseOf(pack)
  const name = OVERLAY_PREFIX + pack.id
  return await locked(name, async () => {
    const effective = applyOverlay(base, await readOverlay(pack.id))
    const overlay = diffOverlay(base, change(effective))
    if (isEmptyOverlay(overlay)) await browser.storage.local.remove(name)
    else await browser.storage.local.set({ [name]: overlay })
    return applyOverlay(base, overlay)
  })
}

export function edit(pack: Pack, path: string[], uci: string, idea?: string): Promise<Pack> {
  return updatePack(pack, (effective) => editPack(effective, path, uci, idea))
}

export function toggleLine(pack: Pack, path: string[], enabled: boolean): Promise<Pack> {
  return updatePack(pack, (effective) => togglePack(effective, path, enabled))
}

export async function resetPack(id: string): Promise<void> {
  const name = OVERLAY_PREFIX + id
  await locked(name, () => browser.storage.local.remove(name))
}
