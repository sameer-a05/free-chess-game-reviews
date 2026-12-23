# Free Chess Review 1.4.0 · Candidate, waiting for the full test

The Opening Trainer has all five repertoires: 1,710 of your moves to learn in 3,387 positions.

| You play | Repertoire | Moves to learn | Positions |
|---|---|---:|---:|
| White | Vienna Game | 466 | 926 |
| White | Fantasy Variation against the Caro-Kann | 273 | 542 |
| White | Alapin against the Sicilian | 275 | 537 |
| Black | King's Indian against everything except 1.e4 | 358 | 709 |
| Black | Caro-Kann against 1.e4 | 338 | 673 |

**Done:** every move checked by Stockfish at depth 20, a chess review of each pack with its corrections applied, all five pack validations, type checking, and the 1.4.0 ZIP builds.

**Not done yet:** the full unit and browser tests on this candidate ([instructions](docs/TEST-RUN-1.4.0.md)), the public download, and the merge into `main`. Nothing was sent to the Chrome Web Store.

# Opening Trainer preview: Alapin (not a release)

**[Download the trainer preview ZIP · Alapin](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-trainer-preview-alapin.zip)** · SHA-256 `d96d7aef00cdfb7af00430475066e217ba73b915fdb81262a3b7cc3df6382484` · built from `trainer/main` 44f35b0 · install like the builds in [TESTING](docs/TESTING.md) (Load unpacked, the folder with `manifest.json`). Chrome shows version 1.3.0; it is a preview, not a release, and nothing was sent to the Chrome Web Store.

Open it with the **Opening Trainer** button in the popup. It has one repertoire, **White vs the Sicilian: Alapin (2.c3)**: 537 positions, 275 of your moves to learn, lines up to 27 half-moves deep, every one of your moves checked by Stockfish at depth 20, and the replies club players choose (from 965,643 Lichess games rated 1400 to 2000) covered at 90% or more wherever there are 200+ games.

**What works (checked on the extracted ZIP in Chromium, 19 Dec):** a full Drill line, Learn with play-back from memory, Play it out against limited-strength Stockfish with a graded review, and the repertoire report. Also the repertoire editor, PGN import/export, keyboard use, narrow screens down to 390 px and reduced motion (all covered by tests). Your progress is saved in the browser.

| Home | Drill (line end) | Learn | Play it out | Repertoire report |
|---|---|---|---|---|
| ![Home](docs/screenshots/trainer-home-1280.png) | ![Drill](docs/screenshots/trainer-drill-end-1280.png) | ![Learn](docs/screenshots/trainer-learn-1280.png) | ![Play it out](docs/screenshots/trainer-playout-1280.png) | ![Report](docs/screenshots/trainer-report-1280.png) |

**Not in the preview yet:** the Vienna, Fantasy, King's Indian and Black Caro-Kann packs (being written now, each with a chess review), the "Practice this line" link on the review page, and the final polish and release (version bump, merge into main).

> **Status, session 3 (19 Dec 2026).** All trainer code is merged into `trainer/main` after independent review and a passing `npm run verify` (typecheck, 314 unit tests, the repertoire validator, build, 63 browser tests): the shared plumbing, the drill logic and scheduler, the trainer page with its T7 polish, the repertoire report, and the Alapin pack (two chess-review rounds, signed off). The validator was hardened after review so a new pack cannot slip through. Four authors are now writing Vienna, Fantasy, King's Indian and Caro-Kann in parallel. **Work from the Windows PC** (`C:\Users\sameer\Downloads\trainer-*`) was never pushed and is not on this Mac; if that PC still has it, push it and it will be merged, otherwise it is being rebuilt. Details: [trainer checkpoint](docs/CHECKPOINT-TRAINER.md). The downloadable 1.3.0 build below is the current release.

> **1.4 in progress, paused.** Sound is merged into `main`; the other work in progress is on three branches and isn't merged yet. See [the checkpoint](docs/CHECKPOINT-1.4.md). The release below is still the current one.

# Free Chess Review 1.3.0

**Ready for desktop testing** · [Download the Chrome test build · 1.3.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.3.0-chrome.zip) · [Setup and sample game](docs/TESTING.md) · [Install with Dots](docs/DOTS.md) · SHA-256 `2028082967a9c17005fe97c321eb1076be37133a05b57fce2c4b73045dbaf169`

No Chrome Web Store submission was made.

## What changed on screen

- **Summary first.** When a game loads, the summary appears at once: graph, both players, accuracy and the ten grade rows (Brilliant through Blunder). It fills in live, with "so far" and the number of moves still being checked. **Start Review** turns green when the first ten half-moves have final grades. A cached game opens with Start Review already active.
- **One calm coach panel.** Each move gets one grade and one coach message, with **Explain**, **Best** and **Next**. Only the useful buttons show, so a Book move shows only Next. There are no automatic arrows. **Best** shows the better move from the position before, with one green arrow, and **Try it** plays it as a trial line. **Explain** draws amber arrows for what the move attacks; on 41.Qh6+ these are the check and the d6 pawn.
- **Variations inside the move list.** A trial line appears indented under the move it branches from. Next becomes a green **Resume**, and Resume or Escape returns to the exact move and board orientation. Trial lines never change the saved review.
- **Book, Miss and figurines.** 1.e4 is now Book. The opening index has 3,865 named positions plus 4,117 positions between them, with no eight-move cutoff. Miss means failing to punish the opponent's error. The move list uses figurine notation, filled for White and outlined for Black (♘f3).
- **Analysis drawer.** Depth, the engine line, Go deeper, the best reply and the optional OpenAI explanation sit in a collapsed **Analysis** drawer.

![Summary](docs/screenshots/summary.png)
![Guided review with Best](docs/screenshots/variation.png)

More screenshots: [1920 × 1080 summary](docs/screenshots/summary-desktop-1080.png) · [1920 × 1080 review](docs/screenshots/review-desktop-1080.png) · [mid-game](docs/screenshots/mid-game.png) · [phone portrait](docs/screenshots/review-portrait.png) · [phone landscape](docs/screenshots/review-landscape.png)

## Speed: before and after

Standard depth 18 on the same three real games, 3 cold runs each in fresh Chromium profiles. Machine: AMD Ryzen 5 5600, 12 logical processors (`navigator.hardwareConcurrency` = 12), 32 GB. Times start at PGN submission and exclude network delays.

| Game | 1.2.1 final, median (slowest) | **1.3.0 final, median (slowest)** | 1.3.0 summary visible | 1.3.0 Start Review active, median (slowest) | 1.3.0 searches |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40 half-moves | 113.7 s (126.7 s) | **33.1 s (36.1 s)** | 0.08 s | 4.4 s (4.9 s) | 69–70 |
| 80 half-moves (typical) | 123.8 s (140.8 s) | **21.6 s (22.1 s)** | 0.10 s | 3.0 s (3.1 s) | 119–120 |
| 110 half-moves (long) | 221.7 s (230.5 s) | **33.4 s (44.9 s)** | 0.11 s | 6.8 s (7.4 s) | 180–184 |

On this machine all targets were met: summary under 1 s, Start Review under 10 s, typical game under 30 s, long game under 45 s. The slowest long-game run, 44.9 s, was just inside the limit. Every non-terminal position reached depth 18. Raw data: [1.2.1](docs/benchmarks/1.2.1-ryzen.jsonl) · [1.3.0](docs/benchmarks/1.3.0.jsonl). Repeat with `node scripts/benchmark.mjs` after `npm run build`.

The 40-move game is slower than the 80-move one because its positions are harder. **Speed depends on the machine.** Chrome uses (logical processors − 1) analysis lanes, up to 6 when it reports at least 8 GB of memory, 4 otherwise, and 2 at 4 GB or less. A 4-core laptop will be noticeably slower than these numbers. The earlier cloud baseline, with 2 CPUs, is in [1.2.1.jsonl](docs/benchmarks/1.2.1.jsonl).

**Where the speed came from:** analysis lanes running in parallel, front to back (M1), plus a fix this session. All lanes had been queuing behind one shared comparison search for Great and Brilliant, which was busy 85–90% of the time. Each lane now has its own.

## Remaining limitations

- **Memory while analyzing.** Each Stockfish worker uses about 145 MB. During a review Chrome uses about 1.2 GB more with 4 lanes and 1.7 GB more with 6. It all goes away when the review finishes, about 30 s here.
- **Unchecked moves.** If you jump far ahead before analysis reaches a move, the coach says "Checking this move…" until the moves before it are graded. Book and Miss depend on the previous move, so a grade shown early could otherwise change later.
- **Phone landscape.** Narrow landscape stacks the board above the panel and scrolls vertically. It is usable, but it doesn't fit on one screen like the desktop layout.
- **Screen readers.** The coach bubble is a live region and can be re-announced when engine results update.
- **Labels are estimates.** Book, Miss, Great and Brilliant follow documented local rules. They don't claim to match Chess.com exactly.

## Verification

`npm run verify` passed: TypeScript, 215 unit tests, the production build and 26 Chromium tests with the unpacked extension. The tests cover:

- the summary-first flow, Start Review, Back without restarting, and a cached review opening on the summary with no engine worker
- Best, Try it, Reply, Explain arrows and stale-arrow clearing
- inline trial lines with Resume and Escape, knight underpromotion, and unclaimed draws
- layouts at 1280 × 800, 1920 × 1080, 390 × 844 and 844 × 390

In the Blackburne trap, 3...Nd4 is in the opening index. It earns Book when Black’s winning chances drop by at most 10 percentage points. The original run showed Book. A second machine measured a drop from 48.62% to 38.43% at depth 18, so the move earned Mistake. The browser test checks both the saved and displayed grade against the measured drop and practices White’s mistakes as the player in the sample game. The test also checks 4.Nxe5 for Mistake or Blunder, 4...Qg5 for Great, 5.Nxf7 for Blunder with Bxf7+ as the best move, and the final checkmate for 0-1. The ZIP was extracted fresh, the manifest checked as version 1.3.0, and a complete depth-18 review ran from the extracted folder.

An in-place update from the public 1.2.1 ZIP to 1.3.0 in a temporary Chromium profile kept the extension ID, saved username, coach and auto-review setting. A saved review reopened without starting a Stockfish worker. [Update instructions](docs/TESTING.md#update-or-remove)

An independent read-only reviewer checked the integration. Their findings were fixed before release:
- a grade could change after Go deeper or a trial preview
- the summary board accepted moves
- Back kept the trial line
- Resume didn't restore orientation and scroll
- the pending count was missing

The intermittent manual-archive lookup failure noted in 1.2.1 did not recur in the three full runs this session. Its cause is still unconfirmed.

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
