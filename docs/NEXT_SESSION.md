# Free Chess Review: v1.4 Plan (sound, smarter variations, faster and more accurate)

Baseline: **1.3.0** (commit `a29f9a9`) in https://github.com/sameer-a05/free-chess-game-reviews

Read this file, `STATUS.md`, and `DECISIONS.md` first. Everything in the v1.3 plan still applies unless this file changes it. The shared contracts for this session are in [V14_CONTRACTS.md](V14_CONTRACTS.md).

---

## 0. How to work

- **You own this session end to end.** The owner will not write code, review diffs, or test manually. Ask a question only when a decision genuinely matters, keep questions rare, and keep working on everything else while you wait.
- **Use agents.** Run the workstreams below in parallel, each in its own worktree or with strictly separate files (ownership in section 6). A separate **read-only reviewer agent** checks every milestone, reproduces the results independently, and confirms fixes. Nobody approves their own work.
- **Commit and push to GitHub after every milestone.** Never end a run with unpushed work.
- `npm run verify` must pass at every milestone. Look at the screenshots yourself.
- Keep `STATUS.md` and `DECISIONS.md` current. `STATUS.md` is what the owner reads.
- **Do not submit to the Chrome Web Store.**
- **Never analyze live games.** Keep completed-game checks, auto-review, Chess.com, Lichess and offline PGN working.

---

## 1. What the owner wants this time

1. **Sound.** Right now there is no sound at all. The owner wants move, capture, check and checkmate sounds that feel like Chess.com's.
2. **Best moves inside variations.** When exploring a trial line, the review should keep giving the best moves from the new position, not just play the line silently.
3. **Faster review.** 1.3.0 is still too slow for the owner in real use.
4. **More accurate engine.** The owner wants stronger, more trustworthy analysis.

---

## 2. Workstream A: Sound

### 2.1 Licensing rule (do not break this)
Do **not** copy, download, extract or recreate Chess.com's sound files. They are Chess.com's copyrighted assets, and shipping them in a published extension is a takedown risk. Match the **set of events and the overall feel** (short, soft, wooden clicks, a distinct check sound, a clear game-end sound) using:
- sound files with a license that allows redistribution in a GPL-3.0 extension (CC0 preferred; check any lichess sound set's actual license before using it), or
- original sounds generated for this project (for example synthesized with Web Audio or rendered once to small files).

Record the source and license of every sound in `THIRD_PARTY.md`.

### 2.2 Events (one distinct sound each)

| Event | When it plays |
|---|---|
| Move | a normal move |
| Capture | any capture, including en passant |
| Castle | castling |
| Check | any move that gives check (wins over capture/castle/move) |
| Promote | promotion (check still wins if it also gives check) |
| Checkmate / game end | the final position of a finished game (mate, resignation shown at end, draw) |
| Illegal | an illegal drag attempt in a trial line or in Practice |

Priority when several apply: Checkmate > Check > Promote > Capture > Castle > Move.

### 2.3 Where sounds play
- Stepping forward through the game (Next, Right arrow, Play, clicking the next move): play the sound for the move just made.
- Stepping backward, jumping (Home/End, clicking a far move, the graph): **no sound**, except End on a finished game plays the game-end sound once.
- Trial lines and Practice moves: play the matching sound.
- Holding an arrow key or fast clicking: throttle so sounds never stack (at most one sound per 80 ms, and only the latest move's sound).

### 2.4 Settings
- Sound on by default, with a mute toggle and a volume slider in the review header and popup. Saved in `chrome.storage.local`.
- Respect the OS "reduced motion"-style preference only for animation, not sound. Mute must be one click.
- Sounds are bundled, small (target under 150 KB total), preloaded once per review tab, and played with Web Audio so there is no delay.

### 2.5 Acceptance
- Unit test the event classifier (move, capture, en passant, castle both sides, check, promotion, promotion with check, mate).
- Playwright: stepping forward triggers the right sound event, stepping back triggers none, throttling works, mute persists across reloads. (Assert on the sound event log, not on real audio output.)
- `THIRD_PARTY.md` lists every sound with its license.

---

## 3. Workstream B: Best moves inside variations

When the player enters a trial line (dragging a piece, clicking a legal move, or **Try it** from Best), the review keeps coaching from the new position:

- **Analyze every trial position live** with the same engine settings as the main review (reuse `explore.ts`; cancel the old search the moment the position changes).
- **Grade each trial move** the same way main-game moves are graded (Best, Excellent, Inaccuracy, Mistake, Blunder, etc.), shown in the coach bubble and as a badge in the indented trial row. Trial grades never touch saved counts, accuracy, graph, practice or trends.
- **Show the best move for the side to move** in the coach bubble after every trial move: "Best here: ♘f5 (+1.4)". Include a **Play best** button that plays it as the next trial move, so the player can click through the best continuation one move at a time.
- **Show best line** (optional, collapsed by default): the engine's top line, up to `LINE_LENGTH` moves, as clickable figurine moves. Clicking one plays the line up to that move inside the trial.
- **Top choices** (in the Analysis drawer): the top 3 candidate moves with evals for the current trial position.
- While the search is still running, show "Thinking..." with the current depth. Never show a best move from an older position.
- Arrows stay on demand: one green arrow for the best move only when the player hovers or presses Best, never automatically.
- Resume and Escape still return to the exact main-game move, orientation and scroll position.

### Acceptance
- Playwright: enter a trial line, make 3 moves, and the coach shows a grade and a legal best move for the correct side after each one. **Play best** plays it. Resume restores the exact state. Saved review data is unchanged.
- Fast navigation inside a trial never shows a stale best move (test by moving quickly and checking every suggestion is legal in the current position).

---

## 4. Workstream C: Faster and more accurate

### 4.1 Where 1.3.0 stands (from `STATUS.md`)
On the reference Ryzen 5 5600 (12 logical processors), Standard depth 18: about 22 s for a typical 80 half-move game, about 33 s for a long one, with Start Review active in 3 to 7 s. The owner still finds it slow in real use. Possible reasons: fewer cores on the owner's machine, waiting for the Chess.com archive, or slow worst-case positions. **Measure before guessing.**

### 4.2 Targets for 1.4.0

| Measure | Reference machine | 4-core laptop profile (limit lanes to 3) |
|---|---|---|
| Typical game, full review final | under 12 s | under 30 s |
| Long game (110+ half-moves) | under 20 s | under 45 s |
| Start Review active | under 3 s | under 6 s |
| Slowest single position | under 3 s | under 6 s |

Accuracy must go **up or stay equal** on the test suite in 4.5, never down. Report real numbers honestly if a target is missed.

### 4.3 Speed changes (benchmark each one separately)

**C1. Lichess cloud evals for known positions.** Lichess's public cloud-eval API returns deep, stored evaluations for many positions (especially openings) instantly. It is already allowed by the privacy rule (read-only public API).
- Query positions front to back, sequentially, and **stop querying at the first position that isn't in the cloud** (the game has left well-known territory). Never burst requests. On HTTP 429 or any error, stop using the cloud for that review.
- Use a cloud eval only if its depth is at least the selected preset's depth, and it must include the best move and a second line when Great/Brilliant needs one.
- Works offline: if there's no network, everything runs locally as before.
- Add a setting "Use Lichess cloud evaluations" (on by default), and mention it in the privacy statement.

**C2. Cap worst-case positions.** The 40 half-move game took longer than the 80 one because some positions are very hard. Add a per-position budget (time or nodes, in `config.ts`): search to the preset depth, but if a position goes past the budget, take the deepest completed result, mark its depth honestly, and schedule it for the recheck in C4. Final grades must still say which depth they came from.

**C3. Look at the remaining waits.** From the timing logs, break down archive wait, fetch, worker startup and engine time on a real Chess.com game. If archive publication is the biggest wait, make the auto-review start analysis the moment the game is confirmed finished (it already runs in the background) and show "Waiting for Chess.com to publish the game" with the elapsed time, so the owner can see where the time goes.

**C4. Tune lanes and memory.** Re-benchmark lane counts and hash size per lane with C1 and C2 in place. Pick defaults from the data.

### 4.4 Accuracy changes

**C5. Critical-move recheck.** Use the extra time saved by C1 and C2 for the moves that matter. Right after a lane finishes a position at the preset depth, if the move is **critical**, keep searching the same position (hash still warm) to `DEPTH_DEEP` before marking it final:
- graded Mistake, Miss, Blunder, Great or Brilliant,
- within 2 win% of a grade boundary (close calls between Best/Excellent/Good/Inaccuracy),
- any position capped by C2.

Grades are only shown as final after this, so grades still never change in front of the player.

**C6. Full-strength engine option.** Stockfish.js Lite uses a small neural network. The full engine is stronger but about 95 MB and slower per position.
- Benchmark Lite vs full on the test suite (4.5) at equal time: agreement with known answers, eval stability, and speed.
- If full is clearly more accurate, add a **Max accuracy** preset that uses the full engine, plus the critical-move recheck. Keep Standard on Lite for speed.
- MV3 forbids remotely hosted code, so the full engine must be **bundled**, not downloaded at runtime. Report the ZIP size it adds and record the decision in `DECISIONS.md`. If the size is unreasonable, skip it and explain why.

### 4.5 Accuracy test suite (build this first, used by C5 and C6)
- About 150 positions with known answers: tactics from the Lichess puzzle database (CC0) across ratings, quiet middlegame positions, and endgames with known results. Record the source and license.
- For each engine setup (Lite Standard, Lite + recheck, cloud + Lite, full engine), measure: % of positions where the best move matches the known answer, average and slowest time per position, and how often grades change between depth 18 and depth 22 on the three benchmark games.
- Put the results table in `STATUS.md`.

### 4.6 Engine strength section in the README
Replace the vague engine note with an honest one: which engine and network ships, what depth each preset uses, the test-suite results, and that there is **no measured Elo** for this exact setup, unless you actually run a measured engine match (optional: a small fixed-time match of Lite vs full, enough games to give an Elo difference with an error bar). Never put an unmeasured Elo number anywhere.

---

## 5. Milestones

Each one: `npm run verify` passes, reviewer pass, `STATUS.md` and `DECISIONS.md` updated, commit and push.

1. **M1. Accuracy test suite + timing breakdown** (4.5, C3). Baseline numbers for 1.3.0 before any changes.
2. **M2. Speed** (C1, C2, C4). Accept: targets in 4.2 met or honestly reported, test-suite accuracy not lower, cache hit still starts zero workers, offline still works.
3. **M3. Accuracy** (C5, C6, 4.6). Accept: test-suite accuracy improved or equal, grades never change after being shown as final, README strength section updated.
4. **M4. Sound** (section 2). Accept: section 2.5.
5. **M5. Best moves in variations** (section 3). Accept: section 3 acceptance.
6. **M6. Release test build 1.4.0.** `npm run zip`, load the extracted build in Chromium, confirm `manifest.json` is at the root and the version is right, run a full sample review with sound. Update the `test-builds` ZIP, SHA-256, `docs/DOTS.md` and `docs/TESTING.md`. At the top of `STATUS.md`: download link, before/after timing table (reference machine and 4-core profile), accuracy table, what changed on screen, remaining limitations.

---

## 6. Agents and ownership

| Agent | Owns | Must return |
|---|---|---|
| Performance | `src/lib/analysis.ts`, `pool.ts`, `engine.ts`, new `cloud-eval.ts`, timing logs, `scripts/benchmark.mjs` | Timing tables (reference + 4-core profile), search counts, cloud hit rate, cancellation tests |
| Accuracy | test suite under `tests/accuracy/`, recheck logic, full-engine evaluation, README strength section | Accuracy tables per engine setup, grade-stability numbers, size/speed trade-off for the full engine |
| Sound | new `src/lib/sound-events.ts`, `src/ui/sound.ts`, sound assets, settings UI | Event classifier tests, throttle and mute tests, `THIRD_PARTY.md` entries |
| Variations | `src/lib/explore.ts`, `src/lib/variation.ts`, `src/ui/coach.ts`, trial-row rendering in `move-list.ts` | Trial grading, Play best, best line, stale-result tests |
| Lead integrator | `src/entrypoints/review/main.ts`, `src/ui/review.ts`, `config.ts`, wiring | One smooth flow with all four workstreams merged, release build |
| Independent reviewer (read-only) | Everything | Prioritized findings per milestone, independent reproduction, confirmation after fixes |

Shared contract to agree first: one **search service** that both the main review and trial lines use, with priorities (current trial position > player's current main-game position > front-to-back main analysis > rechecks), so trial searches never wait behind the full-game pass and never duplicate its work.

---

## 7. Out of scope
- Copying Chess.com's sound files, icons or other assets.
- Any server or paid backend. The only network use is the public Chess.com and Lichess APIs, plus the optional bring-your-own-key AI.
- Training a custom model.
