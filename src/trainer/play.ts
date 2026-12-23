// Local Stockfish helpers for the Opening Trainer (lead-owned, see TRAINER_CONTRACTS.md).
// Everything runs in the bundled engine worker. Nothing here reads a live game.
import { Chess } from 'chess.js'
import { analyze, normalize } from '../lib/analysis'
import { Engine } from '../lib/engine'
import { cpForMath } from '../lib/eval-math'
import type { ParsedGame, Ply } from '../lib/pgn'
import { annotate, type ReviewedPly } from '../lib/types'
import type { Color } from './types'

/** Sparring levels for Play it out. Stockfish's UCI_Elo starts at 1320. */
export const LEVELS = [
  { label: 'Club (about 1350)', elo: 1350, depth: 10 },
  { label: 'Strong club (about 1650)', elo: 1650, depth: 12 },
  { label: 'Expert (about 2000)', elo: 2000, depth: 14 },
] as const
export const GRADE_DEPTH = 14
export const CHECK_DEPTH = 16

/** Runs `run` with a fresh engine that is disposed on abort and when done. Always returns a
 *  promise (never throws synchronously), creates no engine if `signal` is already aborted,
 *  and rejects with `signal.reason` after an abort. */
async function guard<T>(signal: AbortSignal, make: () => Engine, run: (engine: Engine) => Promise<T>): Promise<T> {
  signal.throwIfAborted()
  const engine = make()
  const stop = () => engine.dispose()
  signal.addEventListener('abort', stop, { once: true })
  try {
    return await run(engine)
  } catch (err) {
    signal.throwIfAborted()
    throw err
  } finally {
    signal.removeEventListener('abort', stop)
    engine.dispose()
  }
}

/** The engine's reply at a limited strength (levels 0, 1, 2), as UCI. */
export function playReply(fen: string, level: number, signal: AbortSignal): Promise<string> {
  const index = Number.isFinite(level) ? Math.max(0, Math.min(LEVELS.length - 1, Math.round(level))) : 0
  const setting = LEVELS[index]!
  return guard(signal, () => new Engine(1, false, 16, { elo: setting.elo }), async (engine) => {
    const result = await engine.analyze(fen, setting.depth)
    signal.throwIfAborted()
    return result.bestMoveUci
  })
}

/** Keep centipawn precision until after the half-pawn decision. */
export function lossInPawns(mover: Color, before: number, after: number) {
  return Math.max(0, mover === 'w' ? before - after : after - before) / 100
}

/** How much worse a move is than the engine's best, in pawns for the mover, and the best move in SAN. */
export function checkMove(fen: string, uci: string, signal: AbortSignal): Promise<{ loss: number; best: string }> {
  return guard(signal, () => new Engine(1), async (engine) => {
    const board = new Chess(fen)
    const top = await engine.analyze(fen, CHECK_DEPTH)
    signal.throwIfAborted()
    const best = board.move(top.bestMoveUci).san
    board.undo()
    if (top.bestMoveUci === uci) return { loss: 0, best }
    board.move(uci)
    if (board.isCheckmate()) return { loss: 0, best }
    const mover = fen.split(' ')[1] === 'b' ? 'b' : 'w'
    const before = cpForMath(normalize(top, fen))
    let after: number
    if (board.isDraw()) after = 0
    else {
      const next = board.fen()
      after = cpForMath(normalize(await engine.analyze(next, CHECK_DEPTH - 1), next))
    }
    signal.throwIfAborted()
    return { loss: lossInPawns(mover, before, after), best }
  })
}

function plies(path: string[], moves: string[]): { initialFen: string; plies: Ply[] } {
  const board = new Chess()
  for (const uci of path) board.move(uci)
  const initialFen = board.fen()
  const out: Ply[] = []
  for (const uci of moves) {
    const fenBefore = board.fen()
    const legalMoveCount = board.moves().length
    const color = board.turn()
    const mv = board.move(uci)
    const terminal = board.isCheckmate() ? 'checkmate' : board.isStalemate() ? 'stalemate' : board.isDraw() ? 'draw' : undefined
    out.push({ ply: path.length + out.length + 1, fenBefore, fenAfter: board.fen(), san: mv.san, uci: mv.lan, color, legalMoveCount, terminal })
  }
  return { initialFen, plies: out }
}

/** Grades the owner's moves after a trainer line with the review page's grading. */
export async function gradePlay(
  path: string[],
  moves: string[],
  color: Color,
  signal: AbortSignal,
): Promise<{ san: string; grade: string; best: string }[]> {
  if (!moves.length) return []
  const { initialFen, plies: list } = plies(path, moves)
  const game: ParsedGame = { initialFen, headers: {}, plies: list }
  const positions = await analyze(game, GRADE_DEPTH, () => {}, signal, false, { workers: 2 })
  const graded: ReviewedPly[] = []
  let previous: ReviewedPly | undefined
  for (let i = 0; i < list.length; i++) {
    const reviewed = annotate(list[i]!, positions[i]!, positions[i + 1]!, previous)
    graded.push(reviewed)
    previous = reviewed
  }
  return graded
    .filter((m) => m.color === color)
    .map((m) => ({ san: m.san, grade: m.displayGrade ?? m.label, best: m.bestSan }))
}
