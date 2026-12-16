import { ENGINE_THREADS, HASH_MB, SEARCH_TIMEOUT_MS, MULTIPV } from './config'

export type Search = {
  scoreType: 'cp' | 'mate'
  score: number
  depth: number
  bestMoveUci: string
  pv: string[]
  second?: { scoreType: 'cp' | 'mate'; score: number; depth: number; pv: string[] }
  /** Stopped by the time budget: `depth` is the deepest completed iteration. */
  capped?: boolean
}

/** 'lite' is the small-network build that ships. 'full' is the large-network
 * build, loaded only if its files are present in /stockfish (see V14_CONTRACTS §2). */
export type EngineFlavor = 'lite' | 'full'

export function engineUrl(flavor: EngineFlavor, threaded: boolean) {
  const base = flavor === 'full' ? 'stockfish-19' : 'stockfish-19-lite'
  return '/stockfish/' + base + (threaded ? '' : '-single') + '.js'
}

/** C2 per-search budget, in time or in nodes. A search that runs out resolves
 * with the deepest *completed* iteration and `capped: true`, never below
 * `minDepth`. It never claims a depth it didn't finish.
 * - `budgetMs`: after this time, stop as soon as an iteration of `minDepth` or
 *   more has completed. Depends on the machine and on its load.
 * - `nodes`: Stockfish's own node limit. The same position is capped the same
 *   way on any machine and under any load. If it runs out below `minDepth`, the
 *   search continues to `minDepth` without the limit, with the hash still warm. */
export type Limits = {
  budgetMs?: number
  nodes?: number
  minDepth?: number
  /** Principal variations for this search only (default: the engine's own). */
  lines?: number
}

type Job = {
  fen: string
  depth: number
  preview?: (search: Search) => void
  resolve: (search: Search) => void
  reject: (error: Error) => void
  limits?: Limits
  /** The budget ran out; stop at the next completed iteration of minDepth or more. */
  expired?: boolean
  /** `stop` was sent. Lines after it can describe an unfinished iteration. */
  halted?: boolean
  /** Abandoned by `cancel()`: it rejects with a SearchCancelled error. */
  cancelled?: boolean
  /** The node budget ran out below minDepth; this is the search to minDepth. */
  forced?: boolean
}

/** A search abandoned by `Engine.cancel()`, because its result came from elsewhere. */
export function cancelledError() {
  return Object.assign(new Error('Search cancelled.'), { name: 'SearchCancelled' })
}
export const isCancelled = (error: unknown) => (error as Error | undefined)?.name === 'SearchCancelled'

type Line = Omit<Search, 'bestMoveUci' | 'second'>

/** Raw UCI scores are always relative to the side to move. */
function parseInfo(message: string): Line | undefined {
  const depth = /\bdepth (\d+)/.exec(message)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(message)
  const pv = /\bpv (.+)$/.exec(message)
  if (!depth || !score || !pv || /\b(upperbound|lowerbound)\b/.test(message)) return
  return {
    depth: Number(depth[1]),
    scoreType: score[1] === 'mate' ? 'mate' : 'cp',
    score: Number(score[2]),
    pv: pv[1]!.split(/\s+/),
  }
}

/** One UCI session per engine, with one active search at a time. */
export class Engine {
  private readonly started = performance.now()
  private worker: Worker
  private queue: Job[] = []
  private stage: 'uci' | 'ready' | 'idle' | 'searching' | 'closed' = 'uci'
  private latest?: Line
  private runnerUp?: Line
  private timer?: ReturnType<typeof setTimeout>
  private budget?: ReturnType<typeof setTimeout>
  /** The MultiPV value Stockfish currently has. */
  private lines: number
  private onReady?: { resolve: () => void; reject: (error: Error) => void }
  /** Resolves when the worker has answered `readyok`; rejects if it closes first. */
  readonly ready = new Promise<void>((resolve, reject) => (this.onReady = { resolve, reject }))

  constructor(
    private variations = MULTIPV,
    private threaded = false,
    private hashMb = HASH_MB,
    private flavor: EngineFlavor = 'lite',
  ) {
    this.lines = variations
    // The full build is not a typed public path until M3 decides to bundle it.
    type Path = Parameters<typeof browser.runtime.getURL>[0]
    this.worker = new Worker(browser.runtime.getURL(engineUrl(flavor, threaded) as Path))
    this.worker.onerror = () => this.stop(new Error('Could not start the local Stockfish engine.'))
    this.worker.onmessage = ({ data }) => {
      for (const message of String(data).split(/\r?\n/)) this.receive(message.trim())
    }
    this.ready.catch(() => {})
    this.watch()
    this.worker.postMessage('uci')
  }

  analyze(fen: string, depth: number, preview?: Job['preview'], limits?: Limits): Promise<Search> {
    return new Promise((resolve, reject) => {
      if (this.stage === 'closed') return reject(new Error('Engine closed.'))
      this.queue.push({ fen, depth, preview, resolve, reject, limits })
      this.next()
    })
  }

  /** Abandon every search of this engine: queued ones reject at once, an active
   * one is stopped and rejects when Stockfish confirms. Each rejects with a
   * SearchCancelled error. The engine stays usable. */
  cancel() {
    if (this.stage === 'closed') return
    const active = this.stage === 'searching' ? this.queue[0] : undefined
    for (const job of this.queue.splice(active ? 1 : 0)) job.reject(cancelledError())
    if (!active || active.cancelled) return
    active.cancelled = active.halted = true
    this.worker.postMessage('stop')
  }

  /** Stop at the current completed iteration if it is deep enough, else at the
   * first one that is. Only the deepest *completed* lines are ever returned. */
  private expire(job: Job) {
    if (job !== this.queue[0] || this.stage !== 'searching') return
    job.expired = true
    this.haltIfDeepEnough(job)
  }

  private haltIfDeepEnough(job: Job) {
    if (!job.expired || job.halted || !this.latest) return
    if (this.latest.depth < (job.limits?.minDepth ?? 1)) return
    // With two lines, wait until the runner-up of the same iteration is in.
    if (this.lines > 1 && this.runnerUp?.depth !== this.latest.depth) return
    job.halted = true
    this.worker.postMessage('stop')
  }

  private watch() {
    clearTimeout(this.timer)
    this.timer = setTimeout(
      () => this.stop(new Error('Stockfish timed out. Try a lower depth.')),
      SEARCH_TIMEOUT_MS,
    )
  }

  private next() {
    const job = this.queue[0]
    if (!job || this.stage !== 'idle') return
    this.stage = 'searching'
    this.latest = this.runnerUp = undefined
    this.watch()
    clearTimeout(this.budget)
    if (job.limits?.budgetMs) this.budget = setTimeout(() => this.expire(job), job.limits.budgetMs)
    const lines = job.limits?.lines ?? this.variations
    if (lines !== this.lines) this.worker.postMessage('setoption name MultiPV value ' + (this.lines = lines))
    this.worker.postMessage('position fen ' + job.fen)
    this.worker.postMessage('go depth ' + job.depth + (job.limits?.nodes ? ' nodes ' + job.limits.nodes : ''))
  }

  private receive(message: string) {
    if (this.stage === 'uci' && message === 'uciok') {
      this.stage = 'ready'
      if (this.threaded) this.worker.postMessage('setoption name Threads value ' + ENGINE_THREADS)
      this.worker.postMessage('setoption name Hash value ' + this.hashMb)
      this.worker.postMessage('setoption name MultiPV value ' + this.variations)
      this.worker.postMessage('isready')
    } else if (this.stage === 'ready' && message === 'readyok') {
      clearTimeout(this.timer)
      performance.measure('stockfish-ready', {
        start: this.started,
        detail: {
          lines: this.variations,
          threaded: this.threaded,
          hashMb: this.hashMb,
          flavor: this.flavor,
        },
      })
      if (this.threaded) console.debug('Stockfish ready with threads', ENGINE_THREADS)
      if (this.flavor !== 'lite') console.debug('Stockfish flavor', this.flavor)
      this.worker.postMessage('ucinewgame')
      this.stage = 'idle'
      this.onReady?.resolve()
      this.next()
    } else if (this.stage === 'searching') {
      const job = this.queue[0]!
      if (message.startsWith('info ')) {
        // After `stop`, Stockfish reports the unfinished iteration as if it
        // were complete. Ignore everything from then on.
        if (job.halted) return
        // Past the node limit Stockfish stops by itself, and so does the same.
        const limit = job.limits?.nodes
        if (limit && Number(/\bnodes (\d+)/.exec(message)?.[1] ?? 0) >= limit) {
          job.halted = true
          return
        }
        const line = parseInfo(message)
        if (!line) return
        const rank = Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1)
        if (rank === 1 && (!this.latest || line.depth >= this.latest.depth)) {
          this.latest = line
          if (line.depth < job.depth && line.pv[0]) job.preview?.({ ...line, bestMoveUci: line.pv[0] })
        }
        if (rank === 2 && (!this.runnerUp || line.depth >= this.runnerUp.depth)) this.runnerUp = line
        this.haltIfDeepEnough(job)
      } else if (message.startsWith('bestmove ')) {
        clearTimeout(this.timer)
        clearTimeout(this.budget)
        const minDepth = job.limits?.minDepth ?? 1
        // Stopped by a budget: every line kept is from a completed iteration.
        const early = Boolean((job.halted || job.limits?.nodes) && (this.latest?.depth ?? 0) < job.depth)
        if (!job.cancelled && job.limits?.nodes && early && (this.latest?.depth ?? 0) < minDepth) {
          // The node budget ran out too soon. Finish minDepth, with the hash warm.
          Object.assign(job, { depth: minDepth, forced: true, halted: false })
          job.limits = { ...job.limits, nodes: undefined }
          this.stage = 'idle'
          return this.next()
        }
        this.queue.shift()
        const bestMoveUci = message.split(/\s+/)[1]!
        const capped = Boolean(job.forced || (early && this.latest))
        if (job.cancelled) job.reject(cancelledError())
        else if (
          !this.latest ||
          (capped
            ? this.latest.depth < (job.limits?.minDepth ?? 1)
            : this.latest.depth !== job.depth || this.latest.pv[0] !== bestMoveUci)
        ) {
          job.reject(new Error('Stockfish did not return a complete search at depth ' + job.depth + '.'))
        } else {
          console.debug('Stockfish reached depth', this.latest.depth)
          job.resolve({
            ...this.latest,
            // A stopped search's bestmove can come from the unfinished iteration.
            bestMoveUci: capped ? this.latest.pv[0]! : bestMoveUci,
            ...(this.runnerUp?.depth === this.latest.depth && { second: this.runnerUp }),
            ...(capped && { capped }),
          })
        }
        this.stage = 'idle'
        this.next()
      }
    }
  }

  private stop(reason: Error) {
    if (this.stage === 'closed') return
    this.stage = 'closed'
    clearTimeout(this.timer)
    clearTimeout(this.budget)
    this.onReady?.reject(reason)
    this.worker.terminate()
    for (const job of this.queue.splice(0)) job.reject(reason)
  }

  dispose() {
    this.stop(new Error('Review canceled.'))
  }
}
