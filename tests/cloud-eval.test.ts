import { describe, expect, it, vi } from 'vitest'
import { cloudPosition, standardLine, walkCloud, type CloudEval } from '../src/lib/cloud-eval'
import { parsePgn } from '../src/lib/pgn'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const ITALIAN = 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}
const deep = (moves = 'e2e4 e7e5', cp = 20, second?: string): CloudEval => ({
  fen: START,
  depth: 40,
  pvs: [{ moves, cp }, ...(second ? [{ moves: second, cp: 10 }] : [])],
})

describe('cloud answers', () => {
  it('converts Lichess king-takes-rook castling to standard UCI and stops at illegal moves', () => {
    expect(standardLine(ITALIAN, 'e1h1 g8f6 d2d3 e8h8')).toEqual(['e1g1', 'g8f6', 'd2d3', 'e8g8'])
    expect(standardLine(START, 'e2e4 e2e4 d7d5')).toEqual(['e2e4'])
  })

  it('keeps White-perspective scores as they are for both sides to move', () => {
    // Lichess cp/mate are White's point of view, like Position after normalize().
    const black = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(cloudPosition(black, { fen: black, depth: 30, pvs: [{ moves: 'c7c5', cp: 35 }] }, 18))
      .toMatchObject({ scoreType: 'cp', score: 35, bestMoveUci: 'c7c5', depth: 30, source: 'cloud' })
    expect(cloudPosition(START, { fen: START, depth: 30, pvs: [{ moves: 'e2e4', mate: -4 }] }, 18))
      .toMatchObject({ scoreType: 'mate', score: -4 })
  })

  it('needs at least the preset depth', () => {
    expect(cloudPosition(START, { ...deep(), depth: 17 }, 18)).toBeUndefined()
    expect(cloudPosition(START, { ...deep(), depth: 18 }, 18)).toMatchObject({ depth: 18 })
  })

  it('needs a second line at the same depth when the played move is the best move', () => {
    const played = { uci: 'e2e4', legalMoveCount: 20 }
    expect(cloudPosition(START, deep(), 18, played)).toBeUndefined()
    expect(cloudPosition(START, deep('e2e4', 20, 'd2d4'), 18, played)).toMatchObject({
      second: { scoreType: 'cp', score: 10, depth: 40, pv: ['d2d4'] },
      pairedBest: { scoreType: 'cp', score: 20 },
      comparisonDepth: 40,
    })
    // Another move was played: no runner-up needed, none attached.
    expect(cloudPosition(START, deep(), 18, { uci: 'd2d4', legalMoveCount: 20 })?.second).toBeUndefined()
    // Only one legal move: nothing to compare.
    expect(cloudPosition(START, deep(), 18, { uci: 'e2e4', legalMoveCount: 1 })).toBeDefined()
  })
})

describe('cloud walker', () => {
  const game = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 1-0')
  const fens = [game.initialFen, ...game.plies.map((p) => p.fenAfter)]
  function walk(fetcher: typeof fetch, extra: Partial<Parameters<typeof walkCloud>[0]> = {}) {
    const accepted: number[] = []
    const result = walkCloud({
      count: fens.length,
      depth: 18,
      fenAt: (i) => fens[i],
      played: (i) => game.plies[i],
      done: () => false,
      accept: (i) => accepted.push(i),
      fetch: fetcher,
      ...extra,
    })
    return { accepted, result }
  }
  /** Answers with a deep two-line eval whose best move is the move played. */
  function answer(i: number) {
    const fen = fens[i]!
    const played = game.plies[i]?.uci ?? 'a2a3'
    const other = fen.includes(' w ') ? 'a2a3' : 'a7a6'
    return json({ fen, depth: 35, pvs: [{ moves: played, cp: 30 }, { moves: other, cp: 0 }] })
  }

  it('asks one position at a time, front to back, and stops at the first miss', async () => {
    let active = 0
    const urls: string[] = []
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      expect(++active).toBe(1)
      urls.push(String(url))
      await new Promise((r) => setTimeout(r, 1))
      active--
      const i = fens.indexOf(new URL(String(url)).searchParams.get('fen')!)
      return i < 4 ? answer(i) : json({ error: 'No cloud evaluation available' }, 404)
    }) as unknown as typeof fetch
    const { accepted, result } = walk(fetcher)
    expect(await result).toMatchObject({ requests: 5, hits: 4, stop: 'miss' })
    expect(accepted).toEqual([0, 1, 2, 3])
    expect(new URL(urls[0]!).searchParams.get('multiPv')).toBe('2')
    expect(urls[0]).toContain('https://lichess.org/api/cloud-eval?fen=')
  })

  it('stops for the whole review on 429 or any error', async () => {
    for (const [failure, stop] of [
      [() => json({}, 429), 'rate-limit'],
      [() => json({}, 500), 'error'],
      [() => Promise.reject(new TypeError('Failed to fetch')), 'error'],
    ] as const) {
      let calls = 0
      const fetcher = (async () => (++calls === 1 ? answer(0) : failure())) as unknown as typeof fetch
      const { accepted, result } = walk(fetcher)
      const stats = await result
      expect(stats.requests).toBe(2)
      expect(calls).toBe(2)
      expect(accepted).toEqual([0])
      expect(stats.stop).toBe(stop)
    }
  })

  it('stops at a shallow answer and skips positions already final', async () => {
    const asked: number[] = []
    const fetcher = (async (url: string) => {
      const i = fens.indexOf(new URL(url).searchParams.get('fen')!)
      asked.push(i)
      return i === 3 ? json({ fen: fens[i], depth: 12, pvs: [{ moves: 'a2a3', cp: 0 }] }) : answer(i)
    }) as unknown as typeof fetch
    const { accepted, result } = walk(fetcher, { done: (i) => i === 1 })
    expect(await result).toMatchObject({ stop: 'shallow' })
    expect(asked).toEqual([0, 2, 3])
    expect(accepted).toEqual([0, 2])
  })

  it('stops on abort without another request', async () => {
    const controller = new AbortController()
    let calls = 0
    const fetcher = (async (_url: string, init: RequestInit) => {
      calls++
      controller.abort()
      init.signal?.throwIfAborted()
      return answer(0)
    }) as unknown as typeof fetch
    const { accepted, result } = walk(fetcher, { signal: controller.signal })
    expect(await result).toMatchObject({ stop: 'abort', hits: 0 })
    expect(calls).toBe(1)
    expect(accepted).toEqual([])
  })
})
