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
