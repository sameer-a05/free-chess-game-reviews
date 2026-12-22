// Review page link to the Opening Trainer (plan 6.2, lead-owned). The review page loads this
// module lazily after a game is shown. When the reviewed game used one of the owner's
// repertoires, one line goes into the summary footer, for example
//   "Vienna Game. You left your repertoire on move 4 (played 4.Bc4, your line is 4.fxe5)."
// with a "Practice this line" link that opens the trainer's drill at that position.
// It only reads the finished game already on the page and local storage; no network. The packs
// are large, so they load only once the game is known to be a standard game of the owner.
import type { ParsedGame } from '../lib/pgn'
import { getUsername } from '../lib/storage'
import { gameFor, matchGame } from './games/report'
import type { Pack } from './types'

/** The trainer deep link for a match: drill mode, every segment a validated pack edge. */
export function practiceUrl(pack: Pack, path: string[]): string {
  const query = new URLSearchParams({ pack: pack.id, path: path.join('.'), mode: 'drill' })
  return browser.runtime.getURL('/trainer.html') + '?' + query.toString()
}

/** The reviewed player, the saved Chess.com name and the Lichess name added in the report. */
async function owners(username: string): Promise<string[]> {
  // The report's snapshot (STORAGE in games/store.ts, whose module would load the packs too).
  const stored = (await browser.storage.local.get('trainer.games.v1'))['trainer.games.v1'] as { lichess?: string } | undefined
  return [...new Set([username, await getUsername(), stored?.lichess ?? ''].map((n) => n.trim()).filter(Boolean))]
}

/** Adds the repertoire line to `host` (the summary footer) when the game matches a pack. */
export async function mountPracticeLink(host: HTMLElement, game: ParsedGame, username: string): Promise<void> {
  const names = (await owners(username)).filter((name) => gameFor(game, name, ''))
  if (!names.length) return
  const [{ packs }, { loadPacks }] = await Promise.all([import('./packs'), import('./lib')])
  const effective = await loadPacks(packs)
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
