import { Engine } from './engine'
import { normalize, type Position } from './analysis'
import { DEPTH_QUICK, EXPLORATION_CACHE } from './config'
import { LineSearch, type EngineFlavor, type TopLines } from './top-lines'

export type { EngineFlavor, TopLines } from './top-lines'

/** Lines in the Analysis drawer's Top choices list. */
export const TOP_CHOICES = 3

export interface ExplorerOptions {
  /** The main analysis result for a position (final or out-of-order ready), if any. */
  known?: (fen: string) => Position | undefined
  /** True while this lane is searching. review.ts maps it to `control.reserve(busy ? 1 : 0)`. */
  onBusy?: (busy: boolean) => void
  /** The same engine as the main review. */
  flavor?: EngineFlavor
}

export type Job = { fen: string; depth: number }

/** What the interactive lane is doing right now, for "Thinking… depth N". */
export interface Thinking {
  fen: string
  /** Deepest completed iteration so far (0 before the first one). */
  depth: number
  target: number
  /** True during the MultiPV Top choices search. */
  lines?: boolean
}

export interface SearchExtras {
  /** The displayed position. A new search for the same position keeps the running one. */
  fen?: string
  /** Optional MultiPV Top choices for this position, after the single-line jobs. */
  lines?: Job & { count?: number }
  /** Called on every completed depth (cheap; update a label, not the board). */
  progress?: () => void
}

type Run = { generation: number; fen?: string; jobs: Job[]; lines?: SearchExtras['lines'] }

function trim<T>(map: Map<string, T>) {
  if (map.size > EXPLORATION_CACHE) map.delete(map.keys().next().value!)
}

/**
 * The interactive lane: one single-threaded Stockfish worker for the position
 * on screen. It starts at once, never queues behind the full-game pass, cancels
 * the moment the displayed position changes, and asks `known(fen)` before
 * searching so it never repeats the main analysis.
 *
 * This private, short-lived analysis is never written to the game cache or
 * counted in the report. Stale searches never publish into the next position:
 * every callback checks the generation, and every result is keyed by FEN.
 */
export class Explorer {
  private results = new Map<string, Position>()
  private choices = new Map<string, TopLines>()
  /** Quick previews are shown on the eval bar but never graded. */
  private previews = new WeakSet<Position>()
  private worker?: Engine
  private lineSearch?: LineSearch
  private generation = 0
  private run?: Run
  private thinking?: Thinking
  private busy = false

  constructor(private readonly options: ExplorerOptions = {}) {}

  /** The deepest result for a position: main analysis (preferred on a tie) or this lane's. */
  lookup(fen: string, game = this.options.known?.(fen)) {
    const local = this.results.get(fen)
    if (game && (!game.depth || !local || game.depth >= local.depth)) return game
    return local
  }

  /** This lane's completed search for a position, never a quick preview. */
  final(fen: string) {
    const local = this.results.get(fen)
    return local && !this.previews.has(local) ? local : undefined
  }

  isPreview(pos: Position | undefined) {
    return Boolean(pos && this.previews.has(pos))
  }

  /** Top choices for exactly this position, if any have completed. */
  topLines(fen: string) {
    return this.choices.get(fen)
  }

  /** The running search, if it is for this position. */
  status(fen: string): Thinking | undefined {
    return this.thinking?.fen === fen ? { ...this.thinking } : undefined
  }

  private setBusy(busy: boolean) {
    if (busy === this.busy) return
    this.busy = busy
    this.options.onBusy?.(busy)
  }

  /** Stop the active search. An idle worker is kept, with its hash, for the next position. */
  private stop() {
    ++this.generation
    if (this.run) {
      this.worker?.dispose()
      this.worker = undefined
    }
    this.lineSearch?.dispose()
    this.lineSearch = undefined
    this.run = this.thinking = undefined
  }

  cancel() {
    this.stop()
    this.worker?.dispose()
    this.worker = undefined
    this.setBusy(false)
  }

  private save(fen: string, pos: Position, preview = false) {
    const known = this.results.get(fen)
    if (known && (known.depth > pos.depth || (preview && known.depth === pos.depth))) return
    if (preview) this.previews.add(pos)
    this.results.delete(fen)
    this.results.set(fen, pos)
    trim(this.results)
  }

  private settled(fen: string, depth: number) {
    const pos = this.lookup(fen)
    return Boolean(pos && !this.previews.has(pos) && pos.depth >= depth)
  }

  /**
   * Search `requests` in order, then optionally list the top choices. A request
   * whose result is already known at that depth (main analysis or this lane) is
   * skipped. Calling again for the same displayed position with no new work keeps
   * the running search and only updates the Top choices request.
   */
  async search(
    requests: Job[],
    refresh: () => void,
    error: (e: unknown) => void,
    extras: SearchExtras = {},
  ) {
    const active = this.run
    if (
      active &&
      extras.fen !== undefined &&
      active.fen === extras.fen &&
      requests.every((r) => active.jobs.some((j) => j.fen === r.fen && j.depth >= r.depth))
    ) {
      active.lines = extras.lines
      return
    }
    this.stop()
    const top = extras.lines
    const wantsLines = () =>
      Boolean(run.lines && (this.choices.get(run.lines.fen)?.depth ?? 0) < run.lines.depth)
    const run: Run = { generation: this.generation, fen: extras.fen, jobs: requests, lines: top }
    const pending = requests.filter(({ fen, depth }) => !this.settled(fen, depth))
    if (!pending.length && !wantsLines()) return this.setBusy(false)
    this.run = run
    this.setBusy(true)
    const generation = this.generation
    const current = () => generation === this.generation
    try {
      for (const { fen, depth } of pending) {
        // The main analysis may have reached this position in the meantime.
        if (this.settled(fen, depth)) continue
        const engine = (this.worker ??= new Engine(1))
        // TODO(lead): new Engine(1, false, HASH_MB, this.options.flavor) once engine.ts has EngineFlavor.
        this.thinking = { fen, depth: 0, target: depth }
        extras.progress?.()
        const result = await engine.analyze(fen, depth, (candidate) => {
          if (!current()) return
          this.thinking = { fen, depth: candidate.depth, target: depth }
          if (candidate.depth === DEPTH_QUICK && (this.results.get(fen)?.depth ?? 0) < DEPTH_QUICK) {
            this.save(fen, normalize(candidate, fen), true)
            refresh()
          } else extras.progress?.()
        })
        if (!current()) return
        this.thinking = undefined
        this.save(fen, normalize(result, fen))
        refresh()
      }
      if (wantsLines()) {
        const { fen, depth, count = TOP_CHOICES } = run.lines!
        // One search at a time in this lane: release the single-line session first.
        this.worker?.dispose()
        this.worker = undefined
        const search = (this.lineSearch = new LineSearch(this.options.flavor))
        this.thinking = { fen, depth: 0, target: depth, lines: true }
        extras.progress?.()
        const result = await search.run(fen, depth, count, (partial) => {
          if (!current()) return
          this.thinking = { fen, depth: partial.depth, target: depth, lines: true }
          this.choices.delete(fen)
          this.choices.set(fen, partial)
          trim(this.choices)
          extras.progress?.()
        })
        if (!current()) return
        this.lineSearch = undefined
        this.choices.delete(fen)
        this.choices.set(fen, result)
        trim(this.choices)
      }
      this.thinking = undefined
      if (top) refresh()
    } catch (e) {
      if (!current()) return
      this.worker?.dispose()
      this.worker = undefined
      error(e)
    } finally {
      if (current()) {
        this.lineSearch?.dispose()
        this.lineSearch = undefined
        this.run = this.thinking = undefined
        this.setBusy(false)
      }
    }
  }
}
