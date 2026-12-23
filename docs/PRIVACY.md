# Free Chess Review privacy statement

Free Chess Review runs in your browser. The developer operates no server, user accounts, analytics, advertising or telemetry and does not receive, sell or share your game data. Online game lookups go directly to Chess.com or Lichess. Optional AI explanations go directly to OpenAI.

## Data on your device

Chrome’s local extension storage keeps the following data in your browser profile. The extension does not use Chrome’s extension sync storage.

- **Settings.** Your saved Chess.com username, automatic review preference, coach selection, sound settings, engine thread preference, trainer options and any optional OpenAI API key.
- **Game reviews.** Up to 200 completed reviews, including game IDs or links, names, ratings, headers, moves, positions, clocks, evaluations, recommendations, accuracy, trend summaries and search depth. For pasted games the cache can include the complete PGN text, including any comments. Older entries may expire sooner to stay within the storage limit. Trial moves and temporary deeper evaluations disappear when you reload the tab.
- **Opening Trainer.** Repertoire edits, including added or disabled moves, imported lines and comments. The trainer stores schedules for up to 5,000 positions, with the expected move, streak, lapses, interval and due date. It keeps the last 500 recorded answers, including position, expected move, result and time. Using a hint counts as a miss. The trainer can also store up to 2,000 game IDs to avoid scheduling repeat practice from the same games.
- **Repertoire report.** After you select **Check recent games**, the report saves the account names checked, the time of the check and up to 200 finished games across both sites. Each game record contains an ID, your color, the date when known and up to the first 40 individual turns (20 full moves). The report omits opponents’ names. Your optional Lichess username is saved when you choose **Save** in the report.

The popup and background worker use temporary Chrome session storage to pass games into the review tab. The tab removes the transfer when it reads it. Automatic review also uses session storage for the player, watched game IDs or a Play Online indicator, timing information and IDs already handled. Chrome clears remaining session entries when the browser session ends.

Review tab addresses can contain a game ID or a fingerprint of a pasted PGN. The full pasted text stays out of the address. Opening Trainer links can contain the repertoire ID, study mode and opening moves. If you share one of those links, the recipient can see those details.

## Network activity

The extension checks page URLs on Chess.com and Lichess to determine when to show a **Free Review** button. It uses supported Chess.com routes to trigger automatic archive checks. It does not inspect live board positions or upload browsing history. Stockfish, the opening packs and the move sounds are bundled. You can review a pasted game and practice openings offline. Matching a reviewed game to a saved username and showing **Practice this line** also happen locally.

**Chess.com.** Saving or validating a username and looking up a finished game send read-only requests to `https://api.chess.com/pub/`. The address includes the player’s username and, for monthly archives, the year and month. **Review my last game** saves a new or changed username after validation.

**Auto-review my games** is on by default once you save a Chess.com username. When you visit Play Online or a supported game URL, the extension checks that player’s public archive about every 30 seconds. Checks can continue for up to ten minutes after the last signal from the page to catch delayed results. Eligible completed games open in background tabs. Turn this option off in the popup to stop automatic checks.

**Lichess.** For a manual review, the extension sends the public eight-character game ID to `https://lichess.org/game/export/`. It checks status with moves disabled and requests the PGN only for a completed standard game. It leaves out private player suffixes.

**Check recent games.** Only this button starts the trainer report’s archive requests. The report looks for up to 100 recent finished games for each configured account. For Chess.com it reads the current and previous calendar months. For Lichess it requests games by username from `https://lichess.org/api/games/user/`. The trainer can schedule positions from those games for practice.

These game services receive your IP address with each request. The extension omits site cookies, sign-in credentials and referrers from its API requests. Opening an external game link visits that site in a separate tab. See the [Chess.com privacy policy](https://www.chess.com/legal/privacy) and [Lichess privacy policy](https://lichess.org/privacy).

## Optional OpenAI explanations

The standard **Explain** button works locally. To enable **Analysis → Explain with OpenAI**, enter a personal API key in the popup’s **Settings** and approve optional access to `https://api.openai.com/*`. The extension saves the key unencrypted in local extension storage, restricted to trusted extension contexts. The developer supplies no key.

Choosing **Explain with OpenAI** sends your key for authentication and the selected position before the move (FEN), the move played, Stockfish’s recommendation and its suggested continuation. This applies to recorded and trial moves. The request excludes player names, PGN headers and the rest of the game. OpenAI receives your IP address and may charge your account. The request sets `store: false`. OpenAI may still retain records under its [API data policies](https://platform.openai.com/docs/guides/your-data). The extension displays the answer as text and does not cache it.

## Removing data

- In **Settings**, choose **Remove key** to delete the local OpenAI key and request removal of the optional permission. You can also revoke the key in your OpenAI account.
- In **Repertoire report → Detailed report**, clear the Lichess username and choose **Save** to remove that username and its games from the report. Separate reviews and practice history remain.
- In **Edit repertoire**, choose **Reset** to remove changes to that pack. Your drill history stays. **Export PGN** lets you copy or download your lines and comments. Review the contents before sharing.
- Removing Free Chess Review at `chrome://extensions` erases its local settings, reviews, trainer data and any saved API key. This leaves original games on the chess sites, exported files, copied text and browser history outside the extension.

Not affiliated with, endorsed by, or sponsored by Chess.com.
