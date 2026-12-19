// Packs, deep links and line walking for the trainer page.
import { Chess } from 'chess.js'
import type { Ply } from '../../lib/pgn'
import * as lib from '../lib'
import { packs as bundled } from '../packs'
import type { Edge, Pack } from '../types'

export const FIXTURE_FLAG = 'trainer.fixture.v1'
export const MODES = ['drill', 'learn', 'play', 'edit'] as const
export type Mode = (typeof MODES)[number]

/** The packs the page works with. The logic agent's overlay (owner edits) is applied
 * when its loadPacks is available. With no bundled pack, the Playwright-only test
 * fixture is loaded if the test flag is set; otherwise the list is empty. */
export async function loadPacks(): Promise<{ packs: Pack[]; fixture: boolean }> {
  let base = bundled
  let fixture = false
  if (!base.length) {
    const flag = await browser.storage.local.get(FIXTURE_FLAG).catch(() => ({}) as Record<string, unknown>)
    if (flag[FIXTURE_FLAG] === true) {
      base = [(await import('./fixture')).fixturePack]
      fixture = true
    }
  }
  const overlay = (lib as unknown as { loadPacks?: (base: Pack[]) => Promise<Pack[]> }).loadPacks
  return { packs: overlay ? await overlay(base) : base, fixture }
}

export const sideName = (pack: Pack) => (pack.color === 'w' ? 'White' : 'Black')
export const usable = (edge: Edge) => !edge.inactive && !edge.disabled
export const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export interface Step {
  key: string
  fen: string
  edge: Edge
  owner: boolean
  ply: Ply
}

/** Plays a UCI path through the pack. Returns undefined if any segment is not an edge
 * of the pack (only active edges unless `all`). Never accepts a FEN from outside. */
export function walk(pack: Pack, path: string[], all = false): Step[] | undefined {
  const board = new Chess()
  const steps: Step[] = []
  let key = lib.key(board.fen())
  for (const uci of path) {
    if (!UCI.test(uci)) return undefined
    const edge = pack.nodes[key]?.moves.find((e) => e.uci === uci && (all || usable(e)))
    if (!edge) return undefined
    const fen = board.fen()
    const owner = board.turn() === pack.color
    const color = board.turn()
    const legalMoveCount = board.moves().length
    let move
    try {
      move = board.move(uci)
    } catch {
      return undefined
    }
    const ply: Ply = {
      ply: steps.length + 1,
      fenBefore: fen,
      fenAfter: board.fen(),
      san: move.san,
      uci: move.lan,
      color,
      legalMoveCount,
    }
    steps.push({ key, fen, edge, owner, ply })
    key = edge.next
  }
  return steps
}

export const fenAfter = (steps: Step[]) => steps.at(-1)?.ply.fenAfter ?? new Chess().fen()
export const keyAfter = (steps: Step[]) => lib.key(fenAfter(steps))

export interface Link {
  mode: Mode
  pack?: Pack
  path: string[]
  due: boolean
}

/** Parses ?pack=alapin&path=e2e4.c7c5&mode=drill. Every segment must be an edge of the
 * pack (edit mode also reaches inactive and disabled edges). */
export function parseLink(search: string, packs: Pack[]): Link | { error: string } | undefined {
  const params = new URLSearchParams(search)
  const mode = params.get('mode')
  const id = params.get('pack')
  const raw = params.get('path')
  if (!mode && !id && !raw) return undefined
  if (!MODES.includes(mode as Mode)) return { error: 'That link has an unknown study mode.' }
  const pack = id ? packs.find((p) => p.id === id) : undefined
  if (id && !pack) return { error: 'That repertoire is not available.' }
  const path = raw ? raw.split('.') : []
  if (path.length && !pack) return { error: 'That link needs a repertoire.' }
  if (pack && path.length && !walk(pack, path, mode === 'edit'))
    return { error: 'That line is not in your repertoire.' }
  if (mode !== 'drill' && !pack) return { error: 'Pick a repertoire first.' }
  return { mode: mode as Mode, pack, path, due: params.get('due') === '1' }
}

export function linkFor(mode: Mode, pack?: Pack, path: string[] = [], due = false) {
  const params = new URLSearchParams()
  if (pack) params.set('pack', pack.id)
  if (path.length) params.set('path', path.join('.'))
  params.set('mode', mode)
  if (due) params.set('due', '1')
  return '?' + params.toString()
}

/** The full active lines through a path, for drills that start from a deep link. */
export function linesThrough(pack: Pack, prefix: string[]) {
  return lib
    .lines(pack)
    .filter((line) => prefix.every((uci, i) => line.path[i] === uci))
    .map((line) => line.path)
}
