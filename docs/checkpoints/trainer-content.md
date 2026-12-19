# trainer/content checkpoint

Owner: content agent. Worktree `C:\Users\sameer\Downloads\trainer-content`, branch `trainer/content`. The lead folds this note into `docs/CHECKPOINT-TRAINER.md`. Last code commit: 2c3f356.

## State (T1)

- **Done**
  - Compiler `scripts/trainer/build.mjs` (PGN convention documented at the top: `[PackId]`, `[PackName]`, `[PackColor]`, `[Scope]`, idea comments after owner moves, `{Plan: ...}`, `[%tag main|sideline|trap]`, `[%inactive]`). Deterministic, one node per line, LF only (`src/trainer/repertoires/.gitattributes`).
  - Validator `scripts/trainer/validate.mjs`: offline by default (committed files only), `--refresh` (popularity from `scripts/trainer/sample.json`, then rebuilds the JSON), `--engine` (fills depth-20 records through `engine.mjs` and prunes records for moves no longer in the pack; run through the lock), `--pack <id>`, `--verbose`. Checks legality, engine records (fail closed, stale exceptions fail), the Session 2 coverage rule, one active owner move, main-line continuity (a main line always ends at a plan), ideas and plans, and that the committed JSON equals the PGN build.
  - Unit tests `tests/trainer/content.test.ts` (21 tests).
  - Alapin pack `src/trainer/repertoires/alapin.{pgn,json,popularity.json,engine.json}`: passes offline and with fresh depth-20 records, no exceptions.
- **Half-finished**: nothing. Waiting for the chess reviewer's findings on the Alapin pack.
- **Next step**: fix the chess reviewer's findings (edit `alapin.pgn`, `node scripts/trainer/build.mjs --pack alapin`, `node scripts/trainer/validate.mjs --pack alapin --refresh`, then the engine run below), then T3 packs (vienna, fantasy, kid) and T3b (caro) with the same pipeline.

Engine run: `node scripts/heavy.mjs "content: alapin engine" -- node scripts/trainer/validate.mjs --pack alapin --engine` (about 4 minutes for 256 moves from empty, seconds when cached).

## Alapin numbers

- 500 positions, 256 cards (= 256 owner moves, no stored alternatives), max depth 27 plies.
- Sample: 965,643 games (sample-meta.json); 1.e4 c5 2.c3 = 7,507 games.
- Coverage: 117 expanded opponent positions. 26 have at least 200 games and all pass (lowest 90.6%, after 2...Nc6 3.d4 e6 4.Nf3; highest 99.1%). 32 low data (every reply with at least 5% included), 59 no data, 126 leaves (none with 200 or more games).
- Main lines (tag main), one per Black second move: 2...d5 (14 moves, IQP), 2...Nf6 (13), 2...e6 French Advance (11), 2...d6 (13), 2...Nc6 via 4...d5 exd5 (12), 2...e5 (10), 2...g6 (transposes to the 2...d6 main line).
- Traps tagged: 2...Nc6 3.d4 cxd4 4.cxd4 g6 5.d5 Ne5 6.f4; the 2...d6 main line 11...Nb4 12.a3.
