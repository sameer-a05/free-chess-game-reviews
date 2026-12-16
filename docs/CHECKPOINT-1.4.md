# 1.4 checkpoint: paused again, 15 December 2026 (evening)

Work on the [1.4 plan](NEXT_SESSION.md) was paused because the owner ran low on usage. Every branch's work is committed and pushed. **Sound (M4) is merged into `main`.** The other three workstreams are on their branches, not merged. The [shared contracts](V14_CONTRACTS.md) are current.

Machine: this session ran on an **Apple M3 Mac (8 cores: 4P + 4E, 16 GB)**, not the reference Ryzen 5 5600. Mac timings are compared only with Mac timings. The Ryzen column of the 1.4.0 targets is still open until it is measured on the Ryzen.

## Done this session

- **CPU lock moved into the repository**: `scripts/heavy.mjs` (on `main`). The old `Downloads/fcr-tools` copy was only on the Windows machine and is no longer used. Usage: `node scripts/heavy.mjs "<agent: what>" -- npm run verify`, `--status` to see who holds it. The lock file is `.git/fcr-cpu.lock` in the main clone, shared by every worktree; `.git/fcr-cpu.log` records each run's wait and duration. A lock left by a dead process is removed automatically.
- **M4 Sound merged** (`1e5aed4`). The independent reviewer reproduced verify on the Mac (228 unit, 29 e2e), re-rendered all 7 sounds byte-identical from `scripts/sounds.mjs` and checked the screenshots. Contract §7 now records the sound log's `status` field. `main` after the merge: typecheck, 228 unit tests and build pass. The full e2e run on merged `main` was cancelled for the pause. The only difference from the reviewed branch is docs and `scripts/heavy.mjs`.

## Branches

| Branch | Commit | State | Next step |
|---|---|---|---|
| `v14/sound` | `b616476` | Follow-up fix on top of `main`: a jump, step back or `destroy()` cancels a waiting throttled sound (reviewer finding). Typecheck and 18 sound unit tests pass. Unverified. | Run the 2 new e2e checks and the optional practice-test hardening, `npm run verify` through the lock, reviewer confirms, merge. |
| `v14/variations` | `8a09a83` | Hover-arrow bug fixed: Escape or a second Best click hides the arrow (reviewer's blocking finding, `tests/e2e/review.spec.ts:106`). Top choices with fewer than 3 legal moves fixed. Play best and Best line fit at phone portrait and landscape, 1280×800 and 1920×1080. The code passed verify (227 unit, 29 e2e) before the WIP commit. | Re-run verify on `8a09a83` (an e2e check for a second Best click was never run). Explain why Best line and Play best wrap to a second row in `trial-coach.png` at 1280×800. `git merge origin/main`: only `DECISIONS.md` conflicts; keep one `## 1.4` header with both `### Sound` and `### Variations` subsections. Verify through the lock, reviewer confirms, merge. |
| `v14/perf` | `1250217` | **M1 done:** Mac 1.3.0 baseline, 18 runs (`docs/benchmarks/1.4-m1-baseline-mac.jsonl`), write-up in `docs/benchmarks/1.4-speed.md`. **M2 code written:** cloud eval, lane `reserve()`, idle lanes taking work from busy lanes, node-based position cap (off by default), optional comparison on the lane's own worker. 248 unit tests pass. The last verify failed 1 e2e test (trap reached depth 17 under the old time cap, which is now removed). | Re-run verify. Depth profile to pick the node cap. M2 benchmark chain (3 runs × 3 games × 2 profiles per change). Lane and hash tuning. `DECISIONS.md`. The accuracy check (needs Accuracy's suite). |
| `v14/accuracy` | `1f83305` | Builders made testable and robust; one-command fixture build (`tests/accuracy/build/all.mjs --fetch`). Verify passed at `dd296e3` (245 unit, 3 skipped until the fixture exists; 26 e2e). Grade-stability runs: depth 18 on games 40, 80, 110 and depth 22 on game 40. | Depth 22 on games 80 and 110, then `stability.mjs` over all three games. Use the result to amend contract §5 (see decisions below). Build the fixture once the owner approves the downloads. Then the 1.3.0 baseline accuracy. |

Also: `/Users/sameeralshamiri3/fcr-wt/perf-base` is a detached worktree of `aa46b78` holding the 1.3.0 build used for the Mac baseline. Keep it for M2 comparisons, or remove it with `git worktree remove`.

## Mac numbers so far (Apple M3, 8 cores, 16 GB)

1.3.0 baseline, Standard depth 18, median final time:

| Game | 6 lanes (default) | 3 lanes (4-core profile) | Start Review active (6 lanes) |
|---|---:|---:|---:|
| 40 half-moves | 19.3 s | 18.7 s | 2.1 s |
| 80 half-moves | 11.9 s | 19.0 s | 1.3 s |
| 110 half-moves | 21.2 s | 29.1 s | 3.8 s |

The slowest single position took 7.1 s. **The archive wait (2–3.5 min across 34 Chess.com games) is by far the largest wait in real use**, much larger than engine time. Early M2 runs on the 40 half-move game (one run each, not yet medians): the lane change gave 19.3 → 15.0 s; the old time cap with recheck gave 19.5 s, so it is now off; one cloud run gave 22.7 s, outside noise, which needs a re-run.

## Decisions waiting

1. **Owner: accuracy downloads.** The fixture needs two partial CC0 files from database.lichess.org, about 22 MiB in total, kept out of Git in `tests/accuracy/data/`: `lichess_db_puzzle.csv.zst` bytes 0–6291455 (6 MiB) and `standard/lichess_db_standard_rated_2024-01.pgn.zst` bytes 0–16777215 (16 MiB). `zstd` is already installed. Not approved yet.
2. **Lead: recheck margin (contract §5).** At the contract's ±2 win% around the 2/5/10 boundaries, almost every move that isn't the best counts as critical, so C5 would cost about as much as running every position at depth 22. Decide the margin from the `stability.mjs` results, then amend §5. Early data, game 40 only (small sample, warm-hash estimates against depth-18 time): 13 of 40 shown grades change between depth 18 and 22.

| Margin (win%) | Moves marked critical | d18→d22 changes caught | Extra engine time |
|---:|---:|---:|---:|
| 2 | 68% | 11 of 13 | +259% |
| 1 | 48% | 8 of 13 | +228% |
| 0.5 | 38% | 6 of 13 | +197% |
| 0 (boundaries only) | 25% | 3 of 13 | +156% |

Even margin 0 costs more than 1.5× extra engine time, because rechecking always searches both positions of a move. This works against the speed goal, so the recheck design itself may need rethinking: recheck only the position after the move, or only Mistake and worse. That rethink waits for the games 80 and 110 data.
3. **Lead: integration wiring.** In `review/main.ts`, wire `registerControl: ui.registerControl` and `flavor` into the Explorer once Performance merges (contract §1 CPU sharing isn't active until then). Play the last move's sound when a multi-move Best line is played (currently silent). Expect conflicts between perf and variations in `src/ui/review.ts` (`trialGrade`, search-depth label).

## Reviewer's non-blocking findings to carry forward

- Variations: `gradeTrial` grades trial move k≥1 without the previous trial grade when that grade isn't ready, then freezes it, so Book and Miss context is lost after fast moves. Fix: wait for the previous grade and queue older positions.
- Variations: the "Thinking… depth N" text has no UI test.
- `tests/e2e/review.spec.ts` Practice still assumes 4.Nxe5 is a Mistake at depth 18. True today; engine changes in M2/M3 could break it.
- Existing `docs/screenshots` (popup, summary, review) don't show the sound controls yet, and Mac font rendering differs from Windows. Regenerate them all once at M6.
- Nobody has listened to the sounds in a real browser yet. The M6 sample review is the first real listen.

## How to resume

1. `git fetch`. The worktrees under `/Users/sameeralshamiri3/fcr-wt/` already exist on this Mac with `npm ci` done. On another machine, recreate them: `git worktree add ../fcr-wt/<name> v14/<name>` and `npm ci` in each.
2. Restart one agent per branch with its original brief (plan sections 2–4 and the contracts) and the "Next step" above, plus the independent reviewer. Heavy commands go through `scripts/heavy.mjs`.
3. Order: merge the sound follow-up and variations first once verified, then M1 → M2 → M3, then M6, the 1.4.0 test build. Reviewer pass and push after each step.
