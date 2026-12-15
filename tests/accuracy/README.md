# Accuracy suite

About 150 chess positions with known answers, used to compare engine setups (plan section 4.5). The fixture is `suite.json`. The engine runs are **not** part of `npm test`; `tests/accuracy-suite.test.ts` only checks that the fixture is well formed and legal.

## What is in it

| Category | Count | Known answer | Source and license |
| --- | ---: | --- | --- |
| `tactic` | 80 | The puzzle's first solution move. For a one-move mate puzzle, any checkmating move (Lichess accepts those too). | [Lichess puzzle database](https://database.lichess.org/#puzzles), CC0. 10 puzzles in each 250-point rating band from 800 to 2799, rating deviation at most 90, popularity at least 80, at least 500 plays, at most 3 mate puzzles per band. Taken in file order from the first 6 MB of `lichess_db_puzzle.csv.zst` (December 2026 file). |
| `quiet` | see `suite.json` | **What full Stockfish 19 plays at depth 26**, not an independent truth. | Positions from rated Lichess games (January 2024 [standard database](https://database.lichess.org/#standard_games), CC0), both players rated 1800+, one position per game between plies 27 and 56, not in check, last move not a capture, 16+ pieces. Reference: stockfish.js 19.0.2 full build (network `nn-1a298aa575a0`), 10 threads, 512 MB hash, MultiPV 2. Kept only if the best move is a quiet move (no capture, check or promotion), the eval is within ±2.5 pawns, the best move leads the second by at least 40 centipawns, and it did not change over the last three depths. |
| `endgame` | see `suite.json` | Every move that keeps the best tablebase outcome (win or draw) for the side to move. Any one of them counts. | Positions from the same Lichess games sample, shortly after the game first reached 7 pieces or fewer, no castling rights. Answers from the public [Lichess tablebase API](https://tablebase.lichess.ovh) (Syzygy). Kept only if the best outcome is a win or a draw (not a cursed win or blessed loss), and at most a third of the legal moves keep it. |

Puzzle FENs are the position *before* the opponent's move. The suite stores the position after it (the one the solver faces) as `fen`, and the opponent's move as `prev` (`prev.fen` + `prev.uci`), which the recheck simulation uses. Game positions also store the move actually played next (`next`).

Because the quiet answers come from the full engine, any comparison of the full engine against Lite on the `quiet` category is biased toward the full engine. The tactics and tablebase endgames are independent of every engine tested.

## How the engine runs work

`run.mjs` runs the same Stockfish.js 19.0.2 single-threaded WASM files the extension bundles (`node_modules/stockfish/bin/stockfish-19-lite-single.*`, and `stockfish-19-single.*` for the full engine) in **Node**, one child process speaking UCI, one position at a time, with the extension's primary-search settings: one line, 32 MB hash, `ucinewgame` before each position. It is not the browser, so absolute times can differ a little from Chrome's.

`grades.mjs` runs the extension's real `analyze()` from `src/lib/analysis.ts` (loaded with jiti, with a Worker stand-in that runs each engine as a Node child process) on the three benchmark games with one lane, and saves every position. `stability.mjs` grades them with the real `annotate()` from `src/lib/types.ts` and simulates the recheck policy in `src/lib/recheck.ts`.

Everything CPU-heavy must go through the shared CPU lock:

```sh
node C:/Users/sameer/Downloads/fcr-tools/heavy.mjs "accuracy: lite d18" -- node tests/accuracy/run.mjs --setup lite-d18 --engine lite --depth 18
node tests/accuracy/summarize.mjs docs/benchmarks/accuracy-lite-d18.jsonl docs/benchmarks/accuracy-lite-d22.jsonl
node C:/Users/sameer/Downloads/fcr-tools/heavy.mjs "accuracy: grades d18" -- node tests/accuracy/grades.mjs 18 docs/benchmarks/accuracy-grades-d18.jsonl
node tests/accuracy/stability.mjs docs/benchmarks/accuracy-grades-d18.jsonl docs/benchmarks/accuracy-grades-d22.jsonl
node tests/accuracy/cloud.mjs                # network only, about 1 request per second
```

`run.mjs --max-seconds N` stops early and a rerun resumes, so long runs can be split.

## Rebuilding the fixture

The downloads stay out of Git. Each step reads a local file:

1. Download the first few MB of `lichess_db_puzzle.csv.zst` and of a standard games file with an HTTP range request, and decompress what arrived (any streaming zstd decoder; the truncated last frame is dropped).
2. `node tests/accuracy/build/select-puzzles.mjs puzzles.csv > tactics.json`
3. `node tests/accuracy/build/select-game-positions.mjs games.pgn candidates.json 650`
4. `node tests/accuracy/build/tablebase.mjs candidates.json tb-cache.json endgames.json 40` (network, sequential)
5. `node tests/accuracy/build/reference-full.mjs candidates.json ref-cache.json quiet.json 16 26 35 10` (through the CPU lock)
6. `node tests/accuracy/build/assemble.mjs tactics.json quiet.json endgames.json`
