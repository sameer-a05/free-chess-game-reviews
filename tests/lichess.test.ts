import { afterEach, expect, it, vi } from 'vitest'
import { parseLichessUrl } from '../src/lib/game-id'
import { exportLichess } from '../src/lib/lichess'
import { parsePgn } from '../src/lib/pgn'
import { readFileSync } from 'node:fs'
afterEach(() => vi.unstubAllGlobals())
it.each(['q7ZvsdUF', 'q7ZvsdUF/black#12', 'q7ZvsdUFabcd/white', 'game/q7ZvsdUF'])(
  'keeps only the public identifier from %s',
  (path) => {
    expect(parseLichessUrl('https://lichess.org/' + path)?.gameId).toBe('li-q7ZvsdUF')
  },
)
it.each(['analysis', 'practice', 'training', 'study/abcdefgh', 'tournament/abcdefgh', ''])(
  'ignores %s',
  (path) => {
    expect(parseLichessUrl('https://lichess.org/' + path)).toBeNull()
  },
)
it.each(['created', 'started', 'aborted', 'unknownFinish', 'noStart'])(
  'does not request moves for %s',
  async (status) => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ id: 'q7ZvsdUF', status, variant: 'standard' }))
    vi.stubGlobal('fetch', fetcher)
    await expect(exportLichess('q7ZvsdUF')).rejects.toThrow('finished')
    expect(fetcher).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('moves=false'),
      expect.objectContaining({ credentials: 'omit' }),
    )
  },
)
it('checks finished status and variant before downloading a public Lichess PGN', async () => {
  const meta = JSON.parse(readFileSync('tests/fixtures/lichess-meta.json', 'utf8'))
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...meta, variant: 'antichess' }))
    .mockResolvedValueOnce(Response.json(meta))
    .mockResolvedValueOnce(new Response(readFileSync('tests/fixtures/lichess.pgn', 'utf8')))
  vi.stubGlobal('fetch', fetcher)
  await expect(exportLichess(meta.id)).rejects.toThrow('standard')
  expect(fetcher).toHaveBeenCalledTimes(1)
  const { pgn } = await exportLichess(meta.id)
  expect(parsePgn(pgn).plies).toHaveLength(125)
})
