# Free Chess Review: Opening Trainer Plan

Repo: https://github.com/sameer-a05/free-chess-game-reviews (start from `main`)

Build an **Opening Trainer** inside the Free Chess Review extension: a separate page, opened from its own button, where the owner learns and drills his opening repertoire with the different replies opponents actually play.

Read this file, `STATUS.md`, `DECISIONS.md`, and `docs/CHECKPOINT-1.4.md` before starting.

---

## 0. How to work

- **You own this project end to end.** The owner will not write code, review diffs, or test manually. Ask the owner a question only when a decision genuinely matters (one is listed in section 3.3). Keep questions rare and keep working on everything else while you wait.
- **Use agents.** Run the workstreams in section 8 in parallel, each in its own git worktree with clearly separated files. A separate **read-only reviewer agent** checks every milestone, reproduces results independently, and confirms fixes. A separate **chess reviewer agent** checks the opening content (section 4.4). Nobody approves their own work.
- **Agree on the contracts first.** Before parallel work starts, the lead writes `docs/TRAINER_CONTRACTS.md` (data format, card model, storage keys, which shared modules are reused and how).
- **Push often.** Work on the branch `trainer/main` (agents use `trainer/<workstream>` branches and merge into it). Commit and push:
  - after every milestone,
  - whenever an agent reaches a state where its unit tests pass,
  - and at least every 30 minutes of active work, even if mid-task (mark it WIP in the commit message).
- **Keep a checkpoint.** Maintain `docs/CHECKPOINT-TRAINER.md` and update it on **every push**: each branch, its last commit, what's done, what's half-finished, and the exact next step for each agent. Anyone reading only that file and this plan should be able to continue the work without guessing.
- `npm run verify` must pass before anything merges into `trainer/main`, and again before `trainer/main` merges into `main`.
- Heavy CPU work (engine validation runs, e2e, verify) goes through the shared lock in `scripts/heavy.mjs`.
- Log decisions in `DECISIONS.md`. Keep `STATUS.md` current. `STATUS.md` is what the owner reads.
- **Do not touch the paused 1.4 branches** (`v14/*`). Do not submit to the Chrome Web Store.

---

## 1. What the owner wants

The owner wants to practice specific openings against the different replies he'll face:

- **As White (1.e4):**
  - **Vienna Game** against 1...e5
  - **Caro-Kann: Fantasy Variation** against 1...c6 (and understand the Caro-Kann well enough to know what Black is trying to do)
  - **Alapin (2.c3)** against the Sicilian 1...c5 (and understand the Sicilian ideas it fights)
- **As Black:**
  - **King's Indian Defense** against 1.d4 (and a King's Indian setup against 1.c4, 1.Nf3 and other non-1.e4 starts)

It must be free, run locally, and feel like the rest of Free Chess Review.

---

## 2. Product design

### 2.1 Where it lives
- A **separate extension page**, `trainer.html`, with its own layout. It is not part of the review page.
- Entry points:
  - an **Opening Trainer** button in the popup (next to Review my last game),
  - a **Practice this line** button in the review page when a reviewed game used one of the owner's repertoire openings (section 6),
  - a link back to reviews from the trainer.
- Reuse what already exists: the board module and piece set, the move sounds and their mute/volume settings, the coach portraits, figurine notation, the opening-name index, and the dark theme. Import shared modules; don't fork them.

### 2.2 Fair play (hard rule)
The trainer is a study page only. It never reads Chess.com or Lichess game pages, never injects anything into them, never takes a position from a live game, and has no shortcut or overlay usable during a game. No content-script changes are allowed for the trainer. Add a test that the content script does not reference trainer code.

### 2.3 Home screen
One card per repertoire, for example:
```
White · Vienna Game                 86 positions · 12 due · 40% learned
[ Learn ]  [ Drill ]  [ Play it out ]

White · vs Caro-Kann: Fantasy       ...
White · vs Sicilian: Alapin         ...
Black · King's Indian Defense       ...
```
Plus **Drill everything due** at the top, and a **Repertoire report** card (section 6).

**No gamification.** No streaks, XP, badges, confetti or nagging reminders. Show honest progress only: positions learned, positions due, and accuracy over the last drills.

### 2.4 Modes

**Learn.** Walks through a line one move at a time, oriented to the owner's color. Each of the owner's moves comes with one short, original sentence on the idea ("3.f4 hits e5 right away and opens the f-file for the rook after castling"). After seeing a line once, the owner plays it back from memory. A green arrow for the move to play is allowed in Learn mode only.

**Drill (spaced repetition).** The trainer plays the opponent's replies and the owner must find his repertoire move from memory.
- The opponent picks replies **weighted by how often club players actually play them** (section 4.2), with due positions prioritized.
- Correct move: move sound, a small check, continue.
- Wrong move: the piece goes back, a short "Not your repertoire move" line, then the correct move is shown with its idea. That position is scheduled again soon.
- **Hint** button: the first press highlights the piece to move, the second shows the move. Using a hint counts as a lapse.
- At the end of a line, show the plan for the resulting position (section 4.3) and **Next line**.
- Each **card** is one position where it's the owner's move plus the repertoire move. Cards are keyed by position (first four FEN fields), so reaching the same position through a different move order is the same card (transpositions matter here, for example Alapin into French Advance structures, and King's Indian move orders).
- Scheduling: implement a simple, well-tested spaced-repetition scheduler (SM-2 style or FSRS-lite; pick one, explain in `DECISIONS.md`). Store review history locally.
- Drill options: due first (default), main lines only, include rare sidelines, and pick a single repertoire or all.

**Play it out.** From the end of a line (or any position in the tree), keep playing against local Stockfish at a limited strength (UCI_LimitStrength / UCI_Elo or Skill Level, whichever the bundled engine supports; strength picker with a few levels). The owner stops whenever he wants, then gets a short review of the moves he played using the existing grading. This practices the middlegame plans, not just the moves.

### 2.5 Layout (desktop first, also usable at 1280 x 800)
Board on the left (sounds on), right panel with the coach bubble (portrait, one short message), the line so far in figurine notation, the opening name, and the actions (Hint, Skip, Next line, Resume/Back). The tree view and options sit in a collapsible drawer. Keyboard: arrow keys to step in Learn mode, Escape to go back, Space for the next line.

---

## 3. Repertoire content

### 3.1 Default systems (use these unless the owner changes them)

**White: Vienna Game** (1.e4 e5 2.Nc3)
- vs 2...Nf6: **3.f4** (Vienna Gambit), covering 3...d5 and 3...exf4 and common sidelines.
- vs 2...Nc6: **3.Bc4**.
- vs 2...Bc5 and others: choose sound, mainstream club-level moves consistent with the rest of the repertoire, and document the choice.

**White: Caro-Kann, Fantasy Variation** (1.e4 c6 2.d4 d5 3.f3)
- Cover at least 3...e6, 3...dxe4, 3...g6, 3...Qb6, and Black's common second-move sidelines (for example 2...g6, 2...d6) with sensible replies.

**White: Alapin** (1.e4 c5 2.c3)
- Cover at least 2...d5, 2...Nf6, 2...e6 (including transpositions into French Advance structures), 2...d6, 2...Nc6, 2...g6 and 2...e5.

**Black: King's Indian Defense**
- vs 1.d4: 1...Nf6, ...g6, ...Bg7, ...d6, ...O-O, and the main White systems: Classical (with ...e5 and ...Nc6 ideas), Samisch (f3), Four Pawns (f4), Averbakh (Be2 + Bg5), Fianchetto (g3).
- Common club anti-KID setups: London (Bf4), Trompowsky (2.Bg5), Torre/Colle-style (Nf3, e3 or Bg5), and 2.Nf3 move orders.
- vs 1.c4 and 1.Nf3: a King's Indian setup.
- Move orders must avoid accidentally entering a Grunfeld (play ...d6 before ...d5 ideas).

### 3.2 Depth
- Main lines: roughly 10 to 14 moves for each side, ending in a position with a clear plan.
- Sidelines: until the opponent's move is rare (section 4.2) or the position is clearly good for the owner, typically 6 to 10 moves.
- Aim for club level (about 1200 to 2000). This is a practical repertoire, not an encyclopedia.

### 3.3 The one question to ask the owner (ask early, keep working meanwhile)
"Do you also want a defense as Black against 1.e4? You mentioned learning the Caro-Kann. Should I build a Caro-Kann repertoire for Black too, or only use it to understand what Black does against your Fantasy?" If the owner says yes, add a **Black: Caro-Kann** pack as an extra milestone after T3. If there's no answer, do not build it, and note that in `STATUS.md`.

---

## 4. How the content is built and checked

### 4.1 Format
- Bundled repertoires are **PGN files with variations**, one per pack, in `src/trainer/repertoires/`, plus a generated compact JSON per pack that the extension loads.
- Each node stores: the move, whose move it is (owner or opponent), a popularity weight for opponent moves, an optional short idea comment for owner moves, an optional plan at leaf positions, and tags (main, sideline, trap).
- The data is a graph keyed by position, so transpositions merge.
- At each owner-to-move position there is exactly **one active move**. Alternatives can be stored but are inactive unless the owner picks them in the editor (section 5).

### 4.2 Opponent reply popularity
- Do **not** call the Lichess opening explorer at runtime. It has had reliability issues and may need authentication. All popularity data is computed ahead of time and bundled.
- Compute reply frequencies from the **Lichess open database** (database.lichess.org, CC0), using rated games by players roughly 1400 to 2000 in rapid and blitz. Downloads up to about 1 GB are fine. Keep raw downloads out of Git (add them to `.gitignore`), bundle only derived statistics, and record source and license in `THIRD_PARTY.md`.
- Coverage rule: at every opponent-to-move position inside the repertoire depth, include replies that together cover **at least 90% of games** in the sample, plus any reply that sets a well-known trap, even if rare.
- If the explorer API happens to be reachable during the build, it may be used as an extra cross-check, never as the only source.

### 4.3 Explanations and plans
- All text is **original**, short (one or two sentences), plain language, and club-level. Do not copy text from books, courses, Chessable, websites or videos. Opening moves themselves are facts and fine to use.
- Every leaf of a main line gets a **plan** note: the pawn structure, where the pieces go, and what to aim for (for example King's Indian: the ...f5 break and kingside play; Alapin: playing with an isolated d-pawn).
- Traps get a short note on how they work and how to avoid or punish them.

### 4.4 Validation (`npm run trainer:validate`, part of `npm run verify`)
1. Every move is legal from its position.
2. Every **owner move** is checked with full-strength Stockfish (Node, depth 20 or more): its eval must be within **0.5 pawns** of the engine's best move. Exceptions are allowed only for established theory (for example a sound gambit move or a standard King's Indian move that engines rate slightly lower), each listed in `src/trainer/repertoires/exceptions.json` with a one-line reason. Cache engine results in a committed JSON, so reruns only re-check changed positions.
3. Opponent-reply coverage meets the 90% rule wherever data exists.
4. There is exactly one active owner move per owner-to-move position, and transpositions don't conflict.
5. Every owner move has an idea comment, and every main-line leaf has a plan.
6. Pack sizes are reported (positions, cards, max depth).
7. Every move written in an idea, plan or trap note is legal where the text puts it, and every move a text recommends is checked at depth 20: at most 1.5 pawns worse than the best move, and never into an avoidable mate, unless the text calls it a mistake. `scripts/trainer/advice.mjs` explains how a text is read. Claims in words ("wins a pawn") still need the chess reviewer.

The **chess reviewer agent** independently plays through every main line and trap, spot-checks at least 20% of sidelines, compares choices against the stated systems in 3.1, and returns findings. Content does not merge until its findings are fixed or explained in `DECISIONS.md`.

---

## 5. Repertoire editor (light)
- At any owner-to-move position: pick a different stored alternative, or play a new move on the board to replace the active one. An engine check warns (but doesn't block) if the new move is more than 0.5 pawns worse than best.
- At any opponent-to-move position: add a reply the owner keeps facing.
- Turn whole lines on or off.
- Import and export PGN (round-trip tested).
- The owner's edits are stored in `chrome.storage.local` as an overlay on the bundled data, so future content updates never wipe them. Add a **Reset this repertoire** option.

---

## 6. Connect it to the owner's games

### 6.1 Repertoire report
Using the saved Chess.com username (and Lichess if set), read recent finished games from the **public archives already used by the extension** (no new permissions), and show:
- **Coverage:** the percentage of games as White and as Black where the opening stayed inside the repertoire for at least 6 moves. Also show the most common first replies that aren't covered at all (for example if opponents often play the French or Scandinavian against 1.e4), with an **Add a line** button that suggests a popular, engine-checked move to start from.
- **Where opponents left the book:** the most frequent opponent deviations, with **Add this reply**.
- **Where the owner left the book:** positions where the owner played a different move than his repertoire. These become cards due today automatically.

### 6.2 Review page link (small touch point, done last)
When a reviewed game matches a repertoire, show one line in the review summary, for example: "Vienna Game. You left your repertoire on move 4 (played 4.Bc4, your line is 4.fxe5)." with a **Practice this line** button that opens the trainer at that position. Keep this change minimal, since the paused 1.4 work also edits review files. Rebase onto the latest `main` before making it.

---

## 7. Milestones

Each one: `npm run verify` passes, the reviewer agent approves, `STATUS.md`, `DECISIONS.md` and `docs/CHECKPOINT-TRAINER.md` are updated, commit and push.

**T0. Setup.** Create `trainer/main` from `main`, the worktrees, `docs/TRAINER_CONTRACTS.md` and `docs/CHECKPOINT-TRAINER.md`. Ask the section 3.3 question.

**T1. Content pipeline on one pack.** Popularity extraction, PGN to JSON build, validator, engine cache. Build the **Alapin** pack (smallest) end to end. Accept: the validator passes, the chess reviewer signs off on the Alapin pack.

**T2. Trainer page + Drill.** The `trainer.html` entrypoint, home screen, Drill mode with the scheduler, popup button. Uses the Alapin pack. Accept: unit tests for the scheduler (intervals, lapses, due order, transposition cards), Playwright tests for a correct move, a wrong move, hints, line end and plan, sounds firing, progress persisting across reload. Screenshots at 1280 x 800 and a larger desktop size.

**T3. Remaining packs.** Vienna, Fantasy and King's Indian, including the anti-KID setups. Accept: the validator passes, the chess reviewer signs off, and pack sizes are reported in `STATUS.md`.

**T3b (only if the owner said yes in 3.3).** Black: Caro-Kann pack, same acceptance.

**T4. Learn and Play it out.** Accept: Learn flow tests, and Play it out tests (limited strength is applied, the owner can stop, a short graded review appears).

**T5. Editor.** Section 5. Accept: choosing an alternative, adding a move with the engine warning, adding an opponent reply, turning a line off, PGN round trip, reset, and the overlay surviving a bundled-data update.

**T6. Your games.** Section 6. Accept: tests against fixture archives (correctly finding who left the book and on which move), the report numbers adding up, auto-due cards, and the review page link opening the trainer at the right position.

**T7. Polish and test build.** Narrow layouts, accessibility labels, keyboard, reduced motion, then merge `trainer/main` into `main` after a full verify. Bump the version (minor), run `npm run zip`, load the extracted build in Chromium, check `manifest.json` is at the root, and run one full drill. Update the `test-builds` ZIP, its SHA-256, `docs/TESTING.md` and `docs/DOTS.md`. Update `docs/STORE.md` so the listing's single purpose covers both features (for example: "Free chess study: review your finished games and practice your openings, all in your browser"). At the top of `STATUS.md`: download link, screenshots of the home screen, Drill and the report, pack sizes, and remaining limitations.

---

## 8. Agents and ownership

To avoid conflicts with the paused 1.4 work, trainer agents only create and edit **new** files under `src/trainer/`, `src/entrypoints/trainer/`, `tests/trainer/`, `tests/e2e/trainer*.spec.ts` and `scripts/trainer/`. Shared files (`wxt.config.ts`, `package.json`, `src/lib/config.ts`, the popup, the review page) are changed only by the lead, as little as possible. If a shared module (board, sound, coach) needs a change, keep it backward compatible and record it in the contracts.

| Agent | Owns | Must return |
|---|---|---|
| Content | `scripts/trainer/` (download, popularity, PGN build, validator, engine cache), `src/trainer/repertoires/` | Packs that pass the validator, coverage and size numbers, `THIRD_PARTY.md` entries |
| Chess reviewer (read-only) | All repertoire content | Line-by-line findings per pack, confirmation after fixes |
| Trainer logic | `src/trainer/lib/` (graph, cards, scheduler, drill picker, overlay/editor model, PGN import/export) | Unit tests for scheduling, transpositions, weighted picks, overlay merging, PGN round trip |
| Trainer UI | `src/entrypoints/trainer/`, `src/trainer/ui/` | Home, Learn, Drill, Play it out, editor screens, screenshots, e2e tests |
| Games integration | `src/trainer/games/` | Repertoire report, deviation detection, auto-due cards, fixture tests |
| Lead integrator | Contracts, shared-file changes, popup button, review link, merges, release | One coherent flow, verified merges, checkpoint kept current |
| Independent reviewer (read-only) | Everything | Prioritized findings per milestone, independent reproduction, confirmation after fixes |

---

## 9. Out of scope
- Any server, account or paid feature.
- Runtime calls to the Lichess opening explorer.
- Copying course, book or website text.
- Anything that interacts with live games.
- Streaks, XP, badges or reminder notifications.