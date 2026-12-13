import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyze, type Position } from '../src/lib/analysis'
import type { Search } from '../src/lib/engine'
import { parsePgn } from '../src/lib/pgn'
import { PositionQueue, workerCount } from '../src/lib/pool'

const { calls, instances } = vi.hoisted(() => ({
  calls: vi.fn<(lines: number, fen: string, depth: number) => Promise<Search>>(),
  instances: [] as { lines: number; threaded: boolean; dispose: () => void }[],
}))
vi.mock('../src/lib/engine', () => ({
  Engine: class {
    constructor(
      public lines = 2,
      public threaded = false,
    ) {
      instances.push(this)
    }
    analyze(fen: string, depth: number) {
      return calls(this.lines, fen, depth)
    }
    dispose = vi.fn()
  },
}))

function result(depth: number, uci = 'a2a3', score = 15): Search {
  return { scoreType: 'cp', score, depth, bestMoveUci: uci, pv: [uci] }
}

const game = parsePgn(
  '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1',
)

beforeEach(() => {
  instances.length = 0
  calls.mockReset().mockImplementation(async (_lines, _fen, depth) => result(depth))
})

describe('position queue', () => {
  it('leaves a core free, bounds pool size and avoids idle workers for tiny games', () => {
    expect([1, 2, 3, 4, 16].map((cores) => workerCount(cores, 110))).toEqual([1, 1, 2, 3, 4])
    expect(workerCount(NaN, 110)).toBe(1)
    expect(workerCount(24, 2)).toBe(1)
    expect(workerCount(24, 10, 2)).toBe(2)
    // Device memory decides the ceiling: 6 lanes at 8 GB, 4 unknown or mid, 2 at 4 GB.
    expect([4, 8, 12, 16].map((cores) => workerCount(cores, 110, undefined, 8))).toEqual([3, 6, 6, 6])
    expect(workerCount(16, 110, undefined, 6)).toBe(4)
    expect(workerCount(16, 110, undefined, 4)).toBe(2)
    expect(workerCount(16, 110, undefined, NaN)).toBe(4)
  })

  it('moves both sides of a selected move ahead of unstarted work, even inside a chunk', async () => {
    const queue = new PositionQueue(11)
    const order: number[] = []
    await queue.run(async (i) => {
      order.push(i)
      if (i === 0) queue.prioritize(9)
      if (i === 9) queue.prioritize(2)
      if (i === 2) queue.prioritize(9)
    })
    expect(order).toEqual([0, 8, 9, 1, 2, 3, 4, 5, 6, 7, 10])
  })

  it('makes out-of-order positions available while publishing the final prefix exactly once', async () => {
    const first = Promise.withResolvers<Search>()
    const ready = Promise.withResolvers<void>()
    calls.mockReturnValueOnce(first.promise)
    const progress = vi.fn()
    const visible: number[] = []
    let prioritize!: (index: number) => void
    const task = analyze(game, 18, progress, undefined, false, {
      workers: 2,
      registerPriority(fn) {
        prioritize = fn
      },
      onPosition(_pos, i) {
        visible.push(i)
        if (i === 3) prioritize(11)
        if (i === 11) ready.resolve()
      },
    })
    await ready.promise
    expect(visible.slice(0, 3)).toEqual([3, 10, 11])
    expect(progress).not.toHaveBeenCalled()
    first.resolve(result(18))
    const positions = await task
    expect(positions).toHaveLength(15)
    expect(progress.mock.calls.map(([, i]) => i)).toEqual(positions.map((_, i) => i))
    expect(new Set(visible).size).toBe(15)
    expect(calls).toHaveBeenCalledTimes(14)
    expect(positions.at(-1)).toMatchObject({ depth: 0, scoreType: 'mate', winner: 'b' })
    expect(instances).toHaveLength(2)
    for (const worker of instances) expect(worker.dispose).toHaveBeenCalledOnce()
  })

  it('keeps threaded mode to one active primary session', async () => {
    await analyze(game, 12, vi.fn(), undefined, true, { workers: 4 })
    expect(instances).toHaveLength(1)
    expect(instances[0]).toMatchObject({ threaded: true, lines: 1 })
  })

  it('disposes all workers on cancellation without leaking late results', async () => {
    const controller = new AbortController()
    const blocked = Promise.withResolvers<Search>()
    calls.mockReturnValue(blocked.promise)
    const progress = vi.fn()
    const task = analyze(game, 18, progress, controller.signal, false, {
      workers: 4,
      onPosition: progress,
    })
    controller.abort()
    for (const worker of instances) expect(worker.dispose).toHaveBeenCalledOnce()
    blocked.resolve(result(18))
    await expect(task).rejects.toMatchObject({ name: 'AbortError' })
    expect(progress).not.toHaveBeenCalled()
    expect(calls).toHaveBeenCalledTimes(4)
  })

  it('stops all lanes after a failed or incomplete search', async () => {
    calls.mockResolvedValueOnce(result(14))
    await expect(analyze(game, 18, vi.fn(), undefined, false, { workers: 3 })).rejects.toThrow(
      'depth',
    )
    expect(instances).toHaveLength(3)
    for (const worker of instances) expect(worker.dispose).toHaveBeenCalledOnce()
  })
})

describe('independent comparison search', () => {
  async function compare(gap: number, depth: number): Promise<Position> {
    calls.mockImplementation(async (lines, fen, depth) => {
      if (fen !== game.initialFen) return result(depth)
      const best = result(depth, 'e2e4', 100)
      if (lines === 2) best.second = { scoreType: 'cp', score: 100 - gap, depth, pv: ['d2d4'] }
      return best
    })
    const positions = await analyze(game, depth, vi.fn(), undefined, false, { workers: 2 })
    return positions[0]!
  }

  it('avoids a second full-depth search for closely grouped top choices', async () => {
    const first = await compare(5, 18)
    expect(first).toMatchObject({ bestMoveUci: 'e2e4', depth: 18, comparisonDepth: 14 })
    expect(first.second).toBeUndefined()
    expect(calls.mock.calls.filter(([n]) => n === 2)).toEqual([[2, game.initialFen, 14]])
  })

  it('confirms candidates at full depth before exposing runner-up scores', async () => {
    const first = await compare(200, 18)
    expect(first).toMatchObject({
      bestMoveUci: 'e2e4',
      depth: 18,
      comparisonDepth: 18,
      pairedBest: { score: 100 },
      second: { score: -100 },
    })
    expect(calls.mock.calls.filter(([n]) => n === 2).map(([, , d]) => d)).toEqual([14, 18])
  })

  it('checks the selected depth when the shallow search underrates the primary line', async () => {
    calls.mockImplementation(async (lines, fen, depth) => {
      if (fen !== game.initialFen) return result(depth)
      const best = result(depth, 'e2e4', depth === 14 ? 20 : 200)
      if (lines === 2) best.second = { scoreType: 'cp', score: 10, depth, pv: ['d2d4'] }
      return best
    })
    const positions = await analyze(game, 18, vi.fn())
    expect(positions[0]).toMatchObject({
      comparisonDepth: 18,
      pairedBest: { score: 200 },
      second: { score: 10 },
    })
  })

  it('uses only one comparison for Quick', async () => {
    const first = await compare(200, 12)
    expect(first).toMatchObject({ depth: 12, comparisonDepth: 12, second: { score: -100 } })
    expect(calls.mock.calls.filter(([n]) => n === 2)).toEqual([[2, game.initialFen, 12]])
  })
})
