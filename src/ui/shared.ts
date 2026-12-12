import { NAME } from '../lib/config'
export const brand = `<div class="brand"><svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><rect width="32" height="32" fill="#62d6b3" rx="9"/><path fill="#102a25" d="M7 23h18v3H7zM9 21c0-4 7-5 7-9l-6 4-3-3 6-6V4l4 2c7 1 7 10 7 15h-5c1-3 1-5-1-7 0 4-5 5-5 7z"/><circle cx="13.5" cy="10" r="1" fill="#62d6b3"/></svg>${NAME}</div>`
export const element = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong. Please retry.'
}
export const pasteForm = `<form id="paste"><label for="pgn">Paste PGN</label><textarea id="pgn" rows="5" placeholder="Paste a finished game, including its result…" required></textarea><button class="primary">Review PGN</button></form>`
