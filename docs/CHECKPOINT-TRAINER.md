# Opening Trainer checkpoint

Read [the plan](OPENING_TRAINER.md) and [contracts](TRAINER_CONTRACTS.md). Base main is 2df98ad. The owner chose to include the Black Caro-Kann pack at T3b. Do not touch v14 branches or publish to the store. Each row names the branch's last code commit at this push; run `git log -1 origin/<branch>` for the exact tip.

## Session 3 (2026-12-19, a Mac)

- **Machine.** This session runs on a Mac (Apple M3, 8 cores, 16 GB, about 10 GB free disk). The lead clone is `~/Desktop/free chess review` (branch trainer/main). Sibling worktrees are in `~/Desktop/free-chess-review-worktrees/trainer-<role>` (stage, shared, content, content-kid, content-caro, logic, ui, games, plus read-only review and chess). The Lichess sample download is shared at `~/Desktop/free-chess-review-worktrees/.trainer-data` and symlinked into worktrees (`.trainer-data` is in the repo's `info/exclude`).
- **Step 2 (save local work): the Windows worktrees `C:\Users\sameer\Downloads\trainer-<role>` are not on this machine**, so nothing there could be checked, committed or pushed from here. On GitHub, trainer/content-kid and trainer/content-caro are still at 402d210 (no KID or Caro work pushed) and trainer/content has no Vienna or Fantasy files. If the Windows machine is available, run `git add -A && git commit -m "WIP <role>" && git push` in trainer-content, trainer-content-kid, trainer-content-caro and trainer-ui there; the lead will merge it. Until then this session rebuilds that work from the pushed branches.
- All new worktrees here are clean at their origin tips.
- **trainer/shared merged** (effd14e). trainer/content merged the shared fixes (d4bc649); its validator still passes.
- **trainer/logic merged** after review (merged ahead of T1 content because the two share no files; T1 still merges next).
- **Sample rebuilt here** (f9e16ae on trainer/shared): same 965,643 games, 36,665 positions after the glyph fix. `sample.json` copied into trainer-content, trainer-content-kid, trainer-content-caro and trainer-chess.
- **Running now:** content author fixing Alapin findings (trainer/content); UI author merging main+logic+games then T7 polish (trainer/ui); games author merging and adding Add a line / Add this reply e2e (trainer/games).
- **Alapin chess review: CHANGES REQUESTED.** Moves and engine records are sound (all 256 owner moves at depth 20, max gap 48 cp, traps work). Five idea/plan texts are false on the board, one should-fix text and six nits (two low-data branches, three short sidelines). The content agent is fixing them on trainer/content; then the chess reviewer re-checks.

## Session 2 recovery (2026-12-18, new machine)

- **No pull requests exist** on GitHub for this repo (the API returns an empty list for open and closed PRs). The previous session's work is only on the pushed `trainer/*` branches.
- **The previous session's sibling worktrees are not on this machine.** `trainer-content`, `trainer-ui` and `trainer-shared` (Alapin PGN, compiler, validator, engine cache, Lichess sample, staged popup and board hooks) were never pushed and could not be found anywhere on this computer (searched Downloads, Documents, source, temp and Codex folders). The depth-20 Alapin engine run cannot be resumed because its cache was never pushed. This session rebuilds that work. If the old machine is still available, push its `trainer-content` worktree as `trainer/content-old` and the lead will diff it against the rebuild.
- The four v14 worktrees here are clean (nothing uncommitted or unpushed; they are only behind origin). They were left untouched.
- `trainer/logic` and `trainer/games` merged `trainer/main` (7ff8e76) cleanly and were pushed.
- New sibling worktrees: `C:\Users\sameer\Downloads\trainer-<role>` for main, shared, content, logic, ui and games, each with its own `node_modules`.

## Branches

| Branch | Last code commit | State | Next step |
|---|---|---|---|
| trainer/main | 7ff8e76 (T0) + docs | Contracts, checkpoint | Integrate trainer/shared and T1 content after verify and independent review |
| trainer/shared | 30f433d | **Merged into trainer/main (session 3).** Independent review: changes requested, fixed in 28578f2 and 30f433d, then APPROVE. Verify on staging: typecheck, 232 units, build, 29/29 e2e | Done; lead-owned shared changes go straight to new trainer/shared commits and the same review |
| trainer/content | 2c3f356 (+ checkpoint 402d210) | T1 done: build.mjs, validate.mjs (Session 2 coverage rule), 21 content tests; **Alapin pack passes offline and with depth-20 records, no exceptions: 500 positions, 256 cards, max depth 27 plies; 26 opponent positions with 200+ games all at 90.6-99.1% coverage, 32 low data, 59 no data, 126 leaves** (docs/checkpoints/trainer-content.md) | Was authoring Vienna then Fantasy when the session stopped; check the worktree for uncommitted vienna.*/fantasy.* files, commit as WIP, continue; then fix chess-review findings on Alapin |
| trainer/logic | 03c94c9 (+ checkpoint 593cf8f) | **Merged into trainer/main (session 3).** Review fixes: a line now ends where every move is switched off (owner cards before it stay), dueToday resets the streak, overlay cycle check, SetUp start FEN accepted, clearer import error, history capped at 5000 cards. 41 logic tests; staged verify typecheck, 269 units, build, 29/29 e2e | Idle; fix anything UI or games integration finds |
| trainer/ui | 63ec25e | T2 Home and Drill, T4 Learn and Play it out (limited strength via playReply, stop anytime, gradePlay review), T5 editor (alternatives, new move with engine warning, add reply, lines on/off, PGN import/export, reset); merged logic f5d2dbe and games 6f6e474; 20 trainer e2e + 50 trainer units pass on the fixture pack (see docs/checkpoints/trainer-ui.md) | T7 polish (narrow layouts, a11y, keyboard, reduced motion, edit idea text); retake screenshots with TRAINER_SCREENSHOTS=1 after Alapin is merged | Was doing T7 polish (narrow layouts, a11y, keyboard, reduced motion, edit-idea field, trainer-a11y.spec.ts); check the worktree for uncommitted work and commit as WIP |
| trainer/games | 906bb4b (+ checkpoint 6f6e474) | T6 code done: mountReport (coverage per color adds up, uncovered replies, departures, auto-due cards), matchGame, Chess.com + Lichess archives on demand, 17 unit tests, e2e trainer-games.spec.ts on the fixture pack (see docs/checkpoints/trainer-games.md) | Rerun e2e on alapin.json; e2e for Add a line / Add this reply after the T5 editor; lead wires the review link |
| trainer/content-kid | 402d210 base | KID author started (worktree trainer-content-kid, owns kid.* files) | Check worktree for uncommitted kid.pgn, commit WIP, finish the pack, merge into trainer/content |
| trainer/content-caro | 402d210 base | Black Caro-Kann author started (worktree trainer-content-caro, owns caro.* files) | Same as KID for caro.* |
| trainer/review | none (read-only, worktree trainer-review at c204244) | Was reviewing trainer/shared (diff vs trainer/main) and re-running verify; no verdict returned yet | Re-run the review of trainer/shared, then T1 candidate = shared + content |
| trainer/chess | none (read-only, worktree trainer-chess at 402d210) | Was reviewing alapin.pgn; no findings returned yet | Re-run the Alapin review (every main line and trap, 20%+ of sidelines), give findings to content |

## Sample

Sample built: 965,643 of 3,047,489 games kept, 35,314 positions (sample-meta.json on trainer/shared). Copied into trainer-content.


`node scripts/heavy.mjs "lead: sample" -- node --max-old-space-size=6144 scripts/trainer/sample.mjs` downloads the first 1,000,000,000 bytes of `lichess_db_standard_rated_2026-11.pgn.zst` to `.trainer-data/` (ignored), keeps rated blitz and rapid games with both players 1400 to 2000 (about 1 million games), and writes `scripts/trainer/sample.json` (ignored) and `scripts/trainer/sample-meta.json`. A partial download resumes. Copy `sample.json` into other worktrees; never commit it.

Use separate sibling worktrees trainer-<role>. Serialize engine work, browser tests and verification with `node scripts/heavy.mjs "agent and task" -- <command>`. Only integrate verified candidates with independent review. Release steps are in T7.

## Session 2 stopped (usage limit), exact next steps for the lead

1. In each worktree (`trainer-content`, `trainer-content-kid`, `trainer-content-caro`, `trainer-ui`), run `git status`; commit anything uncommitted as WIP on that branch and push.
2. Get the independent reviewer's verdict on trainer/shared (verify passed for the lead at fad953b: 231 units, 29 e2e). If it approves, merge trainer/shared into trainer/main.
3. T1 integration: merge trainer/content (Alapin) into a staging branch with trainer/main, add `npm run trainer:validate` to `verify` in package.json, run verify through the lock, get the chess reviewer's sign-off on Alapin and independent approval, then merge into trainer/main.
4. Then integrate logic (0e838f4), ui and games the same way. Rerun the UI and games e2e on alapin.json and retake screenshots with `TRAINER_SCREENSHOTS=1`.
5. Finish packs: Vienna and Fantasy (trainer/content), KID (trainer/content-kid) and Caro (trainer/content-caro), each with chess review. Then the review-page link (T6.2, `matchGame` from src/trainer/games), then T7 release steps.

Known: `tests/e2e/auto-review.spec.ts:103` failed once in the logic agent's verify and passed 18/18 on rerun. `heavy.mjs` runs commands through a shell, so a `|` inside an argument breaks.
