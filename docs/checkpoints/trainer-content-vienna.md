# trainer/content: Vienna pack checkpoint

Owner: content agent (Vienna author). Worktree `~/Desktop/free-chess-review-worktrees/trainer-content`, branch `trainer/content`. Files: `src/trainer/repertoires/vienna.*` and this note.

## State

- **Done**: system choices (below), sample survey and first engine survey.
- **Half-finished**: drafting `vienna.pgn`. Until it passes the validator the draft is committed as `src/trainer/repertoires/vienna.pgn.draft` (not picked up by the build or the validator, so trainer/content stays green).
- **Next step**: finish the draft, rename to `vienna.pgn`, `node scripts/trainer/build.mjs --pack vienna`, `node scripts/trainer/validate.mjs --pack vienna --refresh`, engine run `node scripts/heavy.mjs "vienna author: engine" -- node scripts/trainer/validate.mjs --pack vienna --engine`, fix findings.

## System choices (depth-20 Stockfish, cp for White; sample = Lichess Nov 2026 1400-2000)

- 1.e4 e5 2.Nc3 (16,683 games). Black's replies covered: 2...Nc6 (39.6%), 2...Nf6 (26.4%), 2...d6 (12.1%), 2...Bc5 (9.6%), 2...Bb4 (3.9%), 2...c6 (3.5%) = 95.1%.
- vs 2...Nf6: 3.f4, the Vienna Gambit (-13 vs 3.Nf3 +11, inside the 50 cp limit). 3...d5 4.fxe5 Nxe4 5.Nf3 (best, -14; 5.Qf3 -18, 5.d3 -54); 3...exf4 4.e5 (+57); 3...d6 4.Nf3 (+29); 3...Nc6 4.fxe5 Nxe5 5.d4 (+169); 3...Bb4 4.fxe5 (+406).
- vs 2...Nc6: 3.Bc4 (+6 vs 3.Nf3 +10). 3...Nf6 4.d3 (+13); 3...Bc5 4.d3 (+11; transposes to 3...Nf6 4.d3 Bc5 after ...Nf6).
- vs 2...d6: 3.d4 (engine best, +43, and only 111 sample games after it).
- vs 2...Bc5: 3.Nf3 (best, +22; 3.Qg4 is -42).
- vs 2...Bb4: 3.Nf3 (best, +38).
- vs 2...c6: 3.d4 (best, +61).
