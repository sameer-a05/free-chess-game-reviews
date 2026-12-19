# Opening Trainer checkpoint

Read [the plan](OPENING_TRAINER.md) and [contracts](TRAINER_CONTRACTS.md). Base main is 2df98ad. The owner chose to include the Black Caro-Kann pack at T3b. Do not touch v14 branches or publish to the store. Each row names the branch's last code commit at this push; run `git log -1 origin/<branch>` for the exact tip.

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
| trainer/shared | c204244 | Verify passed at fad953b (typecheck, 231 units, build, 29 e2e). Independent reviewer is reproducing. Lead hooks: `scripts/trainer/sample.mjs` (1 GB Lichess sample), `scripts/trainer/engine.mjs` (parallel depth-20 cache), `board.hint()`, optional `Engine` strength, `src/trainer/play.ts`, popup `#trainer`, fair-play unit test. Typecheck and fair-play test pass | Full verify through the lock, independent review, merge into trainer/main |
| trainer/content | cc96c6e (merged shared) | Rebuild from zero | Alapin PGN, compiler, validator, engine cache, coverage report |
| trainer/logic | 0e838f4 (+ checkpoints a1e5f99) | Full contract API: graph, weighted picks, SM-2 scheduler, history, dueToday, overlays/editor, RAV PGN import/export; 34 trainer unit tests; verify: typecheck, 262 units and build pass, e2e 28/29 with auto-review.spec.ts:103 flaky (passed 18/18 on rerun) (see docs/checkpoints/trainer-logic.md) | Idle until integration review findings |
| trainer/ui | 63ec25e | T2 Home and Drill, T4 Learn and Play it out (limited strength via playReply, stop anytime, gradePlay review), T5 editor (alternatives, new move with engine warning, add reply, lines on/off, PGN import/export, reset); merged logic f5d2dbe and games 6f6e474; 20 trainer e2e + 50 trainer units pass on the fixture pack (see docs/checkpoints/trainer-ui.md) | T7 polish (narrow layouts, a11y, keyboard, reduced motion, edit idea text); retake screenshots with TRAINER_SCREENSHOTS=1 after Alapin is merged |
| trainer/games | 906bb4b (+ checkpoint 6f6e474) | T6 code done: mountReport (coverage per color adds up, uncovered replies, departures, auto-due cards), matchGame, Chess.com + Lichess archives on demand, 17 unit tests, e2e trainer-games.spec.ts on the fixture pack (see docs/checkpoints/trainer-games.md) | Rerun e2e on alapin.json; e2e for Add a line / Add this reply after the T5 editor; lead wires the review link |
| trainer/review | none (read-only) | Not started this session | Reproduce each milestone candidate |
| trainer/chess | none (read-only) | Not started this session | Review the Alapin pack when the validator passes |

## Sample

Sample built: 965,643 of 3,047,489 games kept, 35,314 positions (sample-meta.json on trainer/shared). Copied into trainer-content.


`node scripts/heavy.mjs "lead: sample" -- node --max-old-space-size=6144 scripts/trainer/sample.mjs` downloads the first 1,000,000,000 bytes of `lichess_db_standard_rated_2026-11.pgn.zst` to `.trainer-data/` (ignored), keeps rated blitz and rapid games with both players 1400 to 2000 (about 1 million games), and writes `scripts/trainer/sample.json` (ignored) and `scripts/trainer/sample-meta.json`. A partial download resumes. Copy `sample.json` into other worktrees; never commit it.

Use separate sibling worktrees trainer-<role>. Serialize engine work, browser tests and verification with `node scripts/heavy.mjs "agent and task" -- <command>`. Only integrate verified candidates with independent review. Release steps are in T7.
