import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Engine, engineUrl } from '../src/lib/engine'
import { HASH_MB, SEARCH_TIMEOUT_MS } from '../src/lib/config'

class TestWorker {
  sent: string[] = []
  onmessage!: (event: { data: string }) => void
  terminate = vi.fn()
  constructor(public url: string) {
    worker = this
  }
  postMessage(command: string) {
    this.sent.push(command)
  }
  emit(data: string) {
    this.onmessage({ data })
  }
}

let worker: TestWorker
let engine: Engine

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('browser', { runtime: { getURL: (path: string) => path } })
  vi.stubGlobal('Worker', TestWorker)
  engine = new Engine()
})

afterEach(() => {
  engine.dispose()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('waits for UCI readiness and serializes searches through bestmove', async () => {
  const first = engine.analyze('first', 18)
  const second = engine.analyze('second', 12)
  expect(worker.sent).toEqual(['uci'])
  worker.emit('uciok')
  expect(worker.sent).toEqual([
    'uci',
    'setoption name Hash value ' + HASH_MB,
    'setoption name MultiPV value 2',
    'isready',
  ])
  worker.emit('readyok')
  expect(worker.sent.slice(-3)).toEqual(['ucinewgame', 'position fen first', 'go depth 18'])
  worker.emit('info depth 17 score cp 10 pv e2e4')
  worker.emit('info depth 18 seldepth 28 multipv 1 score cp -55 time 10 pv d2d4 d7d5')
  worker.emit('info depth 18 score cp -90 lowerbound pv d2d4')
  expect(worker.sent.at(-1)).toBe('go depth 18')
  worker.emit('bestmove d2d4 ponder d7d5')
  await expect(first).resolves.toEqual({
    scoreType: 'cp',
    score: -55,
    depth: 18,
    bestMoveUci: 'd2d4',
    pv: ['d2d4', 'd7d5'],
  })
  expect(worker.sent.slice(-2)).toEqual(['position fen second', 'go depth 12'])
  worker.emit('info depth 12 score mate -3 pv a7a8q\nbestmove a7a8q')
  await expect(second).resolves.toMatchObject({
    scoreType: 'mate',
    score: -3,
    depth: 12,
    bestMoveUci: 'a7a8q',
  })
})

it('never returns a shallow search as full depth', async () => {
  const result = engine.analyze('fen', 18)
  worker.emit('uciok\nreadyok\ninfo depth 7 score cp 88 pv e2e4\nbestmove e2e4')
  await expect(result).rejects.toThrow('depth 18')
})

it('rejects active and pending jobs when closed', async () => {
  worker.emit('uciok\nreadyok')
  const active = engine.analyze('first', 12)
  const pending = engine.analyze('second', 12)
  engine.dispose()
  await expect(active).rejects.toThrow('canceled')
  await expect(pending).rejects.toThrow('canceled')
  await expect(engine.analyze('third', 12)).rejects.toThrow('closed')
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('times out a stalled worker', async () => {
  const result = engine.analyze('fen', 12)
  vi.advanceTimersByTime(SEARCH_TIMEOUT_MS)
  await expect(result).rejects.toThrow('timed out')
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('keeps both complete principal variations at the requested depth', async () => {
  const result = engine.analyze('fen', 18)
  worker.emit('uciok\nreadyok')
  worker.emit('info depth 18 multipv 1 score cp 150 pv d2d4')
  worker.emit('info depth 18 multipv 2 score mate -2 pv c2c4')
  worker.emit('bestmove d2d4')
  await expect(result).resolves.toMatchObject({
    score: 150,
    second: { score: -2, scoreType: 'mate', depth: 18, pv: ['c2c4'] },
  })
})

it('loads the Lite build by default and the full build only when asked', () => {
  expect(worker.url).toBe('/stockfish/stockfish-19-lite-single.js')
  expect(engineUrl('lite', true)).toBe('/stockfish/stockfish-19-lite.js')
  expect(engineUrl('full', false)).toBe('/stockfish/stockfish-19-single.js')
  expect(engineUrl('full', true)).toBe('/stockfish/stockfish-19.js')
  const full = new Engine(1, false, 64, 'full')
  expect(worker.url).toBe('/stockfish/stockfish-19-single.js')
  full.dispose()
})

it('stops at the budget with the deepest completed depth and ignores the unfinished one', async () => {
  const single = new Engine(1)
  const result = single.analyze('fen', 18, undefined, { budgetMs: 1000, minDepth: 14 })
  worker.emit('uciok\nreadyok')
  worker.emit('info depth 14 score cp 30 pv e2e4 e7e5')
  worker.emit('info depth 15 score cp 35 pv d2d4 d7d5')
  worker.emit('info depth 16 score cp 99 upperbound pv c2c4')
  expect(worker.sent).not.toContain('stop')
  vi.advanceTimersByTime(1000)
  expect(worker.sent.at(-1)).toBe('stop')
  // After stop, Stockfish reports the interrupted iteration as if complete.
  worker.emit('info depth 16 score cp 80 pv c2c4')
  worker.emit('bestmove c2c4')
  await expect(result).resolves.toEqual({
    scoreType: 'cp',
    score: 35,
    depth: 15,
    bestMoveUci: 'd2d4',
    pv: ['d2d4', 'd7d5'],
    capped: true,
  })
  single.dispose()
})

it('keeps searching past the budget until the minimum depth completes', async () => {
  const single = new Engine(1)
  const result = single.analyze('fen', 18, undefined, { budgetMs: 500, minDepth: 14 })
  worker.emit('uciok\nreadyok\ninfo depth 12 score cp 10 pv e2e4')
  vi.advanceTimersByTime(500)
  worker.emit('info depth 13 score cp 10 pv e2e4')
  expect(worker.sent).not.toContain('stop')
  worker.emit('info depth 14 score cp 12 pv e2e4')
  expect(worker.sent.at(-1)).toBe('stop')
  worker.emit('bestmove e2e4')
  await expect(result).resolves.toMatchObject({ depth: 14, capped: true })
  single.dispose()
})

it('finishes normally inside the budget and is not capped', async () => {
  const single = new Engine(1)
  const result = single.analyze('fen', 18, undefined, { budgetMs: 1000, minDepth: 14 })
  worker.emit('uciok\nreadyok\ninfo depth 18 score cp 10 pv e2e4\nbestmove e2e4')
  vi.advanceTimersByTime(5000)
  expect(worker.sent).not.toContain('stop')
  const search = await result
  expect(search.depth).toBe(18)
  expect(search.capped).toBeUndefined()
  single.dispose()
})

it('with two lines, stops only once both lines of an iteration are in', async () => {
  const result = engine.analyze('fen', 18, undefined, { budgetMs: 100, minDepth: 14 })
  worker.emit('uciok\nreadyok')
  worker.emit('info depth 15 multipv 1 score cp 50 pv e2e4')
  worker.emit('info depth 15 multipv 2 score cp 10 pv d2d4')
  worker.emit('info depth 16 multipv 1 score cp 60 pv e2e4')
  vi.advanceTimersByTime(100)
  expect(worker.sent).not.toContain('stop')
  worker.emit('info depth 16 multipv 2 score cp 5 pv c2c4')
  expect(worker.sent.at(-1)).toBe('stop')
  worker.emit('bestmove e2e4')
  await expect(result).resolves.toMatchObject({
    depth: 16,
    capped: true,
    second: { depth: 16, score: 5, pv: ['c2c4'] },
  })
})

it('reports readiness once, and a failure to start before it', async () => {
  let ready = false
  void engine.ready.then(() => (ready = true))
  worker.emit('uciok')
  await Promise.resolve()
  expect(ready).toBe(false)
  worker.emit('readyok')
  await engine.ready
  const failing = new Engine()
  failing.dispose()
  await expect(failing.ready).rejects.toThrow('canceled')
})

it('cancels the active search at once and queued ones, then keeps working', async () => {
  worker.emit('uciok\nreadyok')
  const active = engine.analyze('first', 18)
  const queued = engine.analyze('second', 18)
  worker.emit('info depth 9 multipv 1 score cp 10 pv e2e4')
  engine.cancel()
  expect(worker.sent.at(-1)).toBe('stop')
  await expect(queued).rejects.toMatchObject({ name: 'SearchCancelled' })
  // Lines after stop are ignored; bestmove ends the cancelled job without a result.
  worker.emit('info depth 18 multipv 1 score cp 10 pv e2e4\nbestmove e2e4')
  await expect(active).rejects.toMatchObject({ name: 'SearchCancelled' })
  engine.cancel()
  expect(worker.sent.filter((c) => c === 'stop')).toHaveLength(1)
  const next = engine.analyze('third', 12)
  expect(worker.sent.at(-1)).toBe('go depth 12')
  worker.emit('info depth 12 multipv 1 score cp 5 pv d2d4\ninfo depth 12 multipv 2 score cp 1 pv e2e4')
  worker.emit('bestmove d2d4')
  await expect(next).resolves.toMatchObject({ depth: 12, bestMoveUci: 'd2d4' })
  expect(worker.terminate).not.toHaveBeenCalled()
})

it('switches MultiPV for one search when asked and waits for the runner-up only then', async () => {
  const single = new Engine(1)
  worker.emit('uciok\nreadyok')
  expect(worker.sent).toContain('setoption name MultiPV value 1')
  const pair = single.analyze('fen', 18, undefined, { lines: 2, budgetMs: 100, minDepth: 14 })
  expect(worker.sent.slice(-3)).toEqual(['setoption name MultiPV value 2', 'position fen fen', 'go depth 18'])
  worker.emit('info depth 15 multipv 1 score cp 50 pv e2e4')
  vi.advanceTimersByTime(100)
  expect(worker.sent).not.toContain('stop')
  worker.emit('info depth 15 multipv 2 score cp 10 pv d2d4')
  expect(worker.sent.at(-1)).toBe('stop')
  worker.emit('bestmove e2e4')
  await expect(pair).resolves.toMatchObject({ depth: 15, capped: true, second: { depth: 15, score: 10 } })
  const one = single.analyze('fen', 12)
  expect(worker.sent.slice(-3)).toEqual(['setoption name MultiPV value 1', 'position fen fen', 'go depth 12'])
  worker.emit('info depth 12 multipv 1 score cp 5 pv d2d4\nbestmove d2d4')
  expect((await one).second).toBeUndefined()
  const same = single.analyze('fen', 12)
  expect(worker.sent.filter((c) => c.startsWith('setoption name MultiPV'))).toHaveLength(3)
  single.dispose()
  await expect(same).rejects.toThrow('canceled')
})

it('stops at the node budget with the deepest iteration completed before it', async () => {
  const single = new Engine(1)
  const result = single.analyze('fen', 18, undefined, { nodes: 50000, minDepth: 14 })
  worker.emit('uciok\nreadyok')
  expect(worker.sent.at(-1)).toBe('go depth 18 nodes 50000')
  worker.emit('info depth 15 seldepth 20 multipv 1 score cp 35 nodes 30000 nps 1 pv d2d4 d7d5')
  worker.emit('info depth 16 seldepth 22 multipv 1 score cp 40 nodes 45000 nps 1 pv d2d4 g8f6')
  // Stockfish stops itself and reports the unfinished iteration as if complete.
  worker.emit('info depth 17 seldepth 24 multipv 1 score cp 90 nodes 50210 nps 1 pv c2c4')
  worker.emit('bestmove c2c4')
  await expect(result).resolves.toEqual({
    scoreType: 'cp',
    score: 40,
    depth: 16,
    bestMoveUci: 'd2d4',
    pv: ['d2d4', 'g8f6'],
    capped: true,
  })
  expect(worker.sent).not.toContain('stop')
  single.dispose()
})

it('finishes the minimum depth without the node budget when it runs out too soon', async () => {
  const single = new Engine(1)
  const result = single.analyze('fen', 18, undefined, { nodes: 1000, minDepth: 14 })
  worker.emit('uciok\nreadyok')
  worker.emit('info depth 9 multipv 1 score cp 5 nodes 900 pv e2e4')
  worker.emit('info depth 10 multipv 1 score cp 7 nodes 1100 pv e2e4')
  worker.emit('bestmove e2e4')
  expect(worker.sent.at(-1)).toBe('go depth 14')
  worker.emit('info depth 14 multipv 1 score cp 12 nodes 9000 pv e2e4 e7e5')
  worker.emit('bestmove e2e4')
  await expect(result).resolves.toMatchObject({ depth: 14, score: 12, capped: true })
  single.dispose()
})

it('is not capped when the search completes inside the node budget', async () => {
  const pair = engine.analyze('fen', 18, undefined, { nodes: 10 ** 7, minDepth: 14 })
  worker.emit('uciok\nreadyok')
  worker.emit('info depth 18 multipv 1 score cp 20 nodes 5000 pv e2e4')
  worker.emit('info depth 18 multipv 2 score cp 10 nodes 5000 pv d2d4')
  worker.emit('bestmove e2e4')
  const search = await pair
  expect(search).toMatchObject({ depth: 18, second: { depth: 18 } })
  expect(search.capped).toBeUndefined()
})
