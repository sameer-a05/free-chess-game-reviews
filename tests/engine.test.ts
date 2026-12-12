import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Engine } from '../src/lib/engine'
import { HASH_MB, SEARCH_TIMEOUT_MS } from '../src/lib/config'

class TestWorker {
  sent: string[] = []
  onmessage!: (event: { data: string }) => void
  terminate = vi.fn()
  constructor() {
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
