// Review page link to the Opening Trainer (plan 6.2, lead-owned). The review page loads this
// module lazily after a game is shown. When the reviewed game used one of the owner's
// repertoires, one line goes into the summary footer, for example
//   "Vienna Game. You left your repertoire on move 4 (played 4.Bc4, your line is 4.fxe5)."
// with a "Practice this line" link that opens the trainer's drill at that position.
// It only reads the finished game already on the page and local storage; no network.
import type { ParsedGame } from '../lib/pgn'
import { matchGame } from './games/report'
import { accounts } from './games/store'
import { loadPacks } from './lib'
import { packs } from './packs'
import type { Pack } from './types'

/** The trainer deep link for a match: drill mode, every segment a validated pack edge. */
export function practiceUrl(pack: Pack, path: string[]): string {
  const query = new URLSearchParams({ pack: pack.id, path: path.join('.'), mode: 'drill' })
  return browser.runtime.getURL('/trainer.html') + '?' + query.toString()
}

/** Adds the repertoire line to `host` (the summary footer) when the game matches a pack. */
export async function mountPracticeLink(host: HTMLElement, game: ParsedGame, username: string): Promise<void> {
  if (!packs.length || !game.plies.length) return
  const effective = await loadPacks(packs)
  const { chesscom, lichess } = await accounts()
  const names = [...new Set([username, chesscom, lichess].map((n) => n.trim()).filter(Boolean))]
  let match
  for (const name of names) if ((match = matchGame(game, name, effective))) break
  if (!match || !host.isConnected) return
  host.querySelector('.trainer-link')?.remove()
  const line = document.createElement('p')
  line.className = 'trainer-link'
  const text = document.createElement('span')
  text.textContent = `${match.title}. ${match.message}`
  const link = document.createElement('a')
  link.href = practiceUrl(match.pack, match.path)
  link.target = '_blank'
  link.rel = 'noopener'
  link.textContent = 'Practice this line'
  line.append(text, ' ', link)
  host.prepend(line)
}
