import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Color, Edge, Line, Options, Pack, PositionNode } from '../types'

export function key(fen: string) {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ')
}

export const ROOT = key(DEFAULT_POSITION)

/** Side to move in a position key. */
export function side(pos: string): Color {
  return pos.split(' ')[1] === 'b' ? 'b' : 'w'
}

export function isOwner(pack: Pack, pos: string) {
  return side(pos) === pack.color
}

export function active(node: PositionNode): Edge[] {
  return node.moves.filter((edge) => !edge.disabled && !edge.inactive)
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/

/** Plays one UCI move from a position key. Undefined when the move is illegal. */
export function play(pos: string, uci: string): { san: string; next: string } | undefined {
  if (!UCI.test(uci)) return undefined
  try {
    const chess = new Chess(`${pos} 0 1`)
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    if (move.lan !== uci) return undefined
    return { san: move.san, next: key(chess.fen()) }
  } catch {
    return undefined
  }
}

/** Follows a UCI path through any stored edge (including inactive and switched-off ones)
 * and returns the position key it reaches. */
export function walk(pack: Pack, path: string[]): string | undefined {
  let pos = ROOT
  for (const uci of path) {
    const edge = pack.nodes[pos]?.moves.find((e) => e.uci === uci)
    if (!edge) return undefined
    pos = edge.next
  }
  return pos
}

/** Editor navigation includes side branches that are switched off. */
export function nodeAt(pack: Pack, path: string[]): PositionNode | undefined {
  const pos = walk(pack, path)
  return pos === undefined ? undefined : pack.nodes[pos]
}

const order = { main: 0, sideline: 1, trap: 2 }
const all: Options = { dueFirst: false, mainOnly: false, includeRare: true }

/** A trap is drilled at least this share of its position's sample, so a rare trap still comes up. */
export const TRAP_SHARE = 0.05
/** Replies below this share of a position's sample are "rare" (opt-in with includeRare). */
export const RARE_SHARE = 0.05

/** Relative chance of an opponent reply among the chosen replies at one position.
 * `sample` is the sum of sample counts over the position's active replies. */
export function replyWeight(edge: Edge, sample: number) {
  const weight = Math.max(1, edge.weight)
  return edge.tag === 'trap' ? Math.max(weight, Math.ceil(sample * TRAP_SHARE)) : weight
}

export interface Candidate extends Line {
  weight: number
  prompts: { key: string; uci: string }[]
}

/** Every drillable line (root to leaf along active edges) with its probability and the owner
 * prompts on it. A position where no move survives the filters (all switched off or inactive,
 * or no main reply under mainOnly) ends its line like a leaf, so switching off an edge removes
 * only what lies beyond it. Probabilities multiply conditional reply frequencies, so a reply with many
 * continuations does not become more likely simply because more lines were written for it. */
export function candidates(pack: Pack, options = all): Candidate[] {
  const result: Candidate[] = []
  const path: string[] = []
  const seen = new Set<string>()
  const prompts: Candidate['prompts'] = []
  function visit(pos: string, weight: number) {
    const node = pack.nodes[pos]
    if (seen.has(pos)) return
    const leaf = () => {
      if (path.length) result.push({ pack, path: [...path], weight, prompts: [...prompts] })
    }
    if (!node || node.moves.length === 0) return leaf()
    const owner = isOwner(pack, pos)
    const moves = active(node).sort((a, b) => order[a.tag] - order[b.tag])
    const sample = moves.reduce((n, edge) => n + edge.weight, 0)
    const choices = moves.filter((edge) => {
      // The owner's active choice is the only answer, including after a personal edit.
      if (owner || edge.tag === 'main') return true
      if (options.mainOnly) return false
      if (options.includeRare) return true
      // Unobserved traps and sidelines below 5% are opt-in. At unsampled
      // positions keep ordinary continuations available.
      return sample ? edge.weight >= sample * RARE_SHARE : edge.tag !== 'trap'
    })
    // If all observed continuations are rare, keep a playable default.
    if (!choices.length && !options.mainOnly && moves.length) {
      choices.push(moves.reduce((a, b) => (a.weight >= b.weight ? a : b)))
    }
    // Nothing survives (every move switched off, or under mainOnly no main reply): the line ends
    // here, so the owner prompt that led to this position stays drillable.
    if (!choices.length) return leaf()
    const weights = choices.map((edge) => (owner ? 1 : replyWeight(edge, sample)))
    const sum = weights.reduce((n, w) => n + w, 0)
    seen.add(pos)
    for (const [i, edge] of choices.entries()) {
      if (owner) prompts.push({ key: pos, uci: edge.uci })
      path.push(edge.uci)
      visit(edge.next, (weight * weights[i]!) / sum)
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

/** Owner position key to its repertoire move, over every drillable line. */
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

/** Structural problems in a pack: cycles, and owner positions without exactly one active move.
 * With `legal`, also replays every stored edge with chess.js. Returns readable messages. */
export function validatePack(pack: Pack, legal = false): string[] {
  const errors: string[] = []
  for (const [pos, node] of Object.entries(pack.nodes)) {
    if (isOwner(pack, pos) && node.moves.length) {
      const count = node.moves.filter((edge) => !edge.inactive).length
      if (count !== 1) errors.push(`${count} active moves at ${pos}`)
    }
    if (!legal) continue
    for (const edge of node.moves) {
      const move = play(pos, edge.uci)
      if (!move) errors.push(`Illegal move ${edge.uci} at ${pos}`)
      else if (move.next !== edge.next) errors.push(`Wrong next position for ${edge.uci} at ${pos}`)
    }
  }
  const state = new Map<string, 1 | 2>()
  const visit = (pos: string) => {
    state.set(pos, 1)
    for (const edge of pack.nodes[pos]?.moves ?? []) {
      const s = state.get(edge.next)
      if (s === 1) errors.push(`Cycle through ${edge.uci} at ${pos}`)
      else if (!s) visit(edge.next)
    }
    state.set(pos, 2)
  }
  visit(ROOT)
  return errors
}
