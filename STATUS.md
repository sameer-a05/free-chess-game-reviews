# Free Chess Review · 1.3 in progress

[Implementation plan](docs/NEXT_SESSION.md) · [Last installable build, 1.2.1](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.2.1-chrome.zip)

**M1 · Worker scheduling.** The first verification run passed 178 unit and 24 Chromium tests. The isolated background check also passed cancellation on depth changes and position prioritization. Added ten scheduler tests and tightened screening for tactical candidates. Rechecking with the grade changes. Timing the finished UI follows integration. Current work is on main and v13/flow.

### Standard depth 18 baseline

| Real game length | Searches (including comparisons) | First 10 plies, median | Final, median | Final, slowest |
| --- | ---: | ---: | ---: | ---: |
| 40 half-moves | 62 (21) | 13.65 s | 88.84 s | 97.38 s |
| 80 half-moves | 113 (32) | 5.95 s | 99.11 s | 100.36 s |
| 110 half-moves | 163 (52) | 14.41 s | 185.24 s | 185.87 s |

The same three completed January 2024 games ran three times each in new Chromium profiles on a cloud AMD EPYC 9V74 with three logical processors visible and a two-CPU quota. Times start at PGN submission and exclude network delays. Position difficulty matters. 1.2.1 has no Start Review button, so its first-ten figure is when the tenth result was delivered. See [raw timings and per-position depths](docs/benchmarks/1.2.1.jsonl). Run `node scripts/benchmark.mjs` after building to repeat.

---

# Free Chess Review 1.2.1

**Ready for desktop testing** — [Download the Chrome test build · 1.2.1](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.2.1-chrome.zip) · [Setup and sample game](docs/TESTING.md). The source is on [GitHub](https://github.com/sameer-a05/free-chess-game-reviews). There is no Chrome Web Store listing yet.

**What’s new** — Click the portrait beside a move to choose Mira, Jonah, Lin or Theo. The portrait stays selected across reviews in this Chrome profile. [See the four coaches](docs/screenshots/coaches.png) · [Copy the Dots installation prompt](docs/DOTS.md)

**Automatic reviews** — Save your Chess.com username once and leave **Auto-review my games** on. Play normally in desktop Chrome. A review opens in a background tab when the public archive confirms your new standard game has ended. Chrome can continue checking for up to ten minutes after the last page signal. Delays are possible. Use **Review my last game** if the game appears later. No live board access or copying moves is required.

**Mobile** — [Recommended mobile flow](docs/MOBILE.md). The proposed home-screen app checks your newest finished game when you open it. The current ZIP is for desktop Chrome.

**Engine** — Start with Stockfish 19 Lite at depth 18 and choose **Go deeper** to examine a single position at depth 22. Trial lines and deeper checks disappear on reload. The original grades and game history stay intact. The Lite and full engines picked the same moves on 12 of 14 positions in a half-second comparison on one test game. This gives no Elo rating. See the README for the method and possible improvements.

All five milestones and seven stretch features are complete. Review finished standard games from Chess.com, Lichess or pasted PGN. Stockfish runs locally with three depth presets, optional two-thread analysis, a replay board, a graph, move labels, accuracy and cached results. Practice mistakes, identify openings and review trends across games.

**Install in Chrome** — Extract the extension ZIP to a permanent folder. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and select the folder that contains `manifest.json`. For an existing unpacked installation, replace the contents of the same extension folder and click **Reload**. Refresh open Chess.com tabs after your game has ended. Chrome’s chooser may hide the files. Verify the folder in Finder or File Explorer and select that same folder in Chrome. Pin the extension and save your Chess.com username. You can still click **Free Review** on a supported game page or paste a finished PGN in the popup.

**Verification** — `npm run verify` passed TypeScript, 178 unit tests, the production build and 24 Playwright tests with the unpacked extension in Chromium. A separate reviewer checked each milestone. Stockfish reached depth 18 at every nonterminal position of the trap, selected Bxf7+ instead of 5.Nxf7 and displayed the final checkmate. The entire review fits 1280 × 800 at start, middle, in a variation and at the end. The browser tests use intercepted routes with real archived games and test fixtures. Real public API responses were downloaded for both sites. A cache hit starts no engine worker.

**Privacy and limits** — No telemetry or developer server. The last-game shortcut searches this month and the previous month on Chess.com. Use PGN for older games. An uploaded scoresheet must include a completed result or a conclusive position. The extension cannot authenticate a self-reported PGN result. Opening coverage, accuracy and tactical labels are estimates. Optional OpenAI explanations use your own key, stored locally without encryption. They may incur costs. Tests simulated permission grants and API responses. No live paid request was made.

**Publication** — The ZIP, listing, privacy statement, icons, third-party notices and screenshots are ready. The [privacy statement](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md) and GPL source are public. A developer account and publisher submission are still needed. See [store materials](docs/STORE.md). No store submission was made.

## Verification history

## M1 · Build the MV3 shell and review button

Passed npm run verify and independent review. 21 unit tests and one Chromium test cover URLs, SPA navigation and tab creation. Next is PGN retrieval.

## M2 · Retrieve and validate completed games

Passed npm run verify with 50 unit tests and three Chromium tests. Independent review passed. Added coverage for unfinished claimable draws. Real archive excerpt verified including the Hikaru–Goi_Manne checkmate. Next is local engine analysis.

## M3 · Run Stockfish locally on all positions

Passed npm run verify and independent review with 63 unit and 5 Chromium tests. Real engine matched the five sanity positions. All 14 trap searches reached depth 18. The final checkmate skipped the worker. Next is the interactive review.

## M4 · Build the interactive review and score each move

Passed independent review and npm run verify with 83 unit and five Chromium tests. Screenshots reviewed at start, middle and mate, all 1280 × 800 without scrolling. Trap labels and Bxf7+ verified. Next is caching and release preparation.

## M5 · Cache completed reviews and prepare the release

Passed npm run verify and independent review with 90 unit and seven Chromium tests. The cache reload starts zero workers and changing depth re-analyzes. WXT ZIP integrity passed. Next is mistake practice.

## S1 · Practice mistakes on a separate interactive board

Passed independent review and npm run verify with 97 unit and 7 browser tests, including piece dragging, wrong answers, retries and first-attempt scoring. Next are Great and Brilliant labels.

## S2 · Identify Great and Brilliant moves

Passed independent review and npm run verify with 106 unit and 7 Chromium tests. MultiPV 2 highlights two Great moves and the primary search retains the trap regression. Next is offline opening detection.

## S3 · Recognize 1,764 opening positions offline

Passed independent review and npm run verify with 108 unit and seven Chromium tests. The Italian Game, transpositions and book icons are covered. Next are trends across cached games.

## S4 · Summarize patterns across locally saved games

Passed independent review and npm run verify with 119 unit and eight browser tests. Checked player filtering, time classes, estimated blunder categories, game phases and empty states. Next is optional API-key support.

## S5 · Add optional move explanations with a personal API key

Passed independent review and npm run verify with 122 unit and 9 browser tests. Simulated grant, denial, key removal and provider response. No actual key or billable request used. Next is Lichess support.

## S6 · Support completed standard games from Lichess

Passed independent review and npm run verify with 138 unit and 10 browser tests. Saved real public Lichess metadata and PGN. Confirmed no request for moves or engine worker during an unfinished game, then verified the 125-ply game. Next is optional multithreading.

## S7 · Enable optional two-thread Stockfish and finalize release

Passed independent review and npm run verify with 138 unit tests and 12 Chromium tests. Verified isolated two-thread Stockfish at depth 18, automatic fallback on worker failure, and integrity of the WXT release ZIP. All planned engineering work is complete.


## 1.1 · Explore other moves

Passed independent review and the full verification suite. Chromium followed engine suggestions through a branch, replaced a continuation, recovered the original move and verified the saved evaluation after reloading. Tests covered promotion to a knight, a repeated position where play continued, searching while the game was still being analyzed, and a separate depth-22 search. The new coaching panel explains the rook attack after 5.Nxf7 Qxg2 and lets White try 5.Bxf7+.

## 1.1.1 · Classic chess pieces

The visual review and full test suite passed. Chromium confirmed that the starting board has all 32 pieces and decodes 12 distinct SVGs. Verified the set in the move list and on a 588-pixel board. Both previews were captured from the built extension.


## 1.2 · Automatic Chess.com reviews

Passed the full suite and independent review. New tests cover delayed publication after leaving the site, duplicate tabs, opening a game while an archive check is pending, saving a username during play, settings changes, service worker state, incomplete games, month boundaries and rate limits. An additional Chromium check replayed the URL and finish time of a completed January 2024 game. The browser fetched the real Chess.com profile and monthly archive and automatically selected Hikaru vs. Goi_Manne, game 100122095751. No live match was played.


## 1.2.0 · Pre-release package

The public source branch and the test package are separate. The [test build](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds) was built from 7cf6102. A fresh installation of the extracted ZIP in Chromium 160 reviewed the sample game from the guide, found the Bxf7+ alternative, played the engine reply and returned to the original checkmate. Reopening the game loaded its cached review. The downloaded copy matched the tested ZIP byte for byte.

## 1.2.1 · Coach portraits and desktop setup

The full verification suite passed with 178 unit tests and 24 Chromium tests. Independent review identified a narrow landscape clipping issue. The move grade and score now wrap, and the extracted ZIP passed the 667 × 320 check. Tested the popup, sample game, coach selection, engine reply, checkmate and saved portrait after a reload in Chromium 160. The picker also updates across tabs and preserves the selected variation.

One manual-review test intermittently failed to find a fixture game with automatic reviews turned off. The flow passed 12 consecutive isolated Chromium checks and the full rerun. The cause remains unconfirmed. No personal Chrome profile was changed.
