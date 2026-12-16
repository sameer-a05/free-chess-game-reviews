import type { Ply, ParsedGame } from './pgn'
import { Engine, isCancelled, type EngineFlavor, type Limits, type Search } from './engine'
import { PositionQueue, workerCount } from './pool'
import {
  CAP_MIN_DEPTH,
  DEPTH_QUICK,
  DEPTH_STANDARD,
  GREAT_MARGIN,
  HASH_MB,
  NODE_GROWTH,
  PAIR_ON_LANE,
  POSITION_BUDGET_MS,
  POSITION_NODES,
  RECHECK_BUDGET_MS,
} from './config'
import { whitePov, winPercent, type Score } from './eval-math'
import { walkCloud } from './cloud-eval'

export interface Position extends Score {
  depth: number
  bestMoveUci: string
  pv: string[]
  comparisonDepth?: number
  second?: Score
  pairedBest?: Score
  /** C1: where the result came from. Absent in 1.3 caches (local). */
  source?: 'local' | 'cloud'
  /** C2: stopped by the per-position budget; `depth` is the deepest completed. */
  capped?: boolean
  /** C5 (M3): searched on to DEPTH_DEEP before being marked final. */
  rechecked?: boolean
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

/** Shared search service controls (V14_CONTRACTS §1). */
export interface AnalysisControl {
  /** Move the main-game move `index` (positions index-1 and index) to the front. */
  prioritize(index: number): void
  /** Hold back up to `lanes` lanes from *starting* new jobs (running searches finish).
   *  At least one lane always keeps working. reserve(0) releases. */
  reserve(lanes: number): void
}

export interface AnalysisOptions {
  /** Explicit lane count (the 4-core profile uses 3). */
  workers?: number
  onPosition?: Progress
  /** Kept for compatibility; registerControl supersedes it. */
  registerPriority?: (prioritize: (index: number) => void) => void
  registerControl?: (control: AnalysisControl) => void
  /** C1: use Lichess cloud evaluations for known positions (`cloudEval` setting). */
  cloud?: boolean
  /** 'lite' (default) or 'full'. */
  flavor?: EngineFlavor
  /** Benchmark overrides. Defaults come from config.ts. 0 disables the budget. */
  budgetMs?: number
  nodes?: number
  recheckBudgetMs?: number
  hashMb?: number
  /** Idle lanes take unstarted positions from other lanes' chunks (default true). */
  steal?: boolean
  /** Run the Great/Brilliant comparison on the lane's own engine, right after the
   * primary search while its hash is warm, instead of a second worker per lane. */
  pairOnLane?: boolean
  /** Called when a capped position is published at less than the preset depth. */
  onCapped?: (index: number, position: Position) => void
  /** Test seam for the cloud walker. */
  fetch?: typeof fetch
}

const PROBE_DEPTH = 14
const COMPARISON_HASH_MB = 16

async function search(
  engine: Engine,
  fen: string,
  depth: number,
  index: number,
  comparison = false,
  limits?: Limits,
) {
  const start = performance.now()
  const result = normalize(await engine.analyze(fen, depth, undefined, limits), fen)
  performance.measure(comparison ? 'stockfish-comparison' : 'stockfish-primary', {
    start,
    detail: { index, depth: result.depth, capped: Boolean(result.capped) },
  })
  return result
}

/** Always grade from full-depth primary results. Screen out tightly grouped
 * alternatives with a cheaper two-line search. Only a full-depth comparison
 * that agrees with the primary can support a Great or Brilliant label. */
async function compare(
  engine: Engine,
  fen: string,
  played: Ply,
  pos: Position,
  limits?: Limits,
) {
  // Two lines, also when the lane's own one-line engine runs the comparison.
  // A two-line search needs about twice the nodes to reach the same depth.
  const two = { ...limits, lines: 2, ...(limits?.nodes && { nodes: limits.nodes * 2 }) }
  const probe = Math.min(PROBE_DEPTH, pos.depth)
  let pair = await search(engine, fen, probe, played.ply - 1, true, { lines: 2 })
  pos.comparisonDepth = pair.depth
  if (probe < pos.depth) {
    // A tactical best line can look much weaker in a shallow search. Only
    // skip verification when both estimates put the runner-up in contention.
    const best = Math.max(winPercent(pos, played.color), winPercent(pair, played.color))
    if (pair.second && best - winPercent(pair.second, played.color) < GREAT_MARGIN / 2) return
    // A budget-capped comparison is shallower than the primary and is not used:
    // no Great or Brilliant without agreement at the primary's depth.
    pair = await search(engine, fen, pos.depth, played.ply - 1, true, two)
    pos.comparisonDepth = pair.depth
  }
  if (pair.bestMoveUci === played.uci && pair.depth === pos.depth && pair.second) {
    pos.second = pair.second
    pos.pairedBest = { scoreType: pair.scoreType, score: pair.score }
  }
}

/** Needs a Great/Brilliant comparison: the played move is the engine's choice
 * and there was a choice to make. */
export function needsComparison(played: Ply | undefined, bestMoveUci: string) {
  return Boolean(played && played.legalMoveCount > 1 && played.uci === bestMoveUci)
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
  const queue = new PositionQueue(count, options.steal ?? true)
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
  const size = threaded
    ? 1
    : workerCount(navigator.hardwareConcurrency, count, options.workers, memory)
  const flavor = options.flavor ?? 'lite'
  const pairOnLane = options.pairOnLane ?? PAIR_ON_LANE
  const hashMb = options.hashMb ?? HASH_MB
  // C2: the Quick preset is cheap and is never capped. A capped result never
  // goes below CAP_MIN_DEPTH, so a depth-12 preview can never become a grade.
  const minDepth = Math.min(depth, Math.max(CAP_MIN_DEPTH, DEPTH_QUICK + 1))
  const budgetMs = depth > DEPTH_QUICK ? (options.budgetMs ?? POSITION_BUDGET_MS) : 0
  // The node budget is set for Standard. Each extra ply costs about NODE_GROWTH
  // times more, so Deep gets a proportionally larger budget.
  const nodeBase = options.nodes ?? POSITION_NODES
  const nodes =
    depth > DEPTH_QUICK && nodeBase > 0
      ? Math.round(nodeBase * NODE_GROWTH ** (depth - DEPTH_STANDARD))
      : 0
  const recheckMs = options.recheckBudgetMs ?? RECHECK_BUDGET_MS
  const limits = (recheck: boolean): Limits | undefined => {
    if (recheck) return recheckMs > 0 ? { budgetMs: recheckMs, minDepth } : undefined
    if (!(budgetMs > 0 || nodes > 0)) return
    return { ...(budgetMs > 0 && { budgetMs }), ...(nodes > 0 && { nodes }), minDepth }
  }
  const positions: Position[] = new Array(count)
  /** First-pass results stopped by the budget, held until their recheck. */
  const held = new Map<number, Position>()
  const workers: Engine[] = []
  const cloud = new AbortController()
  let published = 0
  let stopped = false
  function stop() {
    if (stopped) return
    stopped = true
    queue.close()
    cloud.abort()
    for (const worker of workers.splice(0)) worker.dispose()
  }
  const fenAt = (i: number) => game.plies[i - 1]?.fenAfter ?? game.initialFen

  /** The single way a result becomes final: from a lane, a recheck or the cloud. */
  function finish(i: number, pos: Position) {
    if (stopped || positions[i]) return false
    positions[i] = pos
    held.delete(i)
    queue.finish(i)
    if (pos.capped) options.onCapped?.(i, pos)
    options.onPosition?.(pos, i)
    // Prioritized positions can be inspected immediately. Only publish the
    // contiguous prefix to consumers that rely on game order for grading.
    while (!stopped && positions[published]) {
      const current = positions[published]!
      console.debug('Stockfish position', published, 'depth', current.depth)
      progress(current, published++)
    }
    return true
  }

  /** Engines searching each position right now, so the cloud can free them. */
  const searching = new Map<number, Engine[]>()

  async function run() {
    const worker = new Engine(1, threaded, hashMb, flavor)
    workers.push(worker)
    // Each lane owns its comparison session. A lane still waits for its own
    // comparison, so at most one search per lane runs at a time.
    let comparison: Engine | undefined
    try {
      // Choose work only once it can start: until then the cloud may fill the
      // opening and the player may select a move.
      await worker.ready
      await queue.run(async ({ index: i, recheck }) => {
        signal?.throwIfAborted()
        if (positions[i]) return
        const last = game.plies[i - 1]
        if (last?.terminal) return void finish(i, terminalScore(last))
        const fen = fenAt(i)
        const engines = [worker]
        searching.set(i, engines)
        try {
          let pos: Position = {
            ...(await search(worker, fen, depth, i, false, limits(recheck))),
            source: 'local',
          }
          if (stopped || positions[i]) return
          if (pos.depth !== depth && !(pos.capped && pos.depth >= minDepth))
            throw new Error('Stockfish stopped before the selected depth. Please retry.')
          if (pos.capped && !recheck && recheckMs > 0) {
            // Grades never change on screen, so a capped first pass is not shown.
            // It is searched again, with more time, once the main pass is done.
            held.set(i, pos)
            queue.defer(i)
            return
          }
          const first = held.get(i)
          if (first && first.depth > pos.depth) pos = first
          const played = game.plies[i]
          if (needsComparison(played, pos.bestMoveUci)) {
            if (!comparison && !pairOnLane) {
              comparison = new Engine(2, threaded, COMPARISON_HASH_MB, flavor)
              workers.push(comparison)
            }
            const pair = pairOnLane ? worker : comparison!
            if (pair !== worker) engines.push(pair)
            await compare(pair, fen, played!, pos, limits(recheck))
          }
          // M3 (C5) hook: a critical-move recheck goes here, before finish(),
          // so a position is only ever published once and final.
          finish(i, pos)
        } catch (error) {
          // The cloud filled this position while the lane was searching it.
          if (isCancelled(error) && positions[i]) return
          throw error
        } finally {
          searching.delete(i)
        }
      })
    } finally {
      // A lane with nothing left frees its ~145 MB per worker at once.
      for (const engine of [worker, comparison]) {
        if (!engine || !workers.includes(engine)) continue
        workers.splice(workers.indexOf(engine), 1)
        engine.dispose()
      }
    }
  }

  /** A cloud answer is final at once. A lane still searching it moves on. */
  function acceptCloud(i: number, pos: Position) {
    if (finish(i, pos)) for (const engine of searching.get(i) ?? []) engine.cancel()
  }

  signal?.addEventListener('abort', stop, { once: true })
  try {
    const control: AnalysisControl = { prioritize: queue.prioritize, reserve: queue.reserve }
    options.registerPriority?.(queue.prioritize)
    options.registerControl?.(control)
    if (options.cloud)
      // Runs ahead of the lanes, strictly one request at a time. Lanes start
      // when their engine is ready and skip whatever the cloud has filled.
      void walkCloud({
        count,
        depth,
        fenAt: (i) => (game.plies[i - 1]?.terminal ? undefined : fenAt(i)),
        played: (i) => game.plies[i],
        done: (i) => Boolean(positions[i]),
        accept: acceptCloud,
        signal: cloud.signal,
        fetch: options.fetch,
      }).catch(() => {})
    await Promise.all(Array.from({ length: size }, run))
    signal?.throwIfAborted()
    return positions
  } finally {
    signal?.removeEventListener('abort', stop)
    stop()
  }
}
