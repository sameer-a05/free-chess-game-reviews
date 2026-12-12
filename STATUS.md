**Download backups** — The GitHub integration returned 403 on private repository creation. Each checkpoint has a full source ZIP including .git and a compiled extension ZIP.

# Free Chess Review

Initial scaffold saved. Next is M1, the extension and floating button.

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
