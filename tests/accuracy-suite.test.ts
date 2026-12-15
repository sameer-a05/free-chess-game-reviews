import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

// Shape and legality checks for the accuracy fixture. The engine runs themselves are
// outside `npm test` (see tests/accuracy/README.md).
interface Item {
  id: string
  fen: string
  answers: string[]
  category: 'tactic' | 'quiet' | 'endgame'
  rating?: number
  prev?: { fen: string; uci: string }
  next?: string
  source: string
  license: string
}
const suite: Item[] = JSON.parse(readFileSync('tests/accuracy/suite.json', 'utf8'))
const uci = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')
const pieces = (fen: string) => fen.split(' ')[0]!.replace(/[^a-zA-Z]/g, '').length

describe('accuracy suite fixture', () => {
  it('has about 150 positions in three categories with unique ids', () => {
    expect(suite.length).toBeGreaterThanOrEqual(140)
    expect(new Set(suite.map((s) => s.id)).size).toBe(suite.length)
    const categories = new Set(suite.map((s) => s.category))
    expect([...categories].sort()).toEqual(['endgame', 'quiet', 'tactic'])
  })

  it('lists only legal answers, records a source and a license, and replays the previous move', () => {
    for (const item of suite) {
      const board = new Chess(item.fen)
      const legal = new Set(board.moves({ verbose: true }).map(uci))
      expect(item.answers.length, item.id).toBeGreaterThan(0)
      for (const answer of item.answers) expect(legal.has(answer), item.id + ' ' + answer).toBe(true)
      expect(item.answers.length, item.id).toBeLessThan(legal.size)
      expect(item.source, item.id).toBeTruthy()
      expect(item.license, item.id).toBe('CC0-1.0')
      if (item.prev) {
        const before = new Chess(item.prev.fen)
        before.move(item.prev.uci)
        expect(before.fen(), item.id).toBe(board.fen())
      }
      if (item.next) expect(legal.has(item.next), item.id).toBe(true)
    }
  })

  it('keeps endgames within the seven-piece tablebase and tactics within 800-2800', () => {
    for (const item of suite.filter((s) => s.category === 'endgame')) expect(pieces(item.fen)).toBeLessThanOrEqual(7)
    for (const item of suite.filter((s) => s.category === 'tactic')) {
      expect(item.rating).toBeGreaterThanOrEqual(800)
      expect(item.rating).toBeLessThan(2800)
    }
  })
})
