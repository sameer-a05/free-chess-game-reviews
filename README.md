# Free Chess Review

Review unlimited finished games in Chrome. Stockfish runs on your device. See how each move changed the evaluation, compare your choice with the engine’s, and jump straight to the moves that changed the game.

**[Download the Chrome test build · 1.4.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip)** · [Install and try a sample game](docs/TESTING.md) · [Privacy](docs/PRIVACY.md)

![A completed review showing the board, move list, accuracy and evaluation graph](docs/screenshots/mid-game.png)

[See all twelve chess pieces](docs/screenshots/pieces.png) · [View the starting position](docs/screenshots/board.png) · [Preview the four coaches](docs/screenshots/coaches.png)

## Install in Chrome

Using Dots on your computer? [Copy the installation prompt](docs/DOTS.md) to have it download the build, load the extension in Chrome and verify the popup.

For a prebuilt test copy, extract **free-chess-review-1.4.0-chrome.zip** into a folder you can keep. Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select the folder containing `manifest.json`. Pin Free Chess Review from Chrome’s Extensions menu for quick access. GitHub’s **Code → Download ZIP** contains the source. To install from source, [build it first](#build-and-verify) and load `.output/chrome-mv3`.

Chrome’s folder chooser can hide files. If you already saw `manifest.json` next to `popup.html` in your file manager, select that folder even if the file names disappear in Chrome.

**Already installed?** [Update the existing folder](docs/TESTING.md#update-or-remove) or [give Dots this reusable prompt](docs/DOTS.md#update-an-existing-copy). For automatic updates through the Chrome Web Store, see [testing with friends and publishing](docs/STORE.md).

## Automatic reviews on desktop

Save your Chess.com username once in the extension popup. **Auto-review my games** is on by default. Play normally on Chess.com in that Chrome profile. A separate background tab opens and starts Stockfish as soon as the public archive check finds a completed standard game. The game tab keeps focus. You do not have to copy a PGN or click a button after each match.

On **Play Online**, only live games finished since the page was detected qualify. On a supported game URL the ID must match, and a five-minute lookback accommodates redirects just after a game ends. Analysis and spectator pages outside those routes do not start checks. Lichess reviews remain manual.

While the play page stays visible, checks run roughly every 30 seconds. They can continue for up to ten minutes from the last page signal if you leave the site and keep Chrome open. Archive publication, connectivity, rate limits and browser sleep can delay or prevent an automatic review. Use **Review my last game** once the record appears if it was missed. Turn off **Auto-review my games** in the popup to stop these checks.

To upgrade an unpacked installation, extract the new ZIP into the same folder, choose **Reload** at `chrome://extensions`, and refresh any open Chess.com tabs. See the [mobile proposal](docs/MOBILE.md) for the planned phone experience.

## Other ways to review a game

- **From a game page** — Save your Chess.com username in the popup. Open a finished game and select **Free Review**. An existing review comes to the front if available.
- **From Lichess** — Open a finished standard game on lichess.org and select **Free Review**. Public export works without a username. The last-game shortcut is specific to Chess.com.
- **From the toolbar** — Choose **Review my last game** to find the most recent finished game in the current or previous calendar month.
- **From a scoresheet** — Paste one complete standard chess PGN with its result and select **Review PGN**. This works offline without a username. Custom starting positions with FEN and SetUp tags are supported.

The public archive can lag behind game completion. Use **Retry**, enter the other player’s username or paste the finished PGN. For older games, use the PGN. Variants and unfinished games are unsupported. The extension checks the page URL for a game link and never reads the live board or displays analysis on the site.

## Practice your openings

Choose **Opening Trainer** in the popup. It is a study page of its own and never touches a game site.

- **Five repertoires** — As White: the Vienna Game, the Fantasy Variation against the Caro-Kann, and the Alapin against the Sicilian. As Black: the King’s Indian against everything except 1.e4, and the Caro-Kann against 1.e4.
- **Learn** shows a line one move at a time with the idea behind each of your moves, then asks you to play it back.
- **Drill** plays the opponent’s replies, weighted by how often club players choose them, and asks for your move. A miss or a hint brings that position back soon. A correct answer pushes it further out.
- **Play it out** continues from the end of a line against Stockfish at a limited strength, then grades your moves.
- **Repertoire report** reads your recent finished games when you ask and shows where you or your opponents left the lines. After a review of such a game, **Practice this line** opens the drill at that position.
- **Edit** a repertoire: choose another move, add a reply, turn lines off, import or export PGN, or reset it.

Every repertoire move was checked with Stockfish at depth 20. The opponent replies come from the [Lichess open database](THIRD_PARTY.md#opening-trainer-popularity-data).

## Read the review

Click the coach’s portrait beside the move explanation to choose Mira, Jonah, Lin or Theo. Your choice applies to all reviews in that Chrome profile. Every coach uses the same Stockfish analysis.

Use **←** and **→** to step through the game, **Home** and **End** to jump to either end, or select a move in the list or graph. Flip the board with the circular arrows. An amber arrow marks the move played. The **Best move** switch controls the green arrow. On a reviewed mistake, green shows what the player could have done instead. Hover the suggested reply to preview the next move. In a variation, green always suggests a move for the side to play.

### Explore a different continuation

- **Retry** returns to the position before the selected move. Drag a piece or click its starting and ending squares. You can also use **Play … instead** to try the engine's preferred alternative immediately.
- Make a move directly on the current board at any time to explore from that position. The turn indicator, suggested move, continuation and evaluation follow that line. Choose **Play** to make the suggested move, then try your own reply.
- Select any move in the variation or use the arrow keys. A different move replaces the rest of that variation. **Back to game** or **Escape** restores the original selection. Clicking a recorded move or the game graph also leaves the variation. The graph, game accuracy and trends remain tied to the recorded game.
- **Go deeper** checks only the current position at depth 22. Fresh analysis can display an early depth-12 suggestion as it works. The final recommendation may change. Deeper results and trial moves stay in this tab and do not overwrite the saved review.

![A different line after choosing Bxf7+](docs/screenshots/variation.png)

The evaluation and graph use White’s perspective, even after flipping the board. Positive scores favor White. A score of `#-3` means Black can force mate in three. The move detail shows the player’s own estimated winning chances before and after the move.

A small book icon marks a known opening position within the first eight half-moves. Select the move to see its ECO code and name. The bundled CC0 list from Lichess works offline and recognizes transpositions.

A **Great** move is the engine’s first choice when its second option scores at least 10 percentage points worse. A **Brilliant** move also risks a material loss in a local capture sequence before the game is already won. These are estimates based on two principal variations.

Select **Quick** (depth 12), **Standard** (18, default) or **Deep** (22). Changing depth starts a fresh analysis. Deeper searches can take substantially longer. Leave the tab open to finish. Reopening a saved game restores the completed review at its last depth.

In popup **Settings**, enable **Use two Stockfish threads** to try parallel evaluation on new searches. It can use more CPU and change close choices. The default is single-threaded. Chrome uses isolated extension pages to support parallel WebAssembly and falls back to one thread when needed.

### How strong is the engine?

The extension uses the smaller neural network in [Stockfish.js 19 Lite](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Reviewing a game does not train the network. Search depth controls how far Stockfish investigates the position, and a higher depth can change both the suggested move and the evaluation.

Use **Standard** for a full game. For a move you find surprising, use **Go deeper** and compare the resulting continuation. The full single-threaded engine would take about 95 MB on disk, compared with less than 2 MB for the Lite single-threaded build.

In one local comparison, the Lite and full engines chose the same first move in 12 of the 14 nonterminal positions from [the test game](tests/fixtures/blackburne.pgn), including 5.Bxf7+ and 7...Nf3#. Both ran as single-threaded WASM under Node.js with 32 MB of hash, a fresh game for each FEN and 500 ms per position. They differed on White’s third and sixth moves. This measures agreement on one game and gives no Elo estimate. A broader comparison should include unrelated tactics, quiet middlegames and endgames with known answers, track answer quality and response time on representative devices, and compare each build under equal time limits.

## Practice

Choose **Practice my mistakes** when the review finds a Mistake or Blunder. Drag a piece or select two squares. A separate board hides the answer until you try. The engine accepts its best move or an alternative within two percentage points of its estimated winning chances. The score counts first attempts. When your saved username matches neither player, practice covers both sides.

## Trends

Open **Review trends** in the popup for accuracy by time class and the most frequent blunders. Select **All players** to include both sides. Phases cover the opening through move 10, then endgames with ten or fewer pieces, and the remaining middlegame. The blunder categories are heuristic and can miss longer tactics.

## How it works

1. The extension looks up finished games through the public archive or reads the supplied PGN. chess.js validates moves and reconstructs the position after each half-move.
2. A bundled Stockfish 19 Lite WebAssembly worker evaluates the starting position and each subsequent position. The extension scores checkmate and drawn end positions directly.
3. Move labels use legal alternatives, the engine’s best move and the change in the mover’s win chances. The [Lichess accuracy formulas](https://lichess.org/page/accuracy) inform the move estimates. Game accuracy averages the arithmetic and harmonic means. Scores are estimates and may differ from other services.
4. Chrome stores up to 200 completed reviews locally, evicting older games sooner if space runs low. Pasted games use a SHA-256 hash of the PGN as their cache key.

## Optional explanations

Open **Settings** in the popup to save a personal OpenAI API key and grant access to the API host. Chrome stores the key unencrypted in local extension storage. Anyone with access to your browser profile may be able to read it. Use **Remove key** to delete it and revoke access. After selecting a reviewed move, **Explain this move** sends the position, move, suggested move and engine line directly to OpenAI. Your account may incur charges. Responses can be wrong. This feature stays off until enabled.

## Privacy

The developer collects nothing. There are no accounts, advertisements, analytics or tracking. Chrome stores settings and reviews locally. Username validation, manual lookups and automatic post-game checks send the player name to Chess.com’s public API. Engine analysis runs on your device. Optional explanations send only the selected move context described above. See the [privacy statement](docs/PRIVACY.md) for retention and removal.

## Build and verify

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npx playwright install chromium
npm run verify
npm run zip
```

Installation copies the pinned Stockfish workers and matching WASM files into `public/stockfish`. The verification command prepares WXT types, runs TypeScript and Vitest, builds the production MV3 extension and loads it in a fresh Chromium profile with Playwright. Tests use intercepted website requests, saved public games and a real local Stockfish worker. Screenshots go to [docs/screenshots](docs/screenshots). The release ZIP goes to `.output/`.

For development, use `npm run dev`. To build only the unpacked extension, run `npm run build`. Configuration and thresholds live in [src/lib/config.ts](src/lib/config.ts). See [STATUS.md](STATUS.md) for verified outcomes and [DECISIONS.md](DECISIONS.md) for design choices.

### Optional manual release checklist

- Confirm the button disappears on the play screen and opens a separate tab from a game URL.
- Review a completed PGN and verify that an unfinished one is rejected.
- Check navigation, board orientation, best-move arrows and checkmate display.
- Reopen a completed review and change the depth to start another search.

## License and credits

[GNU GPL version 3](LICENSE). Built with [Stockfish](https://github.com/official-stockfish/Stockfish), [Stockfish.js](https://github.com/nmrugg/stockfish.js), [chessground](https://github.com/lichess-org/chessground), [chess.js](https://github.com/jhlywa/chess.js) and [WXT](https://wxt.dev). See [third-party notices and source links](THIRD_PARTY.md) and [store materials](docs/STORE.md).

Not affiliated with, endorsed by, or sponsored by Chess.com.
