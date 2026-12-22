# trainer/content checkpoint

Owner: content agent. Worktree `~/Desktop/free-chess-review-worktrees/trainer-content` (was `C:\Users\sameer\Downloads\trainer-content`), branch `trainer/content`. The lead folds this note into `docs/CHECKPOINT-TRAINER.md`. Last code commit: see git log (plan fix after f080355).

## State (T1)

- **Done**
  - Compiler `scripts/trainer/build.mjs` (PGN convention documented at the top: `[PackId]`, `[PackName]`, `[PackColor]`, `[Scope]`, idea comments after owner moves, `{Plan: ...}`, `[%tag main|sideline|trap]`, `[%inactive]`). Deterministic, one node per line, LF only (`src/trainer/repertoires/.gitattributes`).
  - Validator `scripts/trainer/validate.mjs`: offline by default (committed files only), `--refresh` (popularity from `scripts/trainer/sample.json`, then rebuilds the JSON), `--engine` (fills depth-20 records through `engine.mjs` and prunes records for moves no longer in the pack; run through the lock), `--pack <id>`, `--verbose`. Checks legality, engine records (fail closed, stale exceptions fail), the Session 2 coverage rule, one active owner move, main-line continuity (a main line always ends at a plan), ideas and plans, and that the committed JSON equals the PGN build.
  - Validator hardening from the independent T1 review (S1-S4, N1-N3, N5): the Scope exempts only its own path and the pack must play exactly the Scope there (active owner move, only opponent reply), the Scope is printed in the report header; a missing `<id>.popularity.json` fails, and so does a first opponent position after the Scope with no sample data; run-as-script detection compares `realpathSync.native` paths (symlinks, Windows drive case); cross-pack check: packs of the same color must agree on the active move at every shared owner position (also run with `--pack`, reporting conflicts that involve that pack); engine records must carry `ENGINE_NAME` from engine.mjs and a string `best`; `--pack` without an id or with an unknown id exits 2 with a message (build.mjs too); build.d.mts declares `boardOf` and `turnOf(): Color`.
  - Unit tests: `tests/trainer/content.test.ts` 27 tests (strongest tag on merged moves, inactive only if every path says so, conflicting plans, Scope limited to its path, missing popularity, cross-pack conflict); `npx vitest run tests/trainer` 86 tests in 9 files, all pass; `tsc --noEmit` clean.
  - Alapin pack `src/trainer/repertoires/alapin.{pgn,json,popularity.json,engine.json}`: chess reviewer findings 1-12 fixed (b101f9b text fixes, f080355 coverage/depth), popularity refreshed from the rebuilt sample (merge of trainer/shared f9e16ae), passes offline and with fresh depth-20 records, no exceptions.
- **Half-finished**: nothing. Chess reviewer signed off on 8c802c7 with one plan should-fix (4...Qa5 5.Be3), now done.
- **Next step**: lead stages trainer/content (Alapin) with trainer/main; then T3 packs (vienna, fantasy) with the same pipeline.

Engine run: `node scripts/heavy.mjs "content: alapin engine" -- node scripts/trainer/validate.mjs --pack alapin --engine` (about 4 minutes for 256 moves from empty, seconds when cached).

## Alapin numbers

- 537 positions, 275 cards (= 275 owner moves, no stored alternatives), max depth 27 plies.
- Sample: 965,643 games, 36,665 positions (rebuilt with glyph stripping); 1.e4 c5 2.c3 = 7,507 games.
- Coverage: 122 expanded opponent positions. 26 have at least 200 games and all pass (lowest 90.5%, after 2...Nc6 3.d4 e6 4.Nf3). 33 low data (every reply with at least 5% included), 63 no data, 139 leaves (none with 200 or more games).
- The rebuilt sample changed one status: 2...e6 3.d4 cxd4 4.cxd4 Nf6 5.Nc3 (32 games) needed ...Nc6 (12.5%) and ...d6 (6.3%); both added (5...Nc6 6.d5; 5...d6 transposes to the 2...d6 lines).
- Main lines (tag main), one per Black second move: 2...d5 (14 moves, IQP), 2...Nf6 (13), 2...e6 French Advance (11), 2...d6 (13), 2...Nc6 via 4...d5 exd5 (12), 2...e5 (10), 2...g6 (transposes to the 2...d6 main line).
- Traps tagged: 2...Nc6 3.d4 cxd4 4.cxd4 g6 5.d5 Ne5 6.f4; the 2...d6 main line 11...Nb4 12.a3; 7...Bxf3 8.Bxf3 Qxd4 9.Bxc6+ (2...d5 / 2...Nc6 IQP lines).

## Task A done: [Exclude] header (commit d94b55c, completes WIP b2a592f)

- `[Exclude "e2e4"]` (space-separated UCI): at the first opponent position after the Scope only, the listed replies leave the coverage denominator and must not be in the pack (error if they are); the report header prints `exclude:` next to the Scope; the after-Scope data check uses the remaining replies. Documented in the build.mjs PGN convention and the validate.mjs header. Tests: 4 new in `tests/trainer/content.test.ts` (31 there; 90 in `tests/trainer`, all pass); tsc clean; Alapin unchanged and passing.
- KID author: `git merge origin/trainer/content` to get it, then use `[Exclude "e2e4"]` with no Scope (the start position is the first opponent position).
- Next for this agent: task B, the Vienna pack (`src/trainer/repertoires/vienna.*`, checkpoint `docs/checkpoints/trainer-content-vienna.md`).

## Near-limit owner moves (40-50 cp behind the engine's best at depth 20)

- 2...d5 3.exd5 Qxd5 4.d4 Nc6 5.Nf3 Bg4 6.Be2 e6 7.O-O: 48 cp (best h3).
- 2...d5 3.exd5 Qxd5 4.d4 Nc6 5.Nf3 Bg4 6.Be2 O-O-O 7.Be3: 46 cp (best h3).
- 2...Nc6 3.d4 e6 4.Nf3: 45 cp (best d5).
- 2...d5 3.exd5 Qxd5 4.d4 Nc6 5.Nf3 Bg4 6.Be2 Nf6 7.O-O: 44 cp (best dxc5).

## Chess review fixes (Session 3)

- 4...g6 5.Nf3 Bg7: 6.dxc5 replaced by 6.Be2 (depth 20: 21 cp behind Na3); the position after 6.Be2 has no sample data, so it stays a leaf.
- 8.Bxf3 (after 7...Bxf3): idea says the bishop hits the queen and ...Qxd4 runs into Bxc6+; new trap line. The reviewer's suggested plan said Bxc6+ "opens the d-file"; the d-file was already open, Bxc6+ removes the knight that guards d4, so the wording was corrected.
- 7.Be3 plan (after 6...O-O-O): the c-file does not open after dxc5 (White's c3 pawn stays); the plan now says b4 and b5 can open the b- and c-files toward the king.
- Text fixes for 12.b4 / 13.Bxc4 plan (Qa4 hits a6, verified), 5.Bxd7+, 5.dxe5, 7.d5 (2...Nc6 ...6...a6), 10.Bb5+, 13.Bc5, 7.dxc5.
- New: 2...Nf6 3.e5 Nd5 4.d4 d6 5.Nf3 (...Nc6 6.Bc4, ...cxd4 6.cxd4, ...dxe5 6.dxe5, ...e6 transposes, ...Bg4 6.Qb3); 7...e6 transposition in the 2...Nf6 main line; one more move after 2...e6 3.d4 a6 4.Bd3 (...d5, ...cxd4, ...Nc6, ...Nf6), 2...d6 3.d4 Nf6 4.Bd3 (...cxd4, ...e6, ...g6, ...b6: every reply in the 11-game sample) and 2...g6 3.d4 Bg7 4.dxc5 (...Qa5, ...Qc7, ...Na6, ...Nf6). After the chess reviewer's sign-off, the 4...Qa5 5.Be3 plan now leads with e5 against ...Nf6 (...Nd5 and ...Ng4 drop the knight to the queen on d1; checked with chess.js). Positions with no sample data were filled by engine judgment.
