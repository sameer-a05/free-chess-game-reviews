import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEPTH_DEEP, DEPTH_QUICK, DEPTH_STANDARD, EXPLORATION_CACHE } from '../src/lib/config'
import type { Engine, Search } from '../src/lib/engine'
import { Explorer } from '../src/lib/explore'
import type { LineSearch, TopLines } from '../src/lib/top-lines'
import type { Position } from '../src/lib/analysis'

const { analyze, dispose, runLines, disposeLines } = vi.hoisted(() => ({
  analyze: vi.fn<Engine['analyze']>(),
  dispose: vi.fn<() => void>(),
  runLines: vi.fn<LineSearch['run']>(),
  disposeLines: vi.fn<() => void>(),
}))
vi.mock('../src/lib/engine', () => ({
  Engine: class {
    analyze = analyze
    dispose = dispose
  },
}))
vi.mock('../src/lib/top-lines', () => ({
  LineSearch: class {
    run = runLines
    dispose = disposeLines
  },
}))

const white = new Chess().fen()
const black = new Chess().move('e4').after
const request = { fen: black, depth: DEPTH_STANDARD }
const quick: Search = {
  depth: DEPTH_QUICK,
  scoreType: 'cp',
  score: 30,
  bestMoveUci: 'e7e5',
  pv: ['e7e5'],
}
const final = { ...quick, depth: DEPTH_STANDARD, score: 15, bestMoveUci: 'c7c5', pv: ['c7c5'] }
const refresh = vi.fn()
const error = vi.fn()

describe('private variation analysis', () => {
  beforeEach(() => vi.resetAllMocks())

  it('publishes one quick preview then the final line in White POV', async () => {
    const explorer = new Explorer()
    const pending = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(pending.promise)
    const search = explorer.search([request], refresh, error)
    const preview = analyze.mock.calls[0]![2]!
    preview({ ...quick, depth: DEPTH_QUICK - 1 })
    expect(explorer.lookup(black)).toBeUndefined()
    preview(quick)
    preview(quick)
    preview({ ...quick, depth: DEPTH_QUICK + 1 })
    expect(refresh).toHaveBeenCalledOnce()
    expect(explorer.lookup(black)).toMatchObject({ ...quick, score: -quick.score })
    pending.resolve(final)
    await search
    expect(explorer.lookup(black)).toMatchObject({ ...final, score: -final.score })
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(error).not.toHaveBeenCalled()
    // A finished search keeps its idle worker (and hash) for the next position.
    expect(dispose).not.toHaveBeenCalled()
  })

  it('discards late previews and results after switching positions without stopping the new worker', async () => {
    const explorer = new Explorer()
    const old = Promise.withResolvers<Search>()
    const next = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise)
    const previous = explorer.search([request, request], refresh, error)
    const current = explorer.search([{ fen: white, depth: DEPTH_STANDARD }], refresh, error)
    analyze.mock.calls[0]![2]!(quick)
    old.resolve(final)
    await previous
    expect(explorer.lookup(black)).toBeUndefined()
    expect(refresh).not.toHaveBeenCalled()
    expect(analyze).toHaveBeenCalledTimes(2)
    expect(dispose).toHaveBeenCalledOnce()
    next.resolve({ ...final, bestMoveUci: 'e2e4', pv: ['e2e4'] })
    await current
    expect(explorer.lookup(white)).toMatchObject({ score: final.score, bestMoveUci: 'e2e4' })
    expect(refresh).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
    expect(error).not.toHaveBeenCalled()
  })

  it('does not report a stale worker rejection on explicit cancellation', async () => {
    const explorer = new Explorer()
    const pending = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(pending.promise)
    const search = explorer.search([request], refresh, error)
    explorer.cancel()
    pending.reject(new Error('Worker closed'))
    await search
    expect(error).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('reports an active error, stops its queue and releases the worker before retry', async () => {
    const explorer = new Explorer()
    const failure = new Error('Timeout')
    analyze.mockRejectedValueOnce(failure).mockResolvedValueOnce(final)
    await explorer.search([request, request], refresh, error)
    expect(error).toHaveBeenCalledExactlyOnceWith(failure)
    expect(analyze).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
    expect(explorer.lookup(black)).toBeUndefined()
    await explorer.search([request], refresh, error)
    expect(refresh).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('evicts the oldest position at the configured limit and keeps results private', async () => {
    const explorer = new Explorer()
    const requests = Array.from({ length: EXPLORATION_CACHE + 1 }, (_, i) => ({
      ...request,
      fen: black.replace(/\d+$/, String(i + 1)),
    }))
    analyze.mockResolvedValue(final)
    await explorer.search(requests, refresh, error)
    expect(explorer.lookup(requests[0]!.fen)).toBeUndefined()
    expect(requests.slice(1).every(({ fen }) => explorer.lookup(fen)?.depth === DEPTH_STANDARD)).toBe(
      true,
    )
    expect(new Explorer().lookup(requests[1]!.fen)).toBeUndefined()
    expect(dispose).not.toHaveBeenCalled()
    explorer.cancel()
    expect(dispose).toHaveBeenCalledOnce()
  })

  it('prefers deeper evaluations, the game on a tie, and game terminals at depth zero', async () => {
    const explorer = new Explorer()
    const deeper = { ...final, depth: DEPTH_DEEP }
    const terminal = { ...final, depth: 0, bestMoveUci: '', pv: [], score: 0 }
    analyze.mockResolvedValueOnce(final)
    await explorer.search([request], refresh, error)
    expect(explorer.lookup(black, quick)?.depth).toBe(DEPTH_STANDARD)
    expect(explorer.lookup(black, final)).toBe(final)
    expect(explorer.lookup(black, deeper)).toBe(deeper)
    expect(explorer.lookup(black, terminal)).toBe(terminal)
    expect(explorer.lookup(white, quick)).toBe(quick)
    analyze.mockImplementationOnce(async (_fen, _depth, preview) => {
      preview!(quick)
      return deeper
    })
    await explorer.search([{ fen: black, depth: DEPTH_DEEP }], refresh, error)
    expect(refresh).toHaveBeenCalledTimes(2) // The weaker preview was ignored.
    expect(explorer.lookup(black, final)?.depth).toBe(DEPTH_DEEP)
    analyze.mockResolvedValueOnce(final)
    await explorer.search([request], refresh, error)
    expect(explorer.lookup(black)?.depth).toBe(DEPTH_DEEP)
  })
})

describe('interactive lane (1.4)', () => {
  beforeEach(() => vi.resetAllMocks())
  const main: Position = { ...final, bestMoveUci: 'd7d5', pv: ['d7d5'] }

  it('reuses the main analysis through known(fen) instead of searching again', async () => {
    const onBusy = vi.fn()
    const known = vi.fn((fen: string) => (fen === black ? main : undefined))
    const explorer = new Explorer({ known, onBusy })
    await explorer.search([request], refresh, error, { fen: black })
    expect(analyze).not.toHaveBeenCalled()
    expect(onBusy).not.toHaveBeenCalled()
    expect(explorer.lookup(black)).toBe(main)
    // A shallower main result (for example a capped one) is not enough for the target.
    known.mockImplementation((fen) => (fen === black ? { ...main, depth: 14 } : undefined))
    analyze.mockResolvedValueOnce(final)
    await explorer.search([request], refresh, error, { fen: black })
    expect(analyze).toHaveBeenCalledOnce()
    expect(onBusy.mock.calls).toEqual([[true], [false]])
    expect(explorer.lookup(black)?.depth).toBe(DEPTH_STANDARD)
  })

  it('skips a queued job when the main analysis reaches it first', async () => {
    let ready = false
    const explorer = new Explorer({ known: (fen) => (ready && fen === white ? main : undefined) })
    const first = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(first.promise)
    const search = explorer.search([request, { fen: white, depth: DEPTH_STANDARD }], refresh, error)
    ready = true
    first.resolve(final)
    await search
    expect(analyze).toHaveBeenCalledOnce()
    expect(analyze.mock.calls[0]![0]).toBe(black)
  })

  it('never publishes a superseded position during rapid navigation', async () => {
    const onBusy = vi.fn()
    const explorer = new Explorer({ onBusy })
    const fens = [black, white, new Chess().move('d4').after]
    const pending = fens.map(() => Promise.withResolvers<Search>())
    for (const p of pending) analyze.mockReturnValueOnce(p.promise)
    const searches = fens.map((fen) =>
      explorer.search([{ fen, depth: DEPTH_STANDARD }], refresh, error, { fen }),
    )
    // Late callbacks from the first two positions arrive after the switch.
    analyze.mock.calls[0]![2]!(quick)
    analyze.mock.calls[1]![2]!({ ...quick, bestMoveUci: 'e2e4', pv: ['e2e4'] })
    pending[0]!.resolve(final)
    pending[1]!.resolve({ ...final, bestMoveUci: 'e2e4', pv: ['e2e4'] })
    await Promise.all(searches.slice(0, 2))
    expect(explorer.lookup(fens[0]!)).toBeUndefined()
    expect(explorer.lookup(fens[1]!)).toBeUndefined()
    expect(explorer.status(fens[2]!)).toMatchObject({ depth: 0, target: DEPTH_STANDARD })
    expect(explorer.status(fens[0]!)).toBeUndefined()
    expect(refresh).not.toHaveBeenCalled()
    pending[2]!.resolve({ ...final, bestMoveUci: 'd7d5', pv: ['d7d5'] })
    await searches[2]
    expect(explorer.lookup(fens[2]!)).toMatchObject({ bestMoveUci: 'd7d5' })
    expect(refresh).toHaveBeenCalledOnce()
    // Two cancellations dispose two active workers; busy flips only at the ends.
    expect(dispose).toHaveBeenCalledTimes(2)
    expect(onBusy.mock.calls).toEqual([[true], [false]])
    expect(error).not.toHaveBeenCalled()
  })

  it('reports thinking depth for the displayed position and keeps previews out of final()', async () => {
    const progress = vi.fn()
    const explorer = new Explorer()
    const pending = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(pending.promise)
    const search = explorer.search([request], refresh, error, { fen: black, progress })
    const preview = analyze.mock.calls[0]![2]!
    preview({ ...quick, depth: 9 })
    expect(explorer.status(black)?.depth).toBe(9)
    preview(quick)
    expect(explorer.isPreview(explorer.lookup(black))).toBe(true)
    expect(explorer.final(black)).toBeUndefined()
    preview({ ...quick, depth: 15 })
    expect(explorer.status(black)).toEqual({ fen: black, depth: 15, target: DEPTH_STANDARD })
    expect(explorer.status(white)).toBeUndefined()
    expect(progress).toHaveBeenCalledTimes(3) // start, 9 and 15; depth 12 refreshes instead
    pending.resolve(final)
    await search
    expect(explorer.final(black)).toMatchObject({ depth: DEPTH_STANDARD })
    expect(explorer.status(black)).toBeUndefined()
  })

  it('keeps the running search when asked again for the same position', async () => {
    const explorer = new Explorer()
    const pending = Promise.withResolvers<Search>()
    analyze.mockReturnValueOnce(pending.promise)
    const search = explorer.search([request], refresh, error, { fen: black })
    await explorer.search([request], refresh, error, { fen: black })
    expect(analyze).toHaveBeenCalledOnce()
    expect(dispose).not.toHaveBeenCalled()
    pending.resolve(final)
    await search
    expect(explorer.final(black)?.depth).toBe(DEPTH_STANDARD)
  })

  it('lists top choices after the single-line search, in one worker at a time', async () => {
    const explorer = new Explorer()
    const top: TopLines = {
      depth: DEPTH_STANDARD,
      lines: [
        { scoreType: 'cp', score: -20, uci: 'c7c5', pv: ['c7c5'] },
        { scoreType: 'cp', score: -25, uci: 'e7e5', pv: ['e7e5'] },
        { scoreType: 'cp', score: -30, uci: 'e7e6', pv: ['e7e6'] },
      ],
    }
    const lines = Promise.withResolvers<TopLines>()
    analyze.mockResolvedValueOnce(final)
    runLines.mockReturnValueOnce(lines.promise)
    const search = explorer.search([request], refresh, error, {
      fen: black,
      lines: { fen: black, depth: DEPTH_STANDARD },
    })
    await vi.waitFor(() => expect(runLines).toHaveBeenCalledOnce())
    // The primary best move came first, from the single-line search.
    expect(explorer.final(black)?.bestMoveUci).toBe('c7c5')
    expect(dispose).toHaveBeenCalledOnce()
    expect(runLines.mock.calls[0]!.slice(0, 3)).toEqual([black, DEPTH_STANDARD, 3])
    expect(explorer.status(black)).toMatchObject({ lines: true })
    runLines.mock.calls[0]![3]!({ ...top, depth: 10 })
    expect(explorer.topLines(black)?.depth).toBe(10)
    lines.resolve(top)
    await search
    expect(explorer.topLines(black)).toEqual(top)
    expect(explorer.topLines(white)).toBeUndefined()
    // Already listed: asking again does not search.
    await explorer.search([], refresh, error, { fen: black, lines: { fen: black, depth: DEPTH_STANDARD } })
    expect(runLines).toHaveBeenCalledOnce()
  })

  it('cancels top choices the instant the position changes and drops their late results', async () => {
    const onBusy = vi.fn()
    const explorer = new Explorer({ onBusy, known: (fen) => (fen === black ? main : undefined) })
    const lines = Promise.withResolvers<TopLines>()
    runLines.mockReturnValueOnce(lines.promise)
    const old = explorer.search([request], refresh, error, {
      fen: black,
      lines: { fen: black, depth: DEPTH_STANDARD },
    })
    await vi.waitFor(() => expect(runLines).toHaveBeenCalledOnce())
    expect(analyze).not.toHaveBeenCalled() // known(fen) answered the single-line part
    analyze.mockResolvedValueOnce({ ...final, bestMoveUci: 'e2e4', pv: ['e2e4'] })
    const next = explorer.search([{ fen: white, depth: DEPTH_STANDARD }], refresh, error, { fen: white })
    expect(disposeLines).toHaveBeenCalledOnce()
    runLines.mock.calls[0]![3]!({ depth: 12, lines: [] })
    lines.resolve({ depth: DEPTH_STANDARD, lines: [] })
    await Promise.all([old, next])
    expect(explorer.topLines(black)).toBeUndefined()
    expect(explorer.final(white)?.bestMoveUci).toBe('e2e4')
    expect(onBusy.mock.calls).toEqual([[true], [false]])
  })
})
