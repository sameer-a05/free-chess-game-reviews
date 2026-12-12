# Mobile recommendation

This is a proposed next release. The current download is a desktop Chrome extension.

## One tap after a game

Start with an installable web app for iPhone and Android. Save a Chess.com username once. After a game in the Chess.com app, tap **Free Chess Review** on the home screen. The app checks the public archive on launch and resume, selects the newest completed standard game, and opens its review. It needs neither the player’s password nor the PGN on the clipboard.

- Put the opponent, result and finish time above the board. A player can tell immediately if the previous game is still the newest one in the archive.
- If no new game has appeared, show **Waiting for your latest game** with the last synced time and an explicit way to reopen the previous review. Retry with backoff while visible. A slow archive should never make yesterday’s game look new.
- When several games arrive together, offer the others in a recent games list. Keep the current review in place if the player has already started exploring a variation.
- Use a full-width board, a short coaching card and thumb-sized back, retry and next controls. Start with Quick analysis to limit heat and battery use. Keep deeper checks available per position.

## When a second entry point is worth adding

For a particular game, offer **Share → Free Chess Review** on platforms that support receiving shared links. Extract the public game ID, validate the host and match that exact ID in the archive. Never substitute the latest game on a failed match. A native iOS share extension and Android share intent are options if receiving links is essential on both platforms.

Opening another app automatically after every Chess.com result would need cooperation from the game app or the operating system. Mobile background tasks can be suspended. A fully local design can promise an automatic check when the reviewer opens, with no guaranteed notification while closed.

## Before shipping

Test public archive access from the actual web origin on Safari and Chrome, including cross-origin permissions and cache behavior. Keep the chess rules, position scoring and Stockfish worker. Replace Chrome extension APIs for local storage, assets and navigation. Verify on-device memory, time to first evaluation, battery use, airplane mode for cached games, and resuming after an interrupted search. Keep tracking, live board access and a developer backend out of this design.
