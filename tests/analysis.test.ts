import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyze, type Position } from '../src/lib/analysis'
import type { Limits, Search } from '../src/lib/engine'
import { NODE_GROWTH, POSITION_BUDGET_MS, POSITION_NODES } from '../src/lib/config'
import { parsePgn } from '../src/lib/pgn'
import { PositionQueue, workerCount } from '../src/lib/pool'

const { calls, instances } = vi.hoisted(() => ({
  calls: vi.fn<(lines: number, fen: string, depth: number, limits?: Limits) => Promise<Search>>(),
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
    analyze(fen: string, depth: number, _preview?: unknown, limits?: Limits) {
      // A search can ask for its own number of lines (comparison on the lane engine).
      return calls(limits?.lines ?? this.lines, fen, depth, limits)
    }
    ready = Promise.resolve()
    cancel = vi.fn()
    dispose = vi.fn()
  },
  isCancelled: (error: unknown) => (error as Error | undefined)?.name === 'SearchCancelled',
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
    await queue.run(async ({ index: i }) => {
      order.push(i)
      if (i === 0) queue.prioritize(9)
      if (i === 9) queue.prioritize(2)
      if (i === 2) queue.prioritize(9)
    })
    expect(order).toEqual([0, 8, 9, 1, 2, 3, 4, 5, 6, 7, 10])
  })

  it('lets an idle lane take positions waiting behind a slow search in another chunk', async () => {
    const order = (steal: boolean) => {
      const queue = new PositionQueue(6, steal)
      const slow = Promise.withResolvers<void>()
      const taken: [lane: string, index: number][] = []
      const lane = (name: string) =>
        queue.run(async ({ index }) => {
          taken.push([name, index])
          // Position 0 is hard. The other lane finishes its chunk, then helps.
          if (index === 0) await slow.promise
          else await new Promise((r) => setTimeout(r, 1))
          if (taken.length === (steal ? 6 : 4)) slow.resolve()
        })
      return Promise.all([lane('a'), lane('b')]).then(() => taken)
    }
    expect(await order(true)).toEqual([
      ['a', 0],
      ['b', 3],
      ['b', 4],
      ['b', 5],
      ['b', 1],
      ['b', 2],
    ])
    // Without stealing, positions 1 and 2 wait for lane a.
    expect((await order(false)).filter(([lane]) => lane === 'a').map(([, i]) => i)).toEqual([0, 1, 2])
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
    // Lanes take work once their engine is ready.
    await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(4))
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
    expect(calls.mock.calls.filter(([n]) => n === 2).map((c) => c.slice(0, 3))).toEqual([[2, game.initialFen, 14]])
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

  it('can run the comparison on the lane engine itself, with two lines and one worker per lane', async () => {
    calls.mockImplementation(async (lines, fen, depth) => {
      if (fen !== game.initialFen) return result(depth)
      const best = result(depth, 'e2e4', 100)
      if (lines === 2) best.second = { scoreType: 'cp', score: -100, depth, pv: ['d2d4'] }
      return best
    })
    const positions = await analyze(game, 18, vi.fn(), undefined, false, { workers: 2, pairOnLane: true })
    expect(instances.map((e) => e.lines)).toEqual([1, 1])
    expect(positions[0]).toMatchObject({ comparisonDepth: 18, pairedBest: { score: 100 }, second: { score: -100 } })
    const pairs = calls.mock.calls.filter(([n]) => n === 2)
    expect(pairs.map(([, , d, limits]) => [d, limits?.lines])).toEqual([
      [14, 2],
      [18, 2],
    ])
  })

  it('uses only one comparison for Quick', async () => {
    const first = await compare(200, 12)
    expect(first).toMatchObject({ depth: 12, comparisonDepth: 12, second: { score: -100 } })
    expect(calls.mock.calls.filter(([n]) => n === 2).map((c) => c.slice(0, 3))).toEqual([[2, game.initialFen, 12]])
  })
})

describe('per-position budget (C2)', () => {
  const hard = game.plies[4]!.fenAfter // position 5
  const BUDGET = 2000
  const RECHECK = 6000
  const timed = { budgetMs: BUDGET, recheckBudgetMs: RECHECK }

  it('uses the configured budgets, and none for Quick', async () => {
    await analyze(game, 18, vi.fn(), undefined, false, { workers: 1 })
    const first = calls.mock.calls.find(([n]) => n === 1)?.[3]
    if (POSITION_BUDGET_MS || POSITION_NODES) expect(first).toMatchObject({ minDepth: 14 })
    else expect(first).toBeUndefined()
    calls.mockClear()
    await analyze(game, 18, vi.fn(), undefined, false, { workers: 1, budgetMs: BUDGET, nodes: 0 })
    expect(calls.mock.calls.find(([n]) => n === 1)?.[3]).toEqual({ budgetMs: BUDGET, minDepth: 14 })
    calls.mockClear()
    await analyze(game, 12, vi.fn(), undefined, false, { workers: 1, budgetMs: BUDGET, nodes: 1000 })
    expect(calls.mock.calls.every(([, , , limits]) => limits === undefined)).toBe(true)
  })

  it('gives Deep a larger node budget and two-line comparisons twice the nodes', async () => {
    calls.mockImplementation(async (lines, fen, depth) => {
      const best = result(depth, fen === game.initialFen ? 'e2e4' : 'a2a3', 100)
      if (lines === 2) best.second = { scoreType: 'cp', score: -100, depth, pv: ['d2d4'] }
      return best
    })
    const budget = (depth: number) =>
      analyze(game, depth, vi.fn(), undefined, false, { workers: 1, nodes: 100000, budgetMs: 0 }).then(
        () => {
          const all = calls.mock.calls.map(([n, , d, limits]) => [n, d, limits?.nodes])
          calls.mockClear()
          return all
        },
      )
    const standard = await budget(18)
    expect(standard).toContainEqual([1, 18, 100000])
    // The depth-14 probe is cheap and unlimited; the full comparison has 2× the nodes.
    expect(standard).toContainEqual([2, 14, undefined])
    expect(standard).toContainEqual([2, 18, 200000])
    expect(await budget(22)).toContainEqual([1, 22, Math.round(100000 * NODE_GROWTH ** 4)])
  })

  it('holds a capped position back and publishes it once, after a deferred recheck', async () => {
    calls.mockImplementation(async (_lines, fen, depth, limits) => {
      if (fen !== hard) return result(depth)
      if (limits?.budgetMs === BUDGET) return { ...result(15), capped: true }
      return result(depth, 'a2a3', 40)
    })
    const progress = vi.fn()
    const seen: number[] = []
    const positions = await analyze(game, 18, progress, undefined, false, {
      ...timed,
      workers: 2,
      onPosition: (_pos, i) => seen.push(i),
    })
    expect(progress.mock.calls.map(([, i]) => i)).toEqual(positions.map((_, i) => i))
    expect(seen.filter((i) => i === 5)).toHaveLength(1)
    // Black to move: the engine's +40 is -40 from White's side.
    expect(positions[5]).toMatchObject({ depth: 18, score: -40, source: 'local' })
    expect(positions[5]!.capped).toBeUndefined()
    // Lowest priority: the recheck starts only once all main work is handed out,
    // so at most the other lane's last position starts after it.
    const order = calls.mock.calls.filter(([n]) => n === 1).map(([, fen, , l]) => [fen, l?.budgetMs])
    const recheck = order.findIndex(([fen, ms]) => fen === hard && ms === RECHECK)
    expect(recheck).toBeGreaterThanOrEqual(order.length - 2)
  })

  it('publishes an honest, shallower depth when the recheck is capped too', async () => {
    calls.mockImplementation(async (_lines, fen, depth, limits) => {
      if (fen !== hard) return result(depth)
      return { ...result(limits?.budgetMs === BUDGET ? 15 : 16), capped: true }
    })
    const capped = vi.fn()
    const positions = await analyze(game, 18, vi.fn(), undefined, false, {
      ...timed,
      workers: 3,
      onCapped: capped,
    })
    expect(positions[5]).toMatchObject({ depth: 16, capped: true })
    expect(capped).toHaveBeenCalledExactlyOnceWith(5, positions[5])
  })

  it('publishes a capped first pass at once when rechecks are off', async () => {
    calls.mockImplementation(async (_lines, fen, depth) =>
      fen === hard ? { ...result(15), capped: true } : result(depth),
    )
    const positions = await analyze(game, 18, vi.fn(), undefined, false, { budgetMs: BUDGET, recheckBudgetMs: 0 })
    expect(positions[5]).toMatchObject({ depth: 15, capped: true })
    expect(calls.mock.calls.filter(([n, fen]) => n === 1 && fen === hard)).toHaveLength(1)
  })

  it('never accepts a capped result below the minimum depth', async () => {
    calls.mockImplementation(async (_lines, fen, depth) =>
      fen === hard ? { ...result(12), capped: true } : result(depth),
    )
    await expect(analyze(game, 18, vi.fn(), undefined, false, timed)).rejects.toThrow('depth')
  })
})

describe('Lichess cloud (C1)', () => {
  const fens = [game.initialFen, ...game.plies.map((p) => p.fenAfter)]
  const cloudAnswer = (i: number) => {
    const played = game.plies[i]!.uci
    const other = fens[i]!.includes(' w ') ? 'a2a3' : 'a7a6'
    return new Response(
      JSON.stringify({ depth: 40, pvs: [{ moves: played, cp: 25 }, { moves: other, cp: -50 }] }),
    )
  }

  it('fills known positions while lanes skip them, and the lanes do the rest', async () => {
    const engineGate = Promise.withResolvers<void>()
    calls.mockImplementation(async (_lines, _fen, depth) => {
      await engineGate.promise
      return result(depth)
    })
    const fetcher = vi.fn(async (url: string) => {
      const i = fens.indexOf(new URL(url).searchParams.get('fen')!)
      if (i < 4) return cloudAnswer(i)
      engineGate.resolve()
      return new Response('{}', { status: 404 })
    })
    const progress = vi.fn()
    const positions = await analyze(game, 18, progress, undefined, false, {
      workers: 1,
      cloud: true,
      fetch: fetcher as unknown as typeof fetch,
    })
    expect(fetcher).toHaveBeenCalledTimes(5)
    expect(positions.slice(0, 4).map((p) => p.source)).toEqual(['cloud', 'cloud', 'cloud', 'cloud'])
    expect(positions[0]).toMatchObject({ depth: 40, bestMoveUci: 'e2e4', score: 25, second: { score: -50 } })
    expect(positions[4]).toMatchObject({ source: 'local', depth: 18 })
    // The one lane had already started position 0; it skipped 1 to 3.
    const searched = calls.mock.calls.filter(([n]) => n === 1).map(([, fen]) => fens.indexOf(fen))
    expect(searched).not.toContain(1)
    expect(searched).not.toContain(2)
    expect(searched).not.toContain(3)
    expect(progress.mock.calls.map(([, i]) => i)).toEqual(positions.map((_, i) => i))
  })

  it('frees a lane that is still searching a position the cloud has just filled', async () => {
    const search = Promise.withResolvers<Search>()
    const answered = Promise.withResolvers<void>()
    calls.mockImplementation(async (_lines, fen, depth) =>
      fen === fens[0] ? search.promise : result(depth),
    )
    const fetcher = vi.fn(async (url: string) => {
      const i = fens.indexOf(new URL(url).searchParams.get('fen')!)
      // The lane has started position 0 before the cloud answers it.
      if (i === 0) await vi.waitFor(() => expect(calls).toHaveBeenCalled())
      if (i === 1) answered.resolve()
      return i < 1 ? cloudAnswer(i) : new Response('{}', { status: 404 })
    })
    const task = analyze(game, 18, vi.fn(), undefined, false, {
      workers: 1,
      cloud: true,
      fetch: fetcher as unknown as typeof fetch,
    })
    await answered.promise
    const lane = instances.find((e) => e.lines === 1) as unknown as { cancel: ReturnType<typeof vi.fn> }
    expect(lane.cancel).toHaveBeenCalledOnce()
    search.reject(Object.assign(new Error('Search cancelled.'), { name: 'SearchCancelled' }))
    const positions = await task
    expect(positions[0]).toMatchObject({ source: 'cloud', depth: 40 })
    expect(positions.slice(1, -1).every((p) => p.source === 'local')).toBe(true)
  })

  it('runs fully local, with no error, when the network fails', async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    const positions = await analyze(game, 18, vi.fn(), undefined, false, {
      cloud: true,
      fetch: fetcher as unknown as typeof fetch,
    })
    expect(fetcher).toHaveBeenCalledOnce()
    expect(positions.slice(0, -1).every((p) => p.source === 'local' && p.depth === 18)).toBe(true)
  })

  it('stops the cloud walker and every worker on abort', async () => {
    const controller = new AbortController()
    const blocked = Promise.withResolvers<Search>()
    calls.mockReturnValue(blocked.promise)
    let signal: AbortSignal | undefined
    const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined
      return new Promise<Response>((_, reject) =>
        signal!.addEventListener('abort', () => reject(signal!.reason)),
      )
    })
    const task = analyze(game, 18, vi.fn(), controller.signal, false, {
      workers: 2,
      cloud: true,
      fetch: fetcher as unknown as typeof fetch,
    })
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce())
    controller.abort()
    expect(signal?.aborted).toBe(true)
    for (const worker of instances) expect(worker.dispose).toHaveBeenCalledOnce()
    blocked.resolve(result(18))
    await expect(task).rejects.toMatchObject({ name: 'AbortError' })
    await new Promise((r) => setTimeout(r, 5))
    expect(fetcher).toHaveBeenCalledOnce()
  })
})

describe('search service control', () => {
  it('reserve holds lanes back from new jobs but always leaves one working', async () => {
    const queue = new PositionQueue(30)
    let active = 0
    const peaks: number[] = []
    let jobs = 0
    const lane = () =>
      queue.run(async () => {
        peaks.push(++active)
        jobs++
        if (jobs === 1) queue.reserve(5)
        if (jobs === 12) queue.reserve(0)
        await new Promise((r) => setTimeout(r, 1))
        active--
      })
    await Promise.all([lane(), lane(), lane()])
    expect(jobs).toBe(30)
    // Lanes already running finish, then only one lane starts work while reserved.
    expect(peaks.slice(4, 11).every((n) => n === 1)).toBe(true)
    expect(Math.max(...peaks.slice(14))).toBe(3)
  })

  it('registers prioritize and reserve with the caller', async () => {
    let control: { prioritize: (i: number) => void; reserve: (n: number) => void } | undefined
    await analyze(game, 12, vi.fn(), undefined, false, {
      workers: 2,
      registerControl: (c) => (control = c),
    })
    expect(typeof control?.prioritize).toBe('function')
    expect(typeof control?.reserve).toBe('function')
  })
})
