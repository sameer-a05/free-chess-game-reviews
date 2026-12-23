# Free Chess Review

Review your finished chess games and practice your openings in Chrome. Stockfish runs on your device. There is no account, no subscription and no limit on reviews.

Version 1.4.0 adds two things to the game review: [move sounds](#move-sounds) and the [Opening Trainer](#practice-your-openings) with five repertoires.

**[Download the Chrome test build · 1.4.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip)** · [Install and try a sample game](docs/TESTING.md) · [Privacy](docs/PRIVACY.md)

![A completed review showing the board, move list, accuracy and evaluation graph](docs/screenshots/mid-game.png)

![The Opening Trainer drilling the Caro-Kann as Black](docs/store/1.4.0/05-drill.png)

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

- **From a game page.** Save your Chess.com username in the popup. Open a finished game and select **Free Review**. An existing review comes to the front if available.
- **From Lichess.** Open a finished standard game on lichess.org and select **Free Review**. Public export works without a username. The last-game shortcut is specific to Chess.com.
- **From the toolbar.** Choose **Review my last game** to find the most recent finished game in the current or previous calendar month.
- **From a scoresheet.** Paste one complete standard chess PGN with its result and select **Review PGN**. This works offline without a username. Custom starting positions with FEN and SetUp tags are supported.

The public archive can lag behind game completion. Use **Retry**, enter the other player’s username or paste the finished PGN. For older games, use the PGN. Variants and unfinished games are unsupported. The extension checks the page URL for a game link and never reads the live board or displays analysis on the site.

## Practice your openings

Choose **Opening Trainer** in the popup. It opens in its own tab. Lessons and drills work offline. Only **Check recent games** goes online, and only when you select it.

| You play | Card in the trainer | Moves to learn |
| --- | --- | ---: |
| White, after 1.e4 e5 | Vienna Game | 466 |
| White, after 1.e4 c6 | vs Caro-Kann: Fantasy | 273 |
| White, after 1.e4 c5 | vs Sicilian: Alapin | 275 |
| Black, against 1.d4, 1.c4, 1.Nf3 and most other first moves | King’s Indian Defense | 358 |
| Black, against 1.e4 | Caro-Kann Defense | 338 |

That is 1,710 moves in total. Each card shows its number as “positions”.

- **Learn** shows a line one move at a time, with the idea behind your moves. **Play it back** then asks you for the same line from memory.
- **Drill** plays the opponent’s replies and asks for your move. Replies that club players choose often come up more often. A miss, a **Hint** or a **Skip** brings that position back after about ten minutes. Correct answers bring it back later and later, starting with one day.
- **Drill everything due** goes through the positions that are ready for another try, from all five repertoires.
- **Play it out** continues from the end of a line against Stockfish. Choose one of three strengths, from about 1350 to about 2000. **Stop and review** grades your moves.
- **Edit repertoire** lets you choose another move, add a reply, change the idea text, turn lines off, import or export PGN, or reset the repertoire. If your new move is more than half a pawn worse than Stockfish’s best, you see a warning. Your move is still saved.
- **Repertoire report** shows where you or your opponents left your lines. It reads your recent finished games only when you choose **Check recent games**. It uses your saved Chess.com username. You can add a Lichess username under **Detailed report**.
- **Practice this line** appears in the summary of a reviewed game that followed one of your repertoires. It opens the drill at the point where the game left your line, or at your last move in it.

Stockfish checked every one of your moves in the bundled repertoires at depth 20. How often opponents choose each reply comes from the [Lichess open database](THIRD_PARTY.md#opening-trainer-popularity-data).

## Move sounds

There are seven sounds: move, capture, castling, check, promotion, game end and illegal move. All seven were [made for this project](THIRD_PARTY.md#sounds).

You hear them when you step forward through a review, try a move, practice a mistake or use the Opening Trainer. Stepping back and jumping to another part of the game are silent, except that **End** plays the game-end sound.

The speaker button turns sounds off and on. The slider next to it sets the volume. You find both under **Move sounds** in the popup, at the top of a review and at the top of the Opening Trainer. One setting covers all three.

## Read the review

Click the coach’s portrait beside the move explanation to choose Mira, Jonah, Lin or Theo. Your choice applies to all reviews in that Chrome profile. Every coach uses the same Stockfish analysis.

The review opens on a summary with the graph, both players’ accuracy and a count for each grade. It fills in while Stockfish works. Choose **Start Review** when it turns green.

- **Next** goes to the next move.
- **Best** shows the better move with a green arrow, from the position before the mistake. **Try it** plays that move on the board.
- **Explain** says what the move does and marks it with amber arrows. It works offline.
- **Summary** takes you back to the counts.

You only see the buttons that help with the current move. No arrows appear until you ask for them.

Use **←** and **→** to step through the game, **Home** and **End** to jump to either end, or select a move in the list or graph. The circular arrows at the top flip the board.

### Explore a different continuation

- During the review, make any legal move on the board. Drag a piece, or click its square and then the square it goes to. Your trial line appears in the move list under the move it branches from.
- In a trial line, **Reply** shows the best move for the side to play, and **Play it** plays it.
- Use the arrow keys or select a move to go through the trial line. A different move replaces the rest of the line.
- **Resume** returns to the move you left. **Escape** does the same. If an arrow is showing, the first press only clears the arrow.
- Open **Analysis** for the engine’s line, White’s estimated winning chance and the opening name. **Retry** there goes back to the position before the selected move. **Go deeper** checks only the current position at depth 22.
- In a trial line, an early depth-12 suggestion can appear first and may change. Trial moves and deeper results stay in this tab. They never change the saved review.

![A trial line after Bxf7+ with the best reply shown](docs/screenshots/variation.png)

The evaluation and graph use White’s perspective, even after flipping the board. Positive scores favor White. A score of `#-3` means Black can force mate in three.

A **Book** move is a known opening position that did not cost much. The coach names the opening with its ECO code. The bundled CC0 list from Lichess works offline and recognizes transpositions.

A **Great** move is the engine’s first choice when its second option scores at least 10 percentage points worse. A **Brilliant** move also risks a material loss in a local capture sequence before the game is already won. A **Miss** lets the opponent’s mistake or a forced mate go unpunished. These are estimates and may differ from other services.

Select **Quick** (depth 12), **Standard** (18, default) or **Deep** (22). Changing depth starts a fresh analysis. Deeper searches can take substantially longer. Leave the tab open to finish. Reopening a saved game restores the completed review at its last depth.

In popup **Settings**, enable **Use two Stockfish threads** to analyze one position at a time with two threads. It applies to new searches and can change close choices. When it is off, a review runs several single-threaded searches side by side. The extension falls back to that if two threads fail.

### How strong is the engine?

The extension uses the smaller neural network in [Stockfish.js 19 Lite](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Reviewing a game does not train the network. Search depth controls how far Stockfish investigates the position, and a higher depth can change both the suggested move and the evaluation.

Use **Standard** for a full game. For a move you find surprising, use **Go deeper** and compare the resulting continuation. The full single-threaded engine would take about 95 MB on disk, compared with less than 2 MB for the Lite single-threaded build.

In one local comparison, the Lite and full engines chose the same first move in 12 of the 14 nonterminal positions from [the test game](tests/fixtures/blackburne.pgn), including 5.Bxf7+ and 7...Nf3#. Both ran as single-threaded WASM under Node.js with 32 MB of hash, a fresh game for each FEN and 500 ms per position. They differed on White’s third and sixth moves. This measures agreement on one game and gives no Elo estimate. A broader comparison should include unrelated tactics, quiet middlegames and endgames with known answers, track answer quality and response time on representative devices, and compare each build under equal time limits.

## Practice

Choose **Practice my mistakes** when the review finds a Mistake or Blunder. Drag a piece or select two squares. A separate board hides the answer until you try. The engine accepts its best move or an alternative within two percentage points of its estimated winning chances. The score counts first attempts. When your saved username matches neither player, practice covers both sides.

## Trends

Open **Review trends** in the popup for accuracy by time class and the most frequent blunders. Select **All players** to include both sides. Phases cover the opening through move 10, then endgames with ten or fewer pieces, and the remaining middlegame. The blunder categories are heuristic and can miss longer tactics.

## Limits and what comes next

- The White repertoires cover 1...e5, 1...c6 and 1...c5. There is no White repertoire yet against other replies to 1.e4, such as the French.
- The King’s Indian repertoire covers 1.d4, 1.c4, 1.Nf3, 1.e3, 1.g3, 1.f4 and 1.b3. Rarer first moves such as 1.b4 are not included.
- Review speed depends on your computer. Analysis uses extra memory until the review finishes.
- Grades and accuracy are estimates.

Faster reviews, better accuracy and more work on variations are planned for version 1.5.0. They are not in 1.4.0.

## How it works

1. The extension looks up finished games through the public archive or reads the supplied PGN. chess.js validates moves and reconstructs the position after each half-move.
2. Bundled Stockfish 19 Lite WebAssembly workers evaluate the starting position and each subsequent position. The extension scores checkmate and drawn end positions directly.
3. Move labels use legal alternatives, the engine’s best move and the change in the mover’s win chances. The [Lichess accuracy formulas](https://lichess.org/page/accuracy) inform the move estimates. Game accuracy averages the arithmetic and harmonic means. Scores are estimates and may differ from other services.
4. Chrome stores up to 200 completed reviews locally, evicting older games sooner if space runs low. Pasted games use a SHA-256 hash of the PGN as their cache key.

## Optional explanations

Open **Settings** in the popup to save a personal OpenAI API key and grant access to the API host. Chrome stores the key unencrypted in local extension storage. Anyone with access to your browser profile may be able to read it. Use **Remove key** to delete it and revoke access. After selecting a reviewed move, open **Analysis** and choose **Explain with OpenAI**. This sends the position, move, suggested move and engine line directly to OpenAI. The **Explain** button beside the coach is separate and works offline. Your account may incur charges. Responses can be wrong. This feature stays off until enabled.

## Privacy

The developer collects nothing. There are no accounts, advertisements, analytics or tracking. Chrome stores settings, reviews and trainer progress locally. Username validation, manual lookups, automatic post-game checks and **Check recent games** send the player name to Chess.com’s public API. **Check recent games** also sends your Lichess username to Lichess if you added one. Reviewing a Lichess game sends its public game ID to Lichess. Engine analysis runs on your device. Optional explanations send only the selected move context described above. See the [privacy statement](docs/PRIVACY.md) for retention and removal.

## Build and verify

Use Node.js 24 and npm. One browser test also needs `openssl` (macOS and Linux have it; on Windows it comes with Git for Windows). From the repository root, run

```sh
npm ci
npx playwright install chromium
npm run verify
npm run zip
```

Installation copies the pinned Stockfish workers and matching WASM files into `public/stockfish`. The verification command prepares WXT types, runs TypeScript and Vitest, checks the five repertoires, builds the production MV3 extension and loads it in a fresh Chromium profile with Playwright. Tests use intercepted website requests, saved public games and a real local Stockfish worker. Screenshots go to [docs/screenshots](docs/screenshots). The release ZIP goes to `.output/free-chess-review-1.4.0-chrome.zip`.

For development, use `npm run dev`. To build only the unpacked extension, run `npm run build`. Configuration and thresholds live in [src/lib/config.ts](src/lib/config.ts). See [STATUS.md](STATUS.md) for verified outcomes and [DECISIONS.md](DECISIONS.md) for design choices.

### Optional manual release checklist

- Confirm the button disappears on the play screen and opens a separate tab from a game URL.
- Review a completed PGN and verify that an unfinished one is rejected.
- Check navigation, board orientation, best-move arrows and checkmate display.
- Reopen a completed review and change the depth to start another search.
- Step through a few moves with sound on, then mute it and step again.
- Open the Opening Trainer and finish one drill line in each repertoire.

## License and credits

[GNU GPL version 3](LICENSE). Built with [Stockfish](https://github.com/official-stockfish/Stockfish), [Stockfish.js](https://github.com/nmrugg/stockfish.js), [chessground](https://github.com/lichess-org/chessground), [chess.js](https://github.com/jhlywa/chess.js) and [WXT](https://wxt.dev). See [third-party notices and source links](THIRD_PARTY.md) and [store materials](docs/STORE.md).

Not affiliated with, endorsed by, or sponsored by Chess.com.
