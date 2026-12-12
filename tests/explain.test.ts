import { it, expect, vi, afterEach } from 'vitest'
import { enabled, explanation } from '../src/lib/explain'
import type { ReviewedPly } from '../src/lib/types'
import { AI_ORIGIN } from '../src/lib/config'
const move = {
  fenBefore: 'start',
  san: 'e4',
  bestSan: 'd4',
  evalBefore: { pv: ['d2d4'] },
  private: 'secret game',
} as unknown as ReviewedPly
const signal = new AbortController().signal
function mock(aiKey: string, granted: boolean) {
  const contains = vi.fn(async () => granted)
  vi.stubGlobal('browser', {
    permissions: { contains },
    storage: { local: { get: async () => ({ aiKey }) } },
  })
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ output: [{ content: [{ type: 'output_text', text: 'A short explanation.' }] }] }),
  )
  vi.stubGlobal('fetch', fetcher)
  return { fetcher, contains }
}
afterEach(() => vi.unstubAllGlobals())
it.each([
  ['', true],
  ['dummy', false],
] as const)('never contacts the provider without both key and permission', async (key, granted) => {
  const { fetcher } = mock(key, granted)
  expect(await enabled()).toBe(false)
  await expect(explanation(move, signal)).rejects.toThrow()
  expect(fetcher).not.toHaveBeenCalled()
})
it('sends only position, move, best and line, with no redirects or server storage requested', async () => {
  const { fetcher, contains } = mock('dummy', true)
  expect(await explanation(move, signal)).toBe('A short explanation.')
  expect(contains).toHaveBeenCalledWith({ origins: [AI_ORIGIN] })
  const [url, init] = fetcher.mock.calls[0]!
  expect(url).toBe('https://api.openai.com/v1/responses')
  expect(init.redirect).toBe('error')
  const body = JSON.parse(String(init.body))
  expect(body.store).toBe(false)
  expect(JSON.parse(body.input)).toEqual({ fen: 'start', played: 'e4', best: 'd4', pv: ['d2d4'] })
})
