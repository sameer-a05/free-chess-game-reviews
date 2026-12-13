import type { Ply, ParsedGame } from './pgn'
import { Engine, type Search } from './engine'
import { PositionQueue, workerCount } from './pool'
import { GREAT_MARGIN } from './config'
import { whitePov, winPercent, type Score } from './eval-math'

export interface Position extends Score {
  depth: number
  bestMoveUci: string
  pv: string[]
  comparisonDepth?: number
  second?: Score
  pairedBest?: Score
}
export type Progress = (position: Position, index: number) => void
export function terminalScore(move: Ply): Position {
  const terminal = { depth: 0, bestMoveUci: '', pv: [], score: 0 }
  return move.terminal === 'checkmate'
    ? { ...terminal, scoreType: 'mate', winner: move.color }
    : { ...terminal, scoreType: 'cp' }
}

export function normalize(search: Search, fen: string): Position {
  const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w'
  return {
    ...search,
    ...whitePov(search, turn),
    second: search.second ? whitePov(search.second, turn) : undefined,
  }
}

export interface AnalysisOptions {
  workers?: number
  onPosition?: Progress
  registerPriority?: (prioritize: (index: number) => void) => void
}

const PROBE_DEPTH = 14
const COMPARISON_HASH_MB = 16

async function search(
  engine: Engine,
  fen: string,
  depth: number,
  index: number,
  comparison = false,
) {
  const start = performance.now()
  const result = normalize(await engine.analyze(fen, depth), fen)
  performance.measure(comparison ? 'stockfish-comparison' : 'stockfish-primary', {
    start,
    detail: { index, depth: result.depth },
  })
  return result
}

/** Always grade from full-depth primary results. Screen out tightly grouped
 * alternatives with a cheaper two-line search. Only a full-depth comparison
 * that agrees with the primary can support a Great or Brilliant label. */
async function compare(engine: Engine, fen: string, played: Ply, pos: Position) {
  const probe = Math.min(PROBE_DEPTH, pos.depth)
  let pair = await search(engine, fen, probe, played.ply - 1, true)
  pos.comparisonDepth = pair.depth
  if (probe < pos.depth) {
    // A tactical best line can look much weaker in a shallow search. Only
    // skip verification when both estimates put the runner-up in contention.
    const best = Math.max(winPercent(pos, played.color), winPercent(pair, played.color))
    if (pair.second && best - winPercent(pair.second, played.color) < GREAT_MARGIN / 2) return
    pair = await search(engine, fen, pos.depth, played.ply - 1, true)
    pos.comparisonDepth = pair.depth
  }
  if (pair.bestMoveUci === played.uci && pair.depth === pos.depth && pair.second) {
    pos.second = pair.second
    pos.pairedBest = { scoreType: pair.scoreType, score: pair.score }
  }
}

export async function analyze(
  game: ParsedGame,
  depth: number,
  progress: Progress,
  signal?: AbortSignal,
  threaded = false,
  options: AnalysisOptions = {},
) {
  signal?.throwIfAborted()
  const count = game.plies.length + 1
  const queue = new PositionQueue(count)
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const size = threaded
    ? 1
    : workerCount(navigator.hardwareConcurrency, count, options.workers, memory)
  const positions: Position[] = new Array(count)
  const workers: Engine[] = []
  let published = 0
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    for (const worker of workers) worker.dispose()
  }

  async function run() {
    const worker = new Engine(1, threaded)
    workers.push(worker)
    // Each lane owns its comparison session. A lane still waits for its own
    // comparison, so at most one search per lane runs at a time.
    let comparison: Engine | undefined
    await queue.run(async (i) => {
      signal?.throwIfAborted()
      const last = game.plies[i - 1]
      const fen = last?.fenAfter ?? game.initialFen
      const pos = last?.terminal ? terminalScore(last) : await search(worker, fen, depth, i)
      if (stopped) return
      if (!last?.terminal && pos.depth !== depth)
        throw new Error('Stockfish stopped before the selected depth. Please retry.')
      const played = game.plies[i]
      if (played && played.legalMoveCount > 1 && played.uci === pos.bestMoveUci) {
        if (!comparison) {
          comparison = new Engine(2, threaded, COMPARISON_HASH_MB)
          workers.push(comparison)
        }
        await compare(comparison, fen, played, pos)
      }
      if (stopped) return
      positions[i] = pos
      options.onPosition?.(pos, i)
      // Prioritized positions can be inspected immediately. Only publish the
      // contiguous prefix to consumers that rely on game order for grading.
      while (!stopped && positions[published]) {
        const current = positions[published]!
        console.debug('Stockfish position', published, 'depth', current.depth)
        progress(current, published++)
      }
    })
  }

  signal?.addEventListener('abort', stop, { once: true })
  try {
    options.registerPriority?.(queue.prioritize)
    await Promise.all(Array.from({ length: size }, run))
    signal?.throwIfAborted()
    return positions
  } finally {
    signal?.removeEventListener('abort', stop)
    stop()
  }
}
