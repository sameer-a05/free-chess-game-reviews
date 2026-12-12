import { AI_ORIGIN, AI_MODEL, AI_MAX_OUTPUT, REQUEST_TIMEOUT_MS } from './config'
import type { ReviewedPly } from './types'

async function key() {
  const { aiKey } = await browser.storage.local.get('aiKey')
  if (typeof aiKey !== 'string' || !aiKey.trim()) return
  if (await browser.permissions.contains({ origins: [AI_ORIGIN] })) return aiKey
}
export async function enabled() {
  return Boolean(await key())
}
export async function explanation(move: ReviewedPly, abort: AbortSignal) {
  const token = await key()
  if (!token) throw new Error('To enable explanations, save your own OpenAI key in Settings.')
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal: AbortSignal.any([abort, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      model: AI_MODEL,
      store: false,
      max_output_tokens: AI_MAX_OUTPUT,
      instructions:
        'Explain this move in a completed chess game in two short sentences. Use plain language and SAN. Describe the key threat or positional idea. Compare the played move to Stockfish’s choice using the supplied UCI line. Avoid unsupported claims.',
      input: JSON.stringify({
        fen: move.fenBefore,
        played: move.san,
        best: move.bestSan,
        pv: move.evalBefore.pv,
      }),
    }),
  })
  if (!response.ok)
    throw new Error(
      'OpenAI returned HTTP ' + response.status + '. Check your key and API balance, then retry.',
    )
  type Output = { content?: { type: string; text?: string }[] }
  const result = (await response.json()) as { output?: Output[] }
  const value = result.output
    ?.flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text)
    .join(' ')
    .trim()
  if (!value) throw new Error('OpenAI returned no explanation. Please retry.')
  return value
}
