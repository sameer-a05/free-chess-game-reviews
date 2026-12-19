import { ENGINE_THREADS, HASH_MB, SEARCH_TIMEOUT_MS, MULTIPV } from './config'

export type Search = {
  scoreType: 'cp' | 'mate'
  score: number
  depth: number
  bestMoveUci: string
  pv: string[]
  second?: { scoreType: 'cp' | 'mate'; score: number; depth: number; pv: string[] }
}

type Job = {
  fen: string
  depth: number
  preview?: (search: Search) => void
  resolve: (search: Search) => void
  reject: (error: Error) => void
}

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

/** Optional playing strength for a sparring engine. Analysis engines never set it. */
export type Strength = { skill?: number; elo?: number }

/** One UCI session per engine, with one active search at a time. */
export class Engine {
  private readonly started = performance.now()
  private worker: Worker
  private queue: Job[] = []
  private stage: 'uci' | 'ready' | 'idle' | 'searching' | 'closed' = 'uci'
  private latest?: Line
  private runnerUp?: Line
  private timer?: ReturnType<typeof setTimeout>

  constructor(
    private variations = MULTIPV,
    private threaded = false,
    private hashMb = HASH_MB,
    private strength?: Strength,
  ) {
    this.worker = new Worker(
      browser.runtime.getURL(
        threaded ? '/stockfish/stockfish-19-lite.js' : '/stockfish/stockfish-19-lite-single.js',
      ),
    )
    this.worker.onerror = () => this.stop(new Error('Could not start the local Stockfish engine.'))
    this.worker.onmessage = ({ data }) => {
      for (const message of String(data).split(/\r?\n/)) this.receive(message.trim())
    }
    this.watch()
    this.worker.postMessage('uci')
  }

  analyze(fen: string, depth: number, preview?: Job['preview']): Promise<Search> {
    return new Promise((resolve, reject) => {
      if (this.stage === 'closed') return reject(new Error('Engine closed.'))
      this.queue.push({ fen, depth, preview, resolve, reject })
      this.next()
    })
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
    this.worker.postMessage('position fen ' + job.fen)
    this.worker.postMessage('go depth ' + job.depth)
  }

  private receive(message: string) {
    if (this.stage === 'uci' && message === 'uciok') {
      this.stage = 'ready'
      if (this.threaded) this.worker.postMessage('setoption name Threads value ' + ENGINE_THREADS)
      this.worker.postMessage('setoption name Hash value ' + this.hashMb)
      this.worker.postMessage('setoption name MultiPV value ' + this.variations)
      if (this.strength?.skill !== undefined)
        this.worker.postMessage('setoption name Skill Level value ' + this.strength.skill)
      if (this.strength?.elo !== undefined) {
        this.worker.postMessage('setoption name UCI_LimitStrength value true')
        this.worker.postMessage('setoption name UCI_Elo value ' + this.strength.elo)
      }
      this.worker.postMessage('isready')
    } else if (this.stage === 'ready' && message === 'readyok') {
      clearTimeout(this.timer)
      performance.measure('stockfish-ready', {
        start: this.started,
        detail: { lines: this.variations, threaded: this.threaded, hashMb: this.hashMb },
      })
      if (this.threaded) console.debug('Stockfish ready with threads', ENGINE_THREADS)
      this.worker.postMessage('ucinewgame')
      this.stage = 'idle'
      this.next()
    } else if (this.stage === 'searching') {
      if (message.startsWith('info ')) {
        const line = parseInfo(message)
        if (!line) return
        const rank = Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1)
        if (rank === 1 && (!this.latest || line.depth >= this.latest.depth)) {
          this.latest = line
          const job = this.queue[0]!
          if (line.depth < job.depth && line.pv[0]) job.preview?.({ ...line, bestMoveUci: line.pv[0] })
        }
        if (rank === 2 && (!this.runnerUp || line.depth >= this.runnerUp.depth)) this.runnerUp = line
      } else if (message.startsWith('bestmove ')) {
        clearTimeout(this.timer)
        const job = this.queue.shift()!
        const bestMoveUci = message.split(/\s+/)[1]!
        // A limited-strength engine may deliberately play a move other than its main line.
        const limited = this.strength?.skill !== undefined || this.strength?.elo !== undefined
        if (!this.latest || this.latest.depth !== job.depth || (!limited && this.latest.pv[0] !== bestMoveUci)) {
          job.reject(new Error('Stockfish did not return a complete search at depth ' + job.depth + '.'))
        } else {
          console.debug('Stockfish reached depth', this.latest.depth)
          job.resolve({
            ...this.latest,
            ...(limited && this.latest.pv[0] !== bestMoveUci && { pv: [bestMoveUci] }),
            bestMoveUci,
            ...(this.runnerUp?.depth === job.depth && { second: this.runnerUp }),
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
    this.worker.terminate()
    for (const job of this.queue.splice(0)) job.reject(reason)
  }

  dispose() {
    this.stop(new Error('Review canceled.'))
  }
}
