import { Chess } from 'chess.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEPTH_DEEP, DEPTH_QUICK, DEPTH_STANDARD, EXPLORATION_CACHE } from '../src/lib/config'
import type { Engine, Search } from '../src/lib/engine'
import { Explorer } from '../src/lib/explore'

const { analyze, dispose } = vi.hoisted(() => ({
  analyze: vi.fn<Engine['analyze']>(),
  dispose: vi.fn<() => void>(),
}))
vi.mock('../src/lib/engine', () => ({
  Engine: class {
    analyze = analyze
    dispose = dispose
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
    expect(dispose).toHaveBeenCalledOnce()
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
    expect(dispose).toHaveBeenCalledTimes(2)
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
    expect(dispose).toHaveBeenCalledTimes(2)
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
