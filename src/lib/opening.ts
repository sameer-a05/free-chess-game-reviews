import openings from './openings.json'
import { BOOK_PLIES } from './config'
import type { Ply } from './pgn'
const index: Record<string, string> = openings
export function opening(move: Ply): string | undefined {
  if (move.ply > BOOK_PLIES) return
  return index[move.fenAfter.split(' ').slice(0, 4).join(' ')]
}
