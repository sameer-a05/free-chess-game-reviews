import { Chess } from 'chess.js'
import { vi } from 'vitest'
import type { Color, Pack, Tag } from '../../src/trainer/types'
import { key } from '../../src/trainer/lib/graph'

export function fixture(color: Color = 'w'): Pack {
  return { id: 'fixture', name: 'Test pack', color, nodes: {} }
}

export function add(pack: Pack, san: string, tag: Tag = 'main', weight = 100) {
  const chess = new Chess()
  const path: string[] = []
  for (const token of san.split(' ')) {
    const before = key(chess.fen())
    const move = chess.move(token)
    const after = key(chess.fen())
    const node = (pack.nodes[before] ??= { moves: [] })
    if (!node.moves.some((e) => e.uci === move.lan)) {
      node.moves.push({ uci: move.lan, san: move.san, next: after, tag, weight })
    }
    path.push(move.lan)
  }
  const last = key(chess.fen())
  pack.nodes[last] ??= { moves: [], plan: 'Develop and castle.' }
  return { last, path }
}

export function memoryStorage() {
  const data: Record<string, unknown> = {}
  const local = {
    get: async (requested: string | string[]) =>
      Object.fromEntries([requested].flat().map((name) => [name, structuredClone(data[name])])),
    set: vi.fn(async (changes: object) => Object.assign(data, structuredClone(changes))),
    remove: async (name: string) => {
      delete data[name]
    },
  }
  vi.stubGlobal('browser', { storage: { local } })
  return { data, local }
}

/** A small Alapin-shaped pack: ideas on every owner move, a plan at every leaf, one stored
 * owner alternative, a trap reply and a transposition (4...cxd4 5.Nf3 Nc6 = 4...Nc6 5.Nf3 cxd4). */
export function alapin(): Pack {
  const pack: Pack = { id: 'alapin', name: 'White · vs Sicilian: Alapin', color: 'w', nodes: {} }
  add(pack, 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3', 'main', 400)
  add(pack, 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4', 'main', 300)
  add(pack, 'e4 c5 c3 Nf6 e5 Nd5 d4 Nc6 Nf3 cxd4 cxd4', 'sideline', 100)
  add(pack, 'e4 c5 c3 e6 d4 d5 e5', 'sideline', 150)
  add(pack, 'e4 c5 c3 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4', 'trap', 0)
  const open = add(pack, 'e4 c5').last
  const chess = new Chess(`${open} 0 2`)
  chess.move('Nf3')
  pack.nodes[open]!.moves.push({
    uci: 'g1f3',
    san: 'Nf3',
    next: key(chess.fen()),
    tag: 'sideline',
    weight: 0,
    inactive: true,
    idea: 'The Open Sicilian move order, kept as an alternative.',
  })
  pack.nodes[key(chess.fen())] = { moves: [] }
  for (const [pos, node] of Object.entries(pack.nodes)) {
    if (pos.split(' ')[1] !== 'w') continue
    for (const edge of node.moves) edge.idea ??= `${edge.san} keeps the Alapin plan going.`
  }
  return pack
}

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}

/** UCI path for a space-separated SAN line from the start. */
export function uci(san: string) {
  const chess = new Chess()
  return san.split(' ').map((token) => chess.move(token).lan)
}
