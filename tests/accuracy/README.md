# Accuracy suite

About 155 chess positions with known answers, used to compare engine setups (plan section 4.5). The fixture is `suite.json`. The engine runs are **not** part of `npm test`: `tests/accuracy-suite.test.ts` checks that the fixture is well formed and legal (it skips, with a message, until the fixture is built), and `tests/accuracy-build.test.ts` tests the build rules on small made-up samples.

## What is in it

| Category | Count | Known answer | Source and license |
| --- | ---: | --- | --- |
| `tactic` | 80 | The puzzle's first solution move. For a one-move mate puzzle, any checkmating move (Lichess accepts those too). | [Lichess puzzle database](https://database.lichess.org/#puzzles), CC0. 10 puzzles in each 250-point rating band from 800 to 2799, rating deviation at most 90, popularity at least 80, at least 500 plays, at most 3 mate puzzles per band. Taken in file order from the first 6 MiB of `lichess_db_puzzle.csv.zst` (the file of 1 December 2026). |
| `quiet` | 35 | **What full Stockfish 19 plays at depth 26**, not an independent truth. | Positions from rated Lichess games (January 2024 [standard database](https://database.lichess.org/#standard_games), CC0, first 16 MiB), both players rated 1800+, base time at least 3 minutes, games of 70+ plies, one position per game between plies 27 and 56, not in check, last move not a capture, 16+ pieces. Reference: stockfish.js 19.0.2 full build (network `nn-1a298aa575a0`), MultiPV 2; threads, hash and machine are recorded per position in `reference`. Kept only if the best move is a quiet move (no capture, check or promotion), the eval is within ±2.5 pawns, the best move leads the second by at least 40 centipawns, and it did not change over the last three depths. |
| `endgame` | 40 | Every move that keeps the best tablebase outcome (win or draw) for the side to move. Any one of them counts. | Positions from the same Lichess games sample (both players 1200+), shortly after the game first reached 7 pieces or fewer, no castling rights. Answers from the public [Lichess tablebase API](https://tablebase.lichess.ovh) (Syzygy). Kept only if the best outcome is a win or a draw (not a cursed win or blessed loss), and at most a third of the legal moves keep it. At most 60% wins and 60% draws. |

The selection rules live in `build/select.mjs`. Puzzle FENs are the position *before* the opponent's move. The suite stores the position after it (the one the solver faces) as `fen`, and the opponent's move as `prev` (`prev.fen` + `prev.uci`), which the recheck simulation uses. Game positions also store the move actually played next (`next`).

Because the quiet answers come from the full engine, any comparison of the full engine against Lite on the `quiet` category is biased toward the full engine. The tactics and tablebase endgames are independent of every engine tested.

## How the engine runs work

`run.mjs` runs the same Stockfish.js 19.0.2 single-threaded WASM files the extension bundles (`node_modules/stockfish/bin/stockfish-19-lite-single.*`, and `stockfish-19-single.*` for the full engine) in **Node**, one child process speaking UCI, one position at a time, with the extension's primary-search settings: one line, 32 MB hash, `ucinewgame` before each position. It is not the browser, so absolute times can differ a little from Chrome's.

`grades.mjs` runs the extension's real `analyze()` from `src/lib/analysis.ts` (loaded with jiti, with a Worker stand-in that runs each engine as a Node child process) on the three benchmark games with one lane, and saves every position. `stability.mjs` grades them with the real `annotate()` from `src/lib/types.ts`, takes "every position at the deep depth" as the reference, and simulates recheck policies with the real `criticalMove()` from `src/lib/recheck.ts` (and checks its loop against `planRechecks()`): critical moves, positions rechecked, grade changes caught and missed, new differences from mixing depths, and extra engine time (cold deep searches as an upper bound, deep minus preset as the warm-hash estimate).

Every result line records the machine it ran on (CPU model, cores, memory, OS, Node; override with `FCR_MACHINE`). Timings from different machines are never compared (contracts section 8): the Apple M3 Mac (8 cores, 16 GB) and the reference Ryzen 5 5600 each get their own column.

Everything CPU-heavy goes through the shared CPU lock, `scripts/heavy.mjs`, from the repository root. (On a branch that predates it, use the main clone's copy: `node <main clone>/scripts/heavy.mjs ...`.)

```sh
node scripts/heavy.mjs "accuracy: lite d18" -- node tests/accuracy/run.mjs --setup lite-d18 --engine lite --depth 18
node scripts/heavy.mjs "accuracy: lite d22" -- node tests/accuracy/run.mjs --setup lite-d22 --engine lite --depth 22
node tests/accuracy/summarize.mjs docs/benchmarks/accuracy-lite-d18.jsonl docs/benchmarks/accuracy-lite-d22.jsonl
# one lock acquisition per game and depth (40, 80, 110; 18 and 22), so queued runs can get in between
node scripts/heavy.mjs "accuracy: grades d18 40" -- node tests/accuracy/grades.mjs 18 docs/benchmarks/accuracy-grades-d18-m3-mac.jsonl 40
node tests/accuracy/stability.mjs docs/benchmarks/accuracy-grades-d18-m3-mac.jsonl docs/benchmarks/accuracy-grades-d22-m3-mac.jsonl --json docs/benchmarks/accuracy-stability-m3-mac.json
node tests/accuracy/cloud.mjs                # network only, about 1 request per second
```

`run.mjs --max-seconds N` stops early and a rerun resumes, so long runs can be split.

## Rebuilding the fixture

The downloads stay out of Git (`tests/accuracy/data/` is ignored). With the data in place, one command builds and checks the fixture:

```sh
node tests/accuracy/build/all.mjs --fetch     # --fetch only the first time
```

What it does, step by step (each step can also be run on its own):

1. `build/fetch.mjs [dataDir]`: downloads the first 6 MiB of `lichess_db_puzzle.csv.zst` and the first 16 MiB of `lichess_db_standard_rated_2024-01.pgn.zst` with HTTP range requests (`curl -r`), and decompresses what arrived with the `zstd` command (or Python's `zstandard` module). The cut-off last frame ends with a "premature end" error, which is expected; the partial last line is dropped.
2. `build/select-puzzles.mjs puzzles.csv tactics.json`
3. `build/select-game-positions.mjs games.pgn candidates.json 650 300` (650 endgame and 300 quiet candidates)
4. `build/tablebase.mjs candidates.json tb-cache.json endgames.json 40` (network, sequential, cached)
5. `build/reference-full.mjs candidates.json ref-cache.json quiet.json 16 26 35 [threads] [hashMb]`, through the CPU lock (cached; `MAX_SECONDS=n` stops early and a rerun resumes). Defaults: logical cores minus 2 threads (6 on the M3 Mac), 512 MB hash. Measured on the Apple M3 Mac (8 cores, 16 GB, Node 22.14, 6 threads, 512 MB, two benchmark-game positions, 15 December 2026): depth 16 about 0.8 s, depth 26 about 17 s per position (2.6 million nodes per second). Expect roughly 20 to 30 minutes for 35 kept positions, depending on how many pass the depth-16 screen.
6. `build/assemble.mjs tactics.json quiet.json endgames.json`, which checks every item (legal answers, the previous move replays, source and license) before writing `suite.json`.

`all.mjs` runs step 5 through `scripts/heavy.mjs` (set `FCR_HEAVY` to its path on a branch that predates it), or directly with `--no-lock`. `--out` writes the fixture elsewhere for a trial build.
