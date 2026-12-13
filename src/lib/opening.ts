import openings from './openings.json'
import type { Ply } from './pgn'

const index: Record<string, string> = openings

/** The position lookup is independent of the game's previous display grades.
 *  An unnamed prefix inherits the last known opening, never a future variation. */
export function opening(move: Ply, lastName?: string): string | undefined {
  const name = index[move.fenAfter.split(' ').slice(0, 4).join(' ')]
  return name === '' ? lastName ?? 'Opening theory' : name
}
