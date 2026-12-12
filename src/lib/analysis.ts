import type { Ply, ParsedGame } from './pgn'
import { Engine, type Search } from './engine'
import { whitePov, type Score } from './eval-math'

export interface Position extends Score {
  depth: number
  bestMoveUci: string
  pv: string[]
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
export async function analyze(
  game: ParsedGame,
  depth: number,
  progress: Progress,
  signal?: AbortSignal,
  threaded = false,
) {
  // Keep the single-PV transposition table independent of comparison searches.
  // Changing MultiPV in one session can reorder close moves in later positions.
  const engine = new Engine(1, threaded)
  let comparison: Engine | undefined
  const stop = () => {
    engine.dispose()
    comparison?.dispose()
  }
  signal?.addEventListener('abort', stop, { once: true })
  const positions: Position[] = []
  try {
    for (let i = 0; i <= game.plies.length; i++) {
      signal?.throwIfAborted()
      const last = game.plies[i - 1]
      const fen = last?.fenAfter ?? game.initialFen
      const pos = last?.terminal ? terminalScore(last) : normalize(await engine.analyze(fen, depth), fen)
      if (!last?.terminal && pos.depth !== depth)
        throw new Error('Stockfish stopped before the selected depth. Please retry.')
      const played = game.plies[i]
      if (played && played.legalMoveCount > 1 && played.uci === pos.bestMoveUci) {
        comparison ??= new Engine(undefined, threaded)
        const pair = normalize(await comparison.analyze(fen, depth), fen)
        if (pair.bestMoveUci === played.uci && pair.second) {
          pos.second = pair.second
          pos.pairedBest = { scoreType: pair.scoreType, score: pair.score }
        }
      }
      console.debug('Stockfish position', i, 'depth', pos.depth)
      positions.push(pos)
      progress(pos, i)
    }
    return positions
  } finally {
    signal?.removeEventListener('abort', stop)
    stop()
  }
}
