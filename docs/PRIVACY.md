# Free Chess Review privacy statement

**The developer collects nothing.** Free Chess Review runs in your browser. It has no developer-operated server, user accounts, analytics, advertising, tracking or telemetry. The developer does not receive, sell or share your data.

## Data on your device

- Chrome’s local extension storage holds your saved username and cached reviews. Reviews can contain game identifiers, player names, ratings, game headers, moves, positions, clocks, evaluations, recommended moves, accuracy, a trends summary and search depth.
- The popup passes games to the review tab through temporary Chrome session storage. The review tab removes the temporary entry when it reads it. Chrome clears leftover session data when the browser session ends. The extension keeps the PGN text out of the tab URL.
- The extension stores up to 200 completed reviews. Older reviews may expire sooner to stay within the storage limit. Extension storage does not sync through your Chrome account.
- To remove all extension settings and cached reviews, go to `chrome://extensions` and remove Free Chess Review. This does not remove your original games from Chess.com or clear Chrome browsing history.

## Network activity

When you validate a username or look up a finished game, Chrome sends a read-only request to `https://api.chess.com/pub/`. The requested URL contains the player’s username and, for a monthly archive, the year and month. Chess.com receives the network request, including your IP address. The extension omits credentials and referrer information. See the [Chess.com privacy policy](https://www.chess.com/legal/privacy).

The extension checks the Chess.com page URL to decide whether to display a button. It does not inspect the board or transmit your browsing history. Stockfish runs locally. You can review a pasted, completed PGN without any network requests. Opening an external game link takes you to that website in a separate tab.

Not affiliated with, endorsed by, or sponsored by Chess.com.
