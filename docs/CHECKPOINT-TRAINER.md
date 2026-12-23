# Opening Trainer checkpoint

## 1.4.0 release (23 December 2026)

**State: released. The ZIP on test-builds was built from main at a83e268 and main is tagged v1.4.0. Later commits on main change documents only.**

What was done, in order: explanation checker and corrected texts in all five packs, chess review of every changed text (two reviewers, two rounds), cause of the flaky one-click test found and the test replaced, documents and screenshots for 1.4.0, full test on the final commit by the lead and again by the independent reviewer, merge into trainer/main and main, ZIP built from main. Results are at the top of [STATUS](../STATUS.md), reasons in [DECISIONS](../DECISIONS.md).

**Branches.** After the merge, every trainer/* branch fully contained in main is deleted from GitHub (last commit in brackets, all of them in the history of main): astra-fixes (a73166f), astra-store (d96ff36), content (c223c51), content-caro (9187414), content-fantasy (a797f31), content-kid (c023a72), docs-140 (b5199ca), finish-140 (2c939fa), flaky-140 (5781700), games (f13de41), logic (593cf8f), main (a83e268), release (a83e268), review-link (7fea6d9), shared (b9abce4), stage-s4 (a8278a6), stage-t1 (1102595), ui (b197ce5). Local copies on the Mac were left alone.

Kept:
- `trainer/stage` has one commit that is not in main, b99f87e. It is only a merge of trainer/ui dadf91c and trainer/games f13de41, and both of those are in main. It can go whenever the owner says so.
- `v14/*` hold the paused speed, accuracy and variations work, planned for 1.5.0. Not touched. `v13/*` are older than the trainer and were left alone.

**Next steps**
1. The owner tries one live Chess.com game with auto-review on and one with it off (see [the test instructions](TEST-RUN-1.4.0.md)).
2. The owner submits to the Chrome Web Store when ready, following [STORE](STORE.md). Nothing was submitted.
3. 1.5.0 starts from main with the v14 branches. Read [the 1.4 checkpoint](CHECKPOINT-1.4.md) first.

**To change a pack text:** edit the PGN in `src/trainer/repertoires/`, run `node scripts/trainer/build.mjs --pack <id>`, then `node scripts/heavy.mjs "advice" -- node scripts/trainer/advice.mjs --engine --pack <id>`, then `npm run trainer:validate`.

Everything below is history.

## Earlier candidate on trainer/release (23 December 2026)

**Candidate `50baf4974da5074a6c3934b159041fef96c38d6f`.** It contains trainer/finish-140 and the final tip of every pack branch: trainer/content c223c51 (Vienna), content-kid c023a72, content-fantasy a797f31, content-caro. The finish-140 section below is superseded: 21 of 22 wrong passages found by the later chess reviews were still in it.

Next steps:
1. Full test run and code review happen outside this session ([instructions](TEST-RUN-1.4.0.md)). Fixes arrive on trainer/astra-fixes, store material on trainer/astra-store.
2. Merge those fixes, rebuild the ZIP, put it with its SHA-256 on test-builds, replace `@SHA256@` in docs/DOTS.md, retake the trainer screenshots, update the 1.3.0 references in docs/STORE.md.
3. Merge trainer/release into trainer/main and main only after the test run passes. No store submission, no change to v14 branches.

## Resume on trainer/finish-140 (22 December 2026)

**Use code commit `b5e70995f9c1fd3cc7e8ae367809dbf507dd832c` or the documentation checkpoint on top of it.** The older trainer/release tip 2a2bb4c contains only Alapin. The integration branch is the only place with all five packs and the latest corrections. No change to main, trainer/main, trainer/release, test-builds, or the store.

| Source on GitHub | Included tip | Cards | Chess review |
|---|---|---:|---|
| trainer/release (Alapin) | 2a2bb4c | 275 | Previously approved |
| trainer/content (Vienna) | 4b6ad60 | 466 | Approved after 10 corrected lines, 278 routes replayed |
| trainer/content-fantasy | bbcd66c | 271 | Approved after 9 corrected lines, 183 routes replayed, both 4.f3 exceptions accepted |
| trainer/content-kid | d20dae6 | 340 | Approved after 9 lesson edits and a header fix, 690 routes replayed |
| trainer/content-caro (Black) | ddd10b9 | 319 | Approved after 16 corrected lines and rebuilding the stale JSON from PGN, 355 routes replayed |

The earlier per-author files below are historical. All four chess reviews are complete. Type checking, all 319 unit tests and all five pack validations passed on the combined code. Depth-20 results are from the committed engine records. An extra heuristic scan of follow-up suggestions in prose mixes possible moves with later moves and warnings. Check any flags on the actual board before changing advice. Local scratch files in the parent of finish140 are tactics140.py, advice140.jsonl and show140.py. They are optional and predate the final text corrections.

1. Lead and independent software reviewer should follow [the full run](TEST-RUN-1.4.0.md) in a fresh checkout. Confirm each of the five drill tests actually runs. The earlier Alapin-only result does not qualify. If the large tree slows the accessibility test, check every label in one browser evaluation.
2. After a passing staged run and software review, integrate the verified candidate into trainer/release and trainer/main. Recheck remote tips first. Repeat verify before advancing main.
3. Finish T7 with the tested ZIP, checksum, screenshots and current installation instructions. Replace the DOTS checksum placeholder and obsolete store kit references. Do not submit to the store or change v14 branches.

## Earlier checkpoint

Read [the plan](OPENING_TRAINER.md) and [contracts](TRAINER_CONTRACTS.md). Base main is 2df98ad. The owner chose to include the Black Caro-Kann pack at T3b. Do not touch v14 branches or publish to the store. Each row names the branch's last code commit at this push; run `git log -1 origin/<branch>` for the exact tip.

## Session 4 (2026-12-22, the same Mac)

Session 3 ended at a usage limit with everything pushed except one Caro file, now saved as a3c8587. Nothing was lost.

**How packs are drafted now.** `scripts/trainer/draft.mjs` (on trainer/content) turns a short spec, `scripts/trainer/drafts/<id>.spec`, into the full move tree with engine-sound choices, prints fact sheets, and merges the written texts. The author brief is `docs/checkpoints/pack-brief.md` on every content branch. Evaluations are cached in the clone's git directory (`fcr-trainer-draft-<id>.json`) and shared by all worktrees.

| Branch | State | Exact next step |
|---|---|---|
| trainer/stage-s4 (a8278a6) | **Merged into trainer/main.** T6.2 review-page link, report polish, privacy/store/README texts, `trainer-packs.spec.ts` (one full drill per bundled pack), `EXTENSION_DIR` to run e2e on an extracted ZIP. Approved by the independent reviewer; verify 315 units, 68 e2e | Reuse this worktree (trainer-stage-t1) to stage each finished pack |
| trainer/content | **Vienna**: tree done (392 positions, 196 cards), author judging moves, then depth-20 check and texts | Follow the brief from step 1; progress in `docs/checkpoints/trainer-content-vienna.md` |
| trainer/content-kid | **King's Indian**: tree done (580 positions, 290 cards), same stage | As above, `trainer-content-kid.md` |
| trainer/content-caro | **Caro-Kann**: tree done (470 positions, 235 cards), same stage | As above, `trainer-content-caro.md` |
| trainer/content-fantasy | **Fantasy**: spec tuned, tree being evaluated | As above, `trainer-content-fantasy.md` |

After each pack: separate read-only chess review (every main line and trap, at least 20% of sidelines), fixes, merge into trainer/content, staged verify, merge into trainer/main. Then the T7 release: version 1.4.0, `npm run zip`, one full drill on the extracted build, test-builds, TESTING, DOTS, STORE, STATUS, and trainer/main into main.

Keep the Mac awake during long runs (`caffeinate -ims`): the last session's verify "failed" only because the laptop slept in the middle of three browser tests.

## Session 3 (2026-12-19, a Mac)

- **Machine.** This session runs on a Mac (Apple M3, 8 cores, 16 GB, about 10 GB free disk). The lead clone is `~/Desktop/free chess review` (branch trainer/main). Sibling worktrees are in `~/Desktop/free-chess-review-worktrees/trainer-<role>` (stage, shared, content, content-kid, content-caro, logic, ui, games, plus read-only review and chess). The Lichess sample download is shared at `~/Desktop/free-chess-review-worktrees/.trainer-data` and symlinked into worktrees (`.trainer-data` is in the repo's `info/exclude`).
- **Step 2 (save local work): the Windows worktrees `C:\Users\sameer\Downloads\trainer-<role>` are not on this machine**, so nothing there could be checked, committed or pushed from here. On GitHub, trainer/content-kid and trainer/content-caro are still at 402d210 (no KID or Caro work pushed) and trainer/content has no Vienna or Fantasy files. If the Windows machine is available, run `git add -A && git commit -m "WIP <role>" && git push` in trainer-content, trainer-content-kid, trainer-content-caro and trainer-ui there; the lead will merge it. Until then this session rebuilds that work from the pushed branches.
- All new worktrees here are clean at their origin tips.
- **trainer/shared merged** (effd14e). trainer/content merged the shared fixes (d4bc649); its validator still passes.
- **trainer/logic merged** after review (merged ahead of T1 content because the two share no files; T1 still merges next).
- **Sample rebuilt here** (f9e16ae on trainer/shared): same 965,643 games, 36,665 positions after the glyph fix. `sample.json` copied into trainer-content, trainer-content-kid, trainer-content-caro and trainer-chess.
- **iCloud:** this Mac syncs the Desktop to iCloud Drive. The worktrees folder is therefore `~/Desktop/free-chess-review-worktrees.nosync` (iCloud skips `.nosync`), with a symlink `~/Desktop/free-chess-review-worktrees` so every path in this file still works. The lead clone `~/Desktop/free chess review` stays where the owner asked.
- **T6.2 review-page link** on `trainer/review-link` (7fea6d9): `src/trainer/review-link.ts` loaded lazily by the review page, one call in review/main.ts, a style block, e2e `tests/e2e/review-trainer-link.spec.ts`. In independent review.
- **Report polish** on trainer/ui: 30f20c4 (games files: report spacing, disabled Check recent games with a hint) and b197ce5 (UI: disabled primary buttons look disabled, e2e). Next: independent review, then merge.
- **Pack brief** for all authors (ownership, pipeline, push cadence, content rules): kept in the lead's scratchpad; its rules are the plan's section 3-4 plus: push every ~40 positions or 20 minutes, verify every sentence on the board with chess.js, engine runs only through the lock.
- **Usage limit** stopped every agent once (about 16:30-20:20). The content WIP was committed (b2a592f); the other authors had nothing uncommitted. All four were resumed.
- **Preview published:** `free-chess-review-trainer-preview-alapin.zip` on test-builds (dcacfd1), SHA-256 d96d7aef…2484, built from trainer/main 44f35b0; full Drill, Learn, Play it out and report checked on the extracted ZIP; manifest at the root, permissions unchanged.
- **Validator hardening merged** (ce16cda): Scope limited to its path, missing popularity fails, realpath CLI checks, cross-pack owner-move agreement, engine name check.
- **T1 merged** (b08c152): Alapin pack + pipeline, `trainer:validate` in `verify`; staged verify 308 units + validator + 63/63 e2e with Alapin in the build; trainer screenshots retaken on Alapin.
- **trainer/ui and trainer/games merged** (5d87e3c) after independent review (one should-fix in games, two UI nits, fixed) and staged verify (287 units, 63/63 e2e).
- **Earlier:** content author fixing Alapin findings (trainer/content); UI author merging main+logic+games then T7 polish (trainer/ui); games author merging and adding Add a line / Add this reply e2e (trainer/games).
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
| trainer/content | b2a592f (WIP) | T1 merged (b08c152); validator hardening 7a919d5 merged (ce16cda). **Now:** pipeline owner adds `[Exclude "e2e4"]` for Black packs (WIP b2a592f, stopped at a usage limit and resumed), then authors **Vienna** (vienna.*) | Finish and push the Exclude commit (lead then tells the KID author to merge trainer/content); then Vienna per the pack brief; then chess review; lead merges into trainer/main |
| trainer/logic | 03c94c9 (+ checkpoint 593cf8f) | **Merged into trainer/main (session 3).** Review fixes: a line now ends where every move is switched off (owner cards before it stay), dueToday resets the streak, overlay cycle check, SetUp start FEN accepted, clearer import error, history capped at 5000 cards. 41 logic tests; staged verify typecheck, 269 units, build, 29/29 e2e | Idle; fix anything UI or games integration finds |
| trainer/ui | dadf91c | **Merged into trainer/main (session 3).** T2 Home/Drill, T4 Learn/Play it out, T5 editor, T7 polish (narrow layouts 390/768, live regions, labels, focus after route change, dialog focus trap, keyboard incl. a Type-a-move box, reduced motion, edit idea text), empty states when every line is off; 31 trainer e2e incl. trainer-a11y.spec.ts | Retake screenshots with TRAINER_SCREENSHOTS=1 on the Alapin build (lead, after T1) |
| trainer/games | f13de41 | **Merged into trainer/main (session 3).** mountReport, matchGame, archives, suggestions; e2e for Add this reply and Add a line (proven with alapin.json too); review fix: Add a line stops when Home is left; snapshot under a Web Lock | Lead wires the review-page link (T6.2) with matchGame |
| trainer/content-kid | 7a919d5 base | KID author (worktree trainer-content-kid, owns kid.*) started session 3; nothing committed before the usage-limit stop | Author kid.pgn per the brief; merge origin/trainer/content once Exclude lands and add `[Exclude "e2e4"]`; then chess review; merge into trainer/content |
| trainer/content-caro | 7a919d5 base | Black Caro-Kann author (worktree trainer-content-caro, owns caro.*, `[Scope "e2e4"]`) started session 3; nothing committed before the usage-limit stop | Author caro.pgn per the brief; chess review; merge into trainer/content |
| trainer/content-fantasy | 7a919d5 base | **New in session 3:** Fantasy author (worktree trainer-content-fantasy, owns fantasy.*, `[Scope "e2e4 c7c6"]`) so Vienna and Fantasy are written in parallel without sharing a worktree | Author fantasy.pgn per the brief; chess review; merge into trainer/content |
| trainer/review | none (read-only) | Worktrees trainer-review (UI/logic/shared reviews) and trainer-review-t1 (content pipeline). Verdicts this session: shared APPROVE, logic APPROVE, ui+games APPROVE, T1 APPROVE, hardening APPROVE (each after fixes) | Review each finished pack's staged merge |
| trainer/chess | none (read-only, worktree trainer-chess) | Alapin: two rounds, SIGN-OFF | Review Vienna, Fantasy, KID and Caro as each is finished (every main line and trap, 20%+ of sidelines) |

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
