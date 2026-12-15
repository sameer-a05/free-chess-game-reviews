# 1.4 checkpoint: paused 15 December 2026

Work on the [1.4 plan](NEXT_SESSION.md) was paused because the owner shut the machine down. Nothing is lost: every workstream's work in progress is committed and pushed to its own branch. **None of it is verified, reviewed or merged.** `main` still has the 1.3.0 code, plus the plan and the [shared contracts](V14_CONTRACTS.md).

## Branches

| Branch | Commit | Workstream | State when paused |
|---|---|---|---|
| `v14/perf` | `59984bb` | Performance (M1 timing, M2 speed) | Benchmark script extended (stage breakdown, slowest position, 4-core profile). **1.3.0 baseline captured**: 18 runs in `docs/benchmarks/1.4-m1-baseline.jsonl` (3 games × 3 runs × reference and 4-core profiles). Archive-delay and depth-profile scripts. `cloud-eval.ts`, per-position budget and lane control (`reserve`) were in progress. The agent was writing the cloud-eval module. |
| `v14/accuracy` | `45b341c` | Accuracy (M1 suite, M3 prep) | Builders for puzzles (Lichess CC0), game positions and tablebase endgames, the harness (`run.mjs`), stability, cloud-coverage and Lite-vs-full match tools, and `src/lib/recheck.ts` with tests. **The fixture of about 150 positions isn't assembled or committed yet.** Full-engine reference answers for quiet positions were being computed. Downloaded source data lived outside the repo and may need fetching again. |
| `v14/sound` | `3a5513e` | Sound (M4) | Original synthesized sounds (`scripts/sounds.mjs` → `public/sounds/*.wav`), classifier `sound-events.ts`, Web Audio player `sound.ts` with throttle and `__fcrSounds` log, mute and volume in the review header and popup, unit and e2e tests. Final verify run still pending. |
| `v14/variations` | `b914249` | Variations (M5) | Trial grades and badges, "Best here" with Play best, best line, top choices (`top-lines.ts`), staleness guards, updated e2e, screenshots. A mobile layout tweak for Play best and Best line was mid-edit. |

## How to resume

1. `git fetch` and recreate the worktrees: `git worktree add ../fcr-wt/<name> v14/<name>` for perf, accuracy, sound and variations, then `npm ci` in each.
2. Restart one agent per branch with its original brief (plan sections 2–4 and the contracts). Each first runs `npm run verify` on its branch and finishes its open item above.
3. CPU-heavy commands (e2e, verify, benchmarks, accuracy runs) still go through the shared CPU lock, so timings stay clean: `node scripts/heavy.mjs "<agent: what>" -- npm run verify`. The lock is now in the repository (`scripts/heavy.mjs`, on `main`). Its lock file is `.git/fcr-cpu.lock` in the main clone, shared by every worktree. A lock whose owner process is gone is removed automatically. `node scripts/heavy.mjs --status` shows who holds it, and `.git/fcr-cpu.log` records each run's wait and duration. Branches that predate the tool can run it from the main clone's path. The old `Downloads/fcr-tools` copy stayed on the Windows machine and is no longer used.
4. Merge in milestone order (M1 → M2 → M3, with M4 and M5 whenever they're ready), with an independent reviewer pass and a push after each. M6 is the 1.4.0 test build.

## Resumed 15 December 2026 on a different machine

Work resumed on an Apple M3 Mac (8 cores: 4 performance + 4 efficiency, 16 GB), not the reference Ryzen 5 5600. Timings from the two machines are never mixed. The 1.3.0 baseline is captured again on the Mac, and every timing table names its machine. The reference-machine column of the 1.4.0 targets stays open until it is measured on the Ryzen.
