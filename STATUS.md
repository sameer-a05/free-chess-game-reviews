**Download backups** — The GitHub integration returned 403 on private repository creation. Each checkpoint has a full source ZIP including .git and a compiled extension ZIP.

# Free Chess Review

Initial scaffold saved. Next is M1, the extension and floating button.

## M1 · Build the MV3 shell and review button

Passed npm run verify and independent review. 21 unit tests and one Chromium test cover URLs, SPA navigation and tab creation. Next is PGN retrieval.

## M2 · Retrieve and validate completed games

Passed npm run verify with 50 unit tests and three Chromium tests. Independent review passed. Added coverage for unfinished claimable draws. Real archive excerpt verified including the Hikaru–Goi_Manne checkmate. Next is local engine analysis.

## M3 · Run Stockfish locally on all positions

Passed npm run verify and independent review with 63 unit and 5 Chromium tests. Real engine matched the five sanity positions. All 14 trap searches reached depth 18. The final checkmate skipped the worker. Next is the interactive review.
