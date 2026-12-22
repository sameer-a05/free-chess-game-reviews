# Free Chess Review privacy statement

**The developer collects nothing.** Free Chess Review runs in your browser. It has no developer-operated server, user accounts, analytics, advertising, tracking or telemetry. The developer does not receive, sell or share your data.

## Data on your device

- Chrome’s local extension storage holds your saved username, automatic review preference, coach selection, thread preference and cached reviews. Reviews can contain game identifiers, player names, ratings, game headers, moves, positions, clocks, evaluations, recommended moves, accuracy, a trends summary and search depth.
- The popup and the background worker pass games to the review tab through temporary Chrome session storage. The review tab removes the temporary entry when it reads it. Chrome clears leftover session data when the browser session ends. The extension keeps the PGN text out of the tab URL.
- Automatic checks use session storage for the saved player, watched game IDs or a Play Online indicator, timestamps, retry timing and IDs already handled. This prevents duplicate tabs. Chrome clears this temporary state when the session ends.
- The Opening Trainer stores your practice history: each practiced position with its repertoire move, answer counts and due date, and a log of your last 500 answers with the position, the move, whether it was right, and the time. It also stores your repertoire edits and its options. Drills and the bundled repertoires work offline.
- After you select **Check recent games**, the repertoire report stores the Chess.com and Lichess usernames it checked, the time of the check, and the moves, your color, date and game ID of up to 200 recent finished games. A Lichess username you enter there is saved until you clear it, which also removes its stored games. The report does not store opponents’ names. To avoid scheduling the same game twice, the trainer also keeps the IDs of up to 2,000 games it has already processed.
- The extension stores up to 200 completed reviews. Older reviews may expire sooner to stay within the storage limit. Extension storage does not sync through your Chrome account.
- To remove all extension settings and cached reviews, go to `chrome://extensions` and remove Free Chess Review. This does not remove your original games from Chess.com or clear Chrome browsing history.

## Network activity

When you validate a username or look up a finished game, Chrome sends a read-only request to `https://api.chess.com/pub/`. The requested URL contains the player’s username and, for a monthly archive, the year and month. Chess.com receives the network request, including your IP address. The extension omits credentials and referrer information. See the [Chess.com privacy policy](https://www.chess.com/legal/privacy).

**Auto-review my games** is on by default after you save a username. While you use Chess.com’s Play Online screen or a supported game URL, the extension checks the saved player’s public archive roughly every 30 seconds. The checks can continue for up to ten minutes after the last page signal to catch delayed results. Turn this option off in the popup to stop automatic checks. Each confirmed game opens in a background tab. Checks use the same public API and send no game-page credentials.

The extension checks Chess.com and Lichess page URLs to decide whether to display a button. It does not inspect the board or transmit your browsing history. Stockfish runs locally. You can review a pasted, completed PGN without any network requests. Opening an external game link takes you to that website in a separate tab.

On a Lichess review request, the extension sends the public eight-character game ID to `https://lichess.org/game/export/`. It checks status with moves disabled, then requests the PGN only for a completed standard game. Lichess receives the request and IP address. Private player suffixes, cookies and credentials are excluded.

The Opening Trainer’s repertoire report makes requests only when you select **Check recent games**. It reads the last two months of the saved Chess.com player’s public archive and, if you entered a Lichess username, up to 100 of that player’s finished games from `https://lichess.org/api/games/user/`. The requests contain the username and no credentials. Chess.com and Lichess also receive your IP address. See the [Lichess privacy policy](https://lichess.org/privacy).

Trial moves and position-specific deeper evaluations stay in memory in the review tab and disappear on reload. They never enter your saved game history.

## Optional OpenAI explanations

Only after you enter your own key and approve optional access to `https://api.openai.com/*`, Chrome stores the key without encryption in local extension settings. Content scripts have no access to those settings. Removing the key in Settings deletes it and requests removal of the permission.

Each click on **Explain this move** for a recorded or trial move sends a direct authenticated request to OpenAI, containing the position before the move (FEN), played move, engine recommendation and principal variation. It excludes player names, PGN headers and the rest of the game. The request specifies `store: false`. OpenAI may retain records under its [API data policies](https://platform.openai.com/docs/guides/your-data) and charge the account. Responses are displayed as text and are never cached by the extension. No key is supplied by the developer.

Not affiliated with, endorsed by, or sponsored by Chess.com.
