import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LineSearch, type TopLines } from '../src/lib/top-lines'

class TestWorker {
  sent: string[] = []
  onmessage!: (event: { data: string }) => void
  onerror?: () => void
  terminate = vi.fn()
  constructor(readonly url: string) {
    worker = this
  }
  postMessage(command: string) {
    this.sent.push(command)
  }
  emit(...lines: string[]) {
    this.onmessage({ data: lines.join('\n') })
  }
}

let worker: TestWorker
const blackToMove = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('browser', { runtime: { getURL: (path: string) => path } })
  vi.stubGlobal('Worker', TestWorker)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('runs a separate MultiPV session and publishes only complete depths in White POV', async () => {
  const progress = vi.fn<(top: TopLines) => void>()
  const search = new LineSearch()
  const result = search.run(blackToMove, 12, 3, progress)
  expect(worker.url).toBe('/stockfish/stockfish-19-lite-single.js')
  worker.emit('uciok')
  expect(worker.sent).toContain('setoption name MultiPV value 3')
  worker.emit('readyok')
  expect(worker.sent.slice(-3)).toEqual(['ucinewgame', 'position fen ' + blackToMove, 'go depth 12'])
  worker.emit(
    'info depth 11 multipv 1 score cp 20 pv c7c5 g1f3',
    'info depth 11 multipv 2 score cp 10 pv e7e5',
    'info depth 11 multipv 3 score cp 5 pv e7e6',
    'info depth 12 multipv 1 score cp 25 pv c7c5 g1f3 d7d6',
    'info depth 12 multipv 2 score cp 15 lowerbound pv e7e5',
  )
  expect(progress).toHaveBeenCalledOnce()
  expect(progress.mock.calls[0]![0].depth).toBe(11)
  worker.emit(
    'info depth 12 multipv 2 score cp 12 pv e7e5 g1f3',
    'info depth 12 multipv 3 score mate -3 pv e7e6',
  )
  worker.emit('bestmove c7c5')
  const top = await result
  expect(top.depth).toBe(12)
  expect(top.lines).toEqual([
    { scoreType: 'cp', score: -25, uci: 'c7c5', pv: ['c7c5', 'g1f3', 'd7d6'] },
    { scoreType: 'cp', score: -12, uci: 'e7e5', pv: ['e7e5', 'g1f3'] },
    { scoreType: 'mate', score: 3, uci: 'e7e6', pv: ['e7e6'] },
  ])
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('rejects and terminates on dispose', async () => {
  const search = new LineSearch()
  const result = search.run(blackToMove, 18, 3)
  worker.emit('uciok', 'readyok')
  search.dispose()
  await expect(result).rejects.toThrow('canceled')
  expect(worker.terminate).toHaveBeenCalledOnce()
})

it('fails without a complete depth', async () => {
  const search = new LineSearch()
  const result = search.run(blackToMove, 18, 2)
  worker.emit('uciok', 'readyok', 'info depth 1 multipv 1 score cp 1 pv c7c5', 'bestmove c7c5')
  await expect(result).rejects.toThrow('no complete')
})

it('asks for no more lines than there are legal moves, so a depth can complete', async () => {
  // White is in check with exactly two legal moves: Kh2 and Kxg1.
  const twoMoves = 'k7/8/8/8/8/8/8/6rK w - - 0 1'
  const search = new LineSearch()
  const result = search.run(twoMoves, 12, 3)
  worker.emit('uciok')
  expect(worker.sent).toContain('setoption name MultiPV value 2')
  worker.emit(
    'readyok',
    'info depth 12 multipv 1 score cp 0 pv h1g1',
    'info depth 12 multipv 2 score mate -5 pv h1h2 g1g2',
    'bestmove h1g1',
  )
  const top = await result
  expect(top.depth).toBe(12)
  expect(top.lines.map((line) => line.uci)).toEqual(['h1g1', 'h1h2'])
})

it('rejects at once in a position without legal moves', async () => {
  const mated = 'k7/8/8/8/8/8/6PP/5r1K w - - 0 1'
  await expect(new LineSearch().run(mated, 12, 3)).rejects.toThrow('No legal moves')
})
