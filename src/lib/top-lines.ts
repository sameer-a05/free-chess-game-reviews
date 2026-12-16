import { Chess } from 'chess.js'
import { SEARCH_TIMEOUT_MS } from './config'
import { whitePov, type Score } from './eval-math'

/** Stockfish prints only as many lines as there are legal moves. */
function legalCount(fen: string) {
  try {
    return new Chess(fen).moves().length
  } catch {
    return 0
  }
}

// TODO(lead): import EngineFlavor from './engine' once the Performance branch adds it.
export type EngineFlavor = 'lite' | 'full'

/** One candidate move, scored from White's perspective. */
export interface Choice extends Score {
  uci: string
  pv: string[]
}
/** The deepest iteration in which every requested line completed. */
export interface TopLines {
  depth: number
  lines: Choice[]
}

const LINES_HASH_MB = 16

type Info = { depth: number; rank: number; scoreType: 'cp' | 'mate'; score: number; pv: string[] }

function parse(message: string): Info | undefined {
  if (!message.startsWith('info ') || /\b(upperbound|lowerbound)\b/.test(message)) return
  const depth = /\bdepth (\d+)/.exec(message)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(message)
  const pv = /\bpv (.+)$/.exec(message)
  if (!depth || !score || !pv) return
  return {
    depth: Number(depth[1]),
    rank: Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1),
    scoreType: score[1] === 'mate' ? 'mate' : 'cp',
    score: Number(score[2]),
    pv: pv[1]!.split(/\s+/),
  }
}

export function script(flavor: EngineFlavor) {
  // TODO(lead): return '/stockfish/stockfish-19-single.js' for 'full' once it is bundled (C6).
  void flavor
  return '/stockfish/stockfish-19-lite-single.js' as const
}

/**
 * A short-lived MultiPV session for the Top choices list only. The primary
 * evaluation (best move, grades) always comes from a single-line search, because
 * MultiPV can change the best move (see DECISIONS.md). `Engine` keeps only the
 * first two lines, so this session reads every requested line itself.
 */
export class LineSearch {
  private worker?: Worker
  private timer?: ReturnType<typeof setTimeout>
  private reject?: (error: Error) => void

  constructor(private readonly flavor: EngineFlavor = 'lite') {}

  /** Search up to `count` lines and report each fully completed depth. Single use. */
  run(
    fen: string,
    depth: number,
    requested: number,
    progress?: (top: TopLines) => void,
  ): Promise<TopLines> {
    return new Promise((resolve, reject) => {
      if (this.worker) return reject(new Error('Line search already used.'))
      // With fewer legal moves than lines, a depth would otherwise never complete.
      const count = Math.min(requested, legalCount(fen))
      if (count < 1) return reject(new Error('No legal moves to list.'))
      this.reject = reject
      const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w'
      const rows = new Map<number, Info[]>()
      let best: TopLines | undefined
      const worker = (this.worker = new Worker(browser.runtime.getURL(script(this.flavor))))
      const watch = () => {
        clearTimeout(this.timer)
        this.timer = setTimeout(
          () => this.stop(new Error('Stockfish timed out while listing top choices.')),
          SEARCH_TIMEOUT_MS,
        )
      }
      worker.onerror = () => this.stop(new Error('Could not start the local Stockfish engine.'))
      worker.onmessage = ({ data }) => {
        for (const raw of String(data).split(/\r?\n/)) {
          const message = raw.trim()
          if (message === 'uciok') {
            worker.postMessage('setoption name Hash value ' + LINES_HASH_MB)
            worker.postMessage('setoption name MultiPV value ' + count)
            worker.postMessage('isready')
          } else if (message === 'readyok') {
            worker.postMessage('ucinewgame')
            worker.postMessage('position fen ' + fen)
            worker.postMessage('go depth ' + depth)
            watch()
          } else if (message.startsWith('bestmove ')) {
            clearTimeout(this.timer)
            this.close()
            if (best) resolve(best)
            else reject(new Error('Stockfish returned no complete top choices.'))
          } else {
            const info = parse(message)
            if (!info || info.rank < 1 || info.rank > count || !info.pv[0]) continue
            const row = rows.get(info.depth) ?? []
            row[info.rank - 1] = info
            rows.set(info.depth, row)
            // Publish a depth only once all of its lines have arrived.
            if (row.filter(Boolean).length === count && (!best || info.depth > best.depth)) {
              best = {
                depth: info.depth,
                lines: row.map((line) => ({
                  ...whitePov({ scoreType: line.scoreType, score: line.score }, turn),
                  uci: line.pv[0]!,
                  pv: line.pv,
                })),
              }
              rows.delete(info.depth)
              progress?.(best)
            }
          }
        }
      }
      watch()
      worker.postMessage('uci')
    })
  }

  private close() {
    clearTimeout(this.timer)
    this.worker?.terminate()
    this.reject = undefined
  }

  private stop(reason: Error) {
    const reject = this.reject
    this.close()
    reject?.(reason)
  }

  dispose() {
    this.stop(new Error('Search canceled.'))
  }
}
