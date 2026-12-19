import { DEFAULT_POSITION } from 'chess.js'
import type { Edge, Line, Options, Pack, PositionNode } from '../types'

export function key(fen: string) {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

export const ROOT = key(DEFAULT_POSITION)

export function active(node: PositionNode): Edge[] {
  return node.moves.filter((edge) => !edge.disabled && !edge.inactive)
}

/** Editor navigation includes side branches that are switched off. */
export function nodeAt(pack: Pack, path: string[]): PositionNode | undefined {
  let node = pack.nodes[ROOT]
  for (const uci of path) {
    const move = node?.moves.find((edge) => edge.uci === uci)
    if (!move) return undefined
    node = pack.nodes[move.next]
  }
  return node
}

const order = { main: 0, sideline: 1, trap: 2 }
const all: Options = { dueFirst: false, mainOnly: false, includeRare: true }

export interface Candidate extends Line {
  weight: number
  prompts: { key: string; uci: string }[]
}

/** Multiply conditional reply frequencies, so a reply with many continuations
 * does not become more likely simply because more lines were written for it. */
export function candidates(pack: Pack, options = all): Candidate[] {
  const result: Candidate[] = []
  const path: string[] = []
  const seen = new Set<string>()
  const prompts: Candidate['prompts'] = []
  function visit(pos: string, weight: number) {
    const node = pack.nodes[pos]
    if (!node || seen.has(pos)) return
    if (node.moves.length === 0) {
      result.push({ pack, path: [...path], weight, prompts: [...prompts] })
      return
    }
    const owner = pos.split(' ')[1] === pack.color
    const moves = active(node).sort((a, b) => order[a.tag] - order[b.tag])
    const sample = moves.reduce((n, edge) => n + edge.weight, 0)
    const choices = moves.filter((edge) => {
      // The owner's active choice is the only answer, including after a personal edit.
      if (owner || edge.tag === 'main') return true
      if (options.mainOnly) return false
      if (options.includeRare) return true
      // Unobserved traps and sidelines below 5% are opt-in. At unsampled
      // positions keep ordinary continuations available.
      return sample ? edge.weight >= sample * 0.05 : edge.tag !== 'trap'
    })
    // If all observed continuations are rare, keep a playable default.
    if (!choices.length && !options.mainOnly && moves.length) {
      choices.push(moves.reduce((a, b) => (a.weight >= b.weight ? a : b)))
    }
    const sum = choices.reduce((n, edge) => n + Math.max(1, edge.weight), 0)
    seen.add(pos)
    for (const edge of choices) {
      if (owner) prompts.push({ key: pos, uci: edge.uci })
      path.push(edge.uci)
      visit(edge.next, (weight * Math.max(1, edge.weight)) / sum)
      path.pop()
      if (owner) prompts.pop()
    }
    seen.delete(pos)
  }
  visit(ROOT, 1)
  return result
}

export function lines(pack: Pack): Line[] {
  return candidates(pack).map(({ path }) => ({ pack, path }))
}

export function pathTo(pack: Pack, position: string): string[] | undefined {
  const target = key(position)
  for (const { path } of lines(pack)) {
    let pos = ROOT
    if (pos === target) return []
    for (const [i, uci] of path.entries()) {
      pos = pack.nodes[pos]!.moves.find((edge) => edge.uci === uci)!.next
      if (pos === target) return path.slice(0, i + 1)
    }
  }
  return undefined
}

export function targets(pack: Pack) {
  const moves = new Map<string, string>()
  for (const { prompts } of candidates(pack)) {
    for (const prompt of prompts) moves.set(prompt.key, prompt.uci)
  }
  return moves
}

export function cards(pack: Pack) {
  return [...targets(pack).keys()]
}
