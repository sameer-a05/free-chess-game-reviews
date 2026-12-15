import { Chess, type Square } from 'chess.js'
import type { Position } from './analysis'
import { CLOUD_EVAL_URL, CLOUD_TIMEOUT_MS } from './config'

// C1: Lichess cloud evaluations for well-known positions. Only the position FEN
// is sent, to lichess.org's public, read-only API. Requests are strictly
// sequential, front to back. The walker stops for the rest of the review at the
// first position the cloud doesn't know, on HTTP 429 or on any error, so an
// offline or blocked network simply leaves everything to the local engine.

type CloudLine = { moves: string; cp?: number; mate?: number }
export type CloudEval = { fen: string; depth: number; knodes?: number; pvs: CloudLine[] }

/** Lichess writes castling as king-takes-rook (e1h1). Convert a line to the
 * standard UCI the rest of the extension uses (e1g1), dropping anything illegal. */
export function standardLine(fen: string, moves: string): string[] {
  const chess = new Chess(fen)
  const line: string[] = []
  for (const uci of moves.trim().split(/\s+/)) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) break
    const from = uci.slice(0, 2) as Square
    let to = uci.slice(2, 4) as Square
    const piece = chess.get(from)
    const target = chess.get(to)
    if (piece?.type === 'k' && target?.type === 'r' && target.color === piece.color)
      to = ((to[0]! > from[0]! ? 'g' : 'c') + to[1]) as Square
    try {
      const move = chess.move({ from, to, promotion: uci[4] })
      line.push(move.from + move.to + (move.promotion ?? ''))
    } catch {
      break
    }
  }
  return line
}

/** Cloud scores are from White's point of view, which is what Position uses. */
function score(line: CloudLine): Pick<Position, 'scoreType' | 'score'> | undefined {
  if (typeof line.mate === 'number' && line.mate !== 0) return { scoreType: 'mate', score: line.mate }
  if (typeof line.cp === 'number') return { scoreType: 'cp', score: line.cp }
}

/** Map a cloud answer onto a Position. Returns undefined when it can't be used:
 * too shallow, malformed, or a Great/Brilliant check needs a runner-up it lacks. */
export function cloudPosition(
  fen: string,
  data: CloudEval,
  depth: number,
  played?: { uci: string; legalMoveCount: number },
): Position | undefined {
  if (!Number.isInteger(data?.depth) || data.depth < depth || !Array.isArray(data.pvs)) return
  const [first, second] = data.pvs
  const main = first && score(first)
  const pv = first ? standardLine(fen, first.moves) : []
  if (!main || !pv[0]) return
  const pos: Position = { ...main, depth: data.depth, bestMoveUci: pv[0], pv, source: 'cloud' }
  if (played && played.legalMoveCount > 1 && played.uci === pos.bestMoveUci) {
    // The local engine confirms Great/Brilliant with a second line at the same
    // depth. A cloud answer must carry one too, or the position stays local.
    const runnerUp = second && score(second)
    const line = second ? standardLine(fen, second.moves) : []
    if (!runnerUp || !line[0] || line[0] === pos.bestMoveUci) return
    pos.comparisonDepth = data.depth
    pos.second = { ...runnerUp, depth: data.depth, pv: line } as Position['second']
    pos.pairedBest = { ...main }
  }
  return pos
}

export type CloudStop = 'miss' | 'shallow' | 'rate-limit' | 'error' | 'end' | 'abort'

/** One request. null = the cloud doesn't know this position (404). Throws on
 * 429 (with `rateLimited`), other HTTP errors, timeouts and network failures. */
export async function requestCloud(
  fen: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<CloudEval | null> {
  const url = CLOUD_EVAL_URL + '?' + new URLSearchParams({ fen, multiPv: '2' })
  const timeout = AbortSignal.timeout(CLOUD_TIMEOUT_MS)
  const response = await fetcher(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (response.status === 404) return null
  if (response.status === 429) throw Object.assign(new Error('Lichess rate limit'), { rateLimited: true })
  if (!response.ok) throw new Error('Lichess cloud returned HTTP ' + response.status)
  return (await response.json()) as CloudEval
}

export interface Walk {
  count: number
  depth: number
  /** FEN of position i, or undefined once the game has ended. */
  fenAt: (i: number) => string | undefined
  /** The move played from position i, if any. */
  played: (i: number) => { uci: string; legalMoveCount: number } | undefined
  /** Already final (local result). No request is made for it. */
  done: (i: number) => boolean
  accept: (i: number, pos: Position) => void
  signal?: AbortSignal
  fetch?: typeof fetch
}

/** Walk positions front to back, one request at a time, and stop at the first
 * miss, a too-shallow answer, a 429 or any error. */
export async function walkCloud(walk: Walk) {
  const stats = { requests: 0, hits: 0, stop: 'end' as CloudStop }
  for (let i = 0; i < walk.count; i++) {
    if (walk.signal?.aborted) {
      stats.stop = 'abort'
      break
    }
    const fen = walk.fenAt(i)
    if (fen === undefined) break
    if (walk.done(i)) continue
    const start = performance.now()
    let data: CloudEval | null
    stats.requests++
    try {
      data = await requestCloud(fen, walk.signal, walk.fetch)
    } catch (error) {
      stats.stop = walk.signal?.aborted
        ? 'abort'
        : (error as { rateLimited?: boolean }).rateLimited
          ? 'rate-limit'
          : 'error'
      performance.measure('cloud-eval', { start, detail: { index: i, result: stats.stop } })
      break
    }
    if (walk.signal?.aborted) {
      stats.stop = 'abort'
      break
    }
    if (!data) {
      stats.stop = 'miss'
      performance.measure('cloud-eval', { start, detail: { index: i, result: 'miss' } })
      break
    }
    if (!(data.depth >= walk.depth)) {
      stats.stop = 'shallow'
      performance.measure('cloud-eval', { start, detail: { index: i, result: 'shallow' } })
      break
    }
    const pos = cloudPosition(fen, data, walk.depth, walk.played(i))
    performance.measure('cloud-eval', {
      start,
      detail: { index: i, result: pos ? 'hit' : 'unusable', depth: data.depth },
    })
    if (pos) {
      stats.hits++
      walk.accept(i, pos)
    }
  }
  console.debug('Cloud evaluations', stats.hits, 'of', stats.requests, 'stopped', stats.stop)
  return stats
}
