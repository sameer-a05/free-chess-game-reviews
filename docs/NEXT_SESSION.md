# Free Chess Review: Next Session Plan (v1.3)

Baseline: version 1.2.1 at commit `8d8ac94` in https://github.com/sameer-a05/free-chess-game-reviews

This file replaces the previous handoff. It is based on the owner's desktop testing of 1.2.1 and a read of the current code. Read this file, `STATUS.md`, and `DECISIONS.md` before starting.

---

## 0. How to work (read first)

- **You own this session end to end.** The owner will not write code, review diffs, or test manually. Ask the owner a question only when a decision genuinely matters, keep questions rare, and keep working on everything else while you wait.
- **Use agents.** Split the work across parallel agents with non-overlapping files or separate git worktrees (ownership table in section 9). A separate **read-only reviewer agent** checks every milestone against its acceptance criteria, reproduces the results independently, and confirms fixes. Work is never marked done by the agent that wrote it.
- **Agree on the shared contracts first** (section 9.1) before agents edit code in parallel.
- **Persist work.** Commit and **push to GitHub after every milestone**. Never end a run with unpushed work.
- **Verify everything yourself.** `npm run verify` (typecheck, unit tests, build, Playwright with the unpacked extension) must pass at every milestone. Look at the screenshots yourself at 1280 x 800 and at a larger desktop size.
- **Log decisions** in `DECISIONS.md`, keep `STATUS.md` current. `STATUS.md` is what the owner reads.
- **Do not submit to the Chrome Web Store.** Publication stays with the owner.
- **Never analyze live games.** Keep completed-game checks, automatic background import, both supported sites (Chess.com, Lichess), and offline PGN working.

---

## 1. What the owner found while testing 1.2.1

1. **Too slow.** Standard analysis took about **2 minutes** on one real game before the review was usable.
2. **Book vs Best is wrong.** Opening moves like 1.e4 showed as Best instead of Book.
3. **Too cluttered.** Arrows everywhere, plus two competing panels ("Black to move / Go deeper" and the separate Variation strip). Chess.com's review is calm: one coach message, an optional "show me the best move" that explains itself, and variations that live inside the move list.
4. **Arrows don't explain anything.** On 41.Qh6+ the board drew the move just played (h7 to h6) and a possible reply (f8 to f7). Neither shows why the queen move is strong. The summary panel (pieces, colors, counts) should follow Chess.com's layout and color logic.

The owner's requested flow: when the game loads, show the summary first (Brilliant, Great, Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder) while analysis finishes, then the player clicks **Start Review**. The owner suggested giving the engine about a 10-second head start before the review is clickable.

---

## 2. Goals with measurable targets

Measure on the owner's machine class (record CPU model and `navigator.hardwareConcurrency` with every benchmark). Use three real games: short (~40 half-moves), typical (~80), long (110+).

| Goal | Target |
|---|---|
| Summary screen visible after a finished game is fetched | under 1 second |
| **Start Review** enabled | under 10 seconds (when the first 10 half-moves have final grades) |
| Full Standard (depth 18) review final, typical game | **under 30 seconds** (from about 2 minutes today) |
| Full Standard review final, 110+ half-move game | under 45 seconds |
| Cache hit | instant, zero engine workers started |
| Grades shown to the player | never change after being shown as final |

If a target is missed, report the real numbers honestly in `STATUS.md` with medians and the slowest run. Do not fake progress or claim depth that was not reached.

---

## 3. Workstream A: Speed

### 3.1 Why it is slow today (from the code)

Read `src/lib/analysis.ts` and `src/lib/engine.ts`:

1. **One worker, fully sequential.** `analyze()` creates a single `Engine` and searches the start position and every position after it one at a time. A 110 half-move game is 111 searches in a row, and the machine's other cores sit idle.
2. **A second full-depth search on every Best move.** When the played move equals the engine's best move, `analyze()` opens a second `Engine` with `MULTIPV = 2` and **searches the same position again at depth 18** to get the runner-up line for Great/Brilliant. In a normal game that's often a third to a half of all moves, so total work goes up by roughly 1.3 to 1.5x.
3. **Fixed depth 18 per position on Stockfish Lite.** Time per position varies a lot. Sharp middlegames can take seconds.
4. **Threads are off by default.** The two-thread build exists but needs a popup toggle, and it only uses 2 threads even when enabled.

The 10-second head start the owner suggested is a good **UX** idea, but by itself it makes nothing faster. The fixes below are what cut the time.

### 3.2 Fixes, in order (benchmark after each)

**A1. Instrument first.** Record locally, per review: archive wait, fetch, worker startup, time to first final half-move, Start Review enabled, full summary final, comparison work, total searches, and the depth reached per position. Save a baseline table for all three games before changing anything.

**A2. Worker pool across positions (the biggest win).** Positions are independent, so analyze several at once.
- Pool size: `clamp(navigator.hardwareConcurrency - 1, 1, 4)` single-threaded Lite workers (make the max configurable). Benchmark 2, 3 and 4.
- Each worker keeps its own hash (16 to 32 MB) and sends `ucinewgame` once at startup, not per position.
- **Order work front to back** so early half-moves finish first (that's what Start Review needs). Hand out small contiguous chunks (for example 3 half-moves) so neighboring positions reuse each worker's hash, but always assign the earliest unfinished chunk next.
- When the player navigates to a half-move that isn't done, move it to the front of the queue.
- Check memory with 4 workers and keep it reasonable.

**A3. Remove the duplicate comparison search.** Benchmark two options and keep whichever is faster while the Great/Brilliant fixtures and the trap regression still pass:
- (a) Run every primary search with `MultiPV 2` from the start. The setting never changes inside a worker, so the reordering concern in the `analysis.ts` comment does not apply.
- (b) Keep MultiPV 1 for primary searches and run the comparison only for Best moves, but at a lower depth (for example 12 to 14) and after all primary searches are done. Until then, mark Great/Brilliant as pending, never guessed.

**A4. Threaded mode.** Benchmark the pool of single-threaded workers against one multi-threaded worker. For many independent positions the pool should win. Pick the default from the data and record it in `DECISIONS.md`.

**A5. Keep presets honest.** Quick 12, Standard 18 and Deep 22 stay meaningful. Every final grade must actually come from the chosen depth. Do **not** use a shallow first pass whose grades later change in front of the player (see 4.3).

**A6. Cancellation and safety.** Cancel stale searches when the depth changes or the review closes. A late result must never overwrite a different position, a newer search, or a completed cache entry. Avoid duplicate work between the main game and a trial line (`explore.ts`).

**A7. Optional, only if still over target:** cheaper searches for positions that are already graded Book (they still need an eval for the graph and accuracy), and stopping early once a forced mate is proven.

### 3.3 Acceptance
- Before/after timing table for the three games (cold runs, at least 3 each, medians and slowest), plus search counts.
- Targets in section 2 met, or honestly reported with the gap.
- The trap regression still passes: 4.Nxe5 is Mistake or worse, 5.Nxf7 is a Blunder with best move Bxf7+, the final position shows Checkmate.
- Cache hit starts zero workers. Background tabs still complete.

---

## 4. Workstream B: Summary first, then Start Review

### 4.1 Flow

| State | What the player sees | Behavior |
|---|---|---|
| Waiting for a finished game | Existing archive status | Keep automatic import. Start engine work only after completion is confirmed. |
| Analysis running | **Summary screen immediately**: board at the start position oriented for the saved player, both players, compact eval graph filling in, accuracy, and the ten grade rows filling in live with a progress line like "72 of 110 moves checked" | The pool works front to back. Unknown values show a dash, never a guessed number. |
| First 10 half-moves final (target: under 10 s) | **Start Review** button turns active (sticky, green, full width at the bottom of the panel) | The player decides when to start. Counts keep updating as "so far" until final. |
| Guided review | First move with its coach message and Next | Analysis keeps running in the background without stealing focus or changing the selected move. If the player reaches an unfinished move, prioritize it and show a small "Checking this move..." line in the coach bubble. Because analysis runs front to back faster than a person reads, this should rarely happen. |
| Finished | Final grades, graph and accuracy | Update quietly, cache the full review. **Back** returns to the summary without restarting anything. |
| Cached game | Final summary instantly | Start Review active immediately. |

### 4.2 Summary panel layout

Right panel, top to bottom: compact eval graph, then two aligned player columns (name, coach portrait or initials, accuracy), then the ten rows in this exact order, then the pinned Start Review button. Show zeroes as `0`. The button never covers the Blunder row. The board can flip without swapping which column belongs to which player.

```
                  White          Black
Accuracy           64.3           64.0
Brilliant             0    !!        0
Great                 2     !        2
Book                  3   book       2
Best                 18     *       22
Excellent             9   thumb      7
Good                  6   check      5
Inaccuracy            2    ?!        3
Mistake               1     ?        2
Miss                  1     x        0
Blunder               0    ??        1
            [      Start Review      ]
```
(Numbers illustrate the layout only. Compute real values.)

Each row: neutral label on the left, White's count in the label color, a centered circular badge with the symbol, Black's count in the label color.

### 4.3 Why not the shallow-first idea from the old handoff
The old plan ran a fast shallow pass over the whole game, then refined it. That means a move could show as Best and then flip to Mistake while the player is looking at it, which feels broken. With the worker pool and front-to-back ordering, every grade the player sees is already final. Only use a shallow pass for the **graph preview** if benchmarks show the summary graph looks empty for too long, and label it as a preview.

---

## 5. Workstream C: One grade per move (Book, Miss, Forced)

### 5.1 Why Book is wrong today
- `src/lib/opening.ts` only checks positions up to `BOOK_PLIES = 8` and only returns an opening name.
- `src/lib/classify.ts` has no Book or Miss label at all. Book is just an extra symbol in `move-list.ts` drawn next to the engine grade, so 1.e4 reads as Best.

### 5.2 Rules
Each half-move gets **one display grade**, used everywhere (coach, board marker, move list, graph, summary, restored cache). Keep the raw engine evaluation and engine grade stored separately for accuracy, practice and trends.

**Book**
- A half-move is Book when the resulting position (first 4 FEN fields) is in the opening index **and** every earlier half-move in the game was also Book. Once the game leaves book, it never comes back. Transpositions into indexed positions count while still in book.
- Remove the fixed `BOOK_PLIES` cutoff. Being in book ends when the game leaves the opening data, not at a move number.
- Book wins over the engine grade unless the engine drop is bigger than the Inaccuracy limit (`DROP_LIMITS.inaccuracy`). In that case show the engine grade and mention the opening name in the coach text. This keeps famous traps honest.
- Check whether `openings.json` (1,764 positions) is the full lichess `chess-openings` dataset (CC0). If it's a subset, bundle the full set and update `THIRD_PARTY.md`.
- Coach text for Book: opening name plus one short idea, for example: "King's Pawn Opening. 1.e4 takes the center and opens lines for the bishop and queen."
- Tests: 1.e4 is Book, a known transposition is Book, an unlisted reply ends book, a later position that happens to be in the index after leaving book is **not** Book, and 4.Nxe5 in the Blackburne Shilling trap is still Mistake or worse.

**Miss** (failing to punish the opponent's error; separate from Mistake and Blunder)
- A half-move is Miss when all of these are true:
  1. It is not the best move.
  2. The opponent's previous half-move was graded Mistake, Blunder or Miss (a chance existed).
  3. The mover's win% drop is at least `DROP_LIMITS.inaccuracy`.
  4. The mover didn't end up worse than before the opponent's error (win% after this move is at least the mover's win% before the opponent's mistake, minus `MISS_TOLERANCE`, default 5). In other words, the gift was handed back but the position didn't collapse further. If it did collapse further, normal Mistake/Blunder rules apply.
- Also Miss: the best move was a forced mate, the played move isn't, and the mover is still winning.
- The current "Missed win" rule (90% or more down to 60% or less) becomes Miss when rule 4 holds, otherwise Blunder. Never count one move twice.
- All thresholds go in `config.ts`. Unit tests for each case. Don't claim it matches Chess.com exactly.

**Forced** stays stored internally. Show it as a neutral "Only legal move" note, not as one of the ten rows.

**Display priority:** Forced (note) > Book > Brilliant > Great > Best > Excellent > Good > Inaccuracy > Mistake > Miss > Blunder. Book only applies under the rules above, and Miss only under its rules.

**Counts must reconcile:** for each player, graded + forced + pending = that player's actual half-moves. Test it.

**Cache:** bump `CACHE_VERSION` to 3. On loading an older entry, recompute display grades from the stored raw evals (no new engine work) or re-analyze if data is missing. Practice eligibility and trends keep working. Explain any trend changes in `STATUS.md`.

---

## 6. Workstream D: A calm guided review

### 6.1 Remove
- The persistent **"Black to move / Go deeper"** panel.
- The separate **Variation strip**.
- The always-on **Show best move** switch.
- All automatic arrows.

Keep the underlying capabilities (deeper search, trial lines, best moves). They just get reached on demand.

### 6.2 New review panel
```
[ Board + slim eval bar ]    [ <- Summary          Game Review ]
                             [ Portrait | 6...Be7  Excellent   ]
                             [          | One clear reason.    ]
                             [ Explain ] [ Best ] [  Next ->   ]
                             [  6.   O-O          Be7          ]
                             [  7.   a4           O-O          ]
                             [  ... scrollable moves ...       ]
                             [ compact evaluation graph        ]
                             [ First  Prev  Play  Next  Last   ]
```
- **Next** has the strongest visual weight. For a Book move it can span the whole row.
- Show only actions that are useful for this move. If the move was Best, hide **Best**, or turn it into "Why is this best?".
- A small eval number in the coach bubble is enough. Depth, win %, principal variation and Go deeper move into an optional **Analysis** drawer.
- Board flip and Practice stay reachable but quiet.
- Keyboard: Left/Right/Home/End, Escape. Respect reduced motion.

### 6.3 Best (on demand, like Chess.com)
- Shows the alternative **from the position before the played move**, for the same side that moved.
- Preview that position, draw **one** green arrow for the suggested move, one sentence on why it helps, and a **Try it** button that starts a trial line. Never auto-play it.
- If the engine suggests a reply for the other side, it must be labeled clearly ("Black's best reply") and only appears on request.

### 6.4 Explain (on demand)
- Describes what the played move does **on the resulting board**, in plain language, using verified board geometry or a supported engine line (section 7).
- Works offline with no API key. The optional paid AI explanation stays a separate opt-in that uses the player's own key.

### 6.5 Move list
- Three compact columns: number, White, Black.
- Figurine notation: small filled figurines for White, outlined for Black, followed by the rest of the SAN. Show `♘f3`, never `♘Nf3`. Keep captures, disambiguation, check, mate, promotions and castling correct.
- Ordinary moves stay neutral. Notable grades get a small colored badge before the move and tinted notation.
- Only the active move gets a highlight.
- Screen readers get the full SAN and grade.

### 6.6 Inline variations (Chess.com style)
- The player can drag or click any legal move, or press **Try it** from Best.
- The trial line appears **inside the move list**, directly under the move it branches from, indented, wrapped, with a thin vertical rule on the left. Following game rows stay in place.
- The same coach bubble updates for each trial move. A reply is offered on demand after each trial move.
- While in a trial line, the main action becomes a prominent green **Resume**. Resume or Escape returns to the exact original move, board orientation and scroll position. Clicking any main-line move jumps there.
- Trial lines never change saved moves, counts, accuracy, graph, practice or trends.

---

## 7. Workstream E: Arrows that explain

### 7.1 Default board
When stepping through moves: subtle from/to square highlights and the grade badge on the destination square. **No arrows** by default.

### 7.2 Explain arrows
Only when the player presses Explain. Use warm amber arrows that show **the idea**: what the moved piece now attacks or threatens (checks, forks, pins, attacks on undefended or more valuable pieces).

Test case (reconstructed position; the halfmove clock is a placeholder, so don't use it for repetition or clock claims):
```
5k2/7Q/3p4/p3P1p1/1P2Pq2/6P1/6r1/7K w - - 0 41
```
- After **41.Qh6+**: Explain draws two amber arrows, h6 to f8 and h6 to d6, with: "The queen checks the king and attacks the pawn on d6 at the same time."
- It must **not** draw h7 to h6 (the move itself) or f8 to f7 (a reply), which is what 1.2.1 did.

### 7.3 Rules
- Check for real attacks: respect blockers, the identity of the moved piece, and legality. Don't claim material is won unless the engine line confirms it.
- Tests: the fork above in **both** board orientations, a blocked ray (no arrow through a piece), a non-fork move (no fork claim), a development move like 6...Be7 (text explains it prepares castling; draw e8 to g8 only when justified), and a quiet move with no useful visual (text only, no arrow).
- Asking for a reply clears the explanation arrows first, then shows only a legal reply for the side to move.
- Stepping, rewinding, switching lines or dismissing removes stale arrows and text. Flipping the board keeps arrows on the correct squares.

---

## 8. Workstream F: Look and feel

### 8.1 Palette (one palette everywhere: summary, board badge, coach, graph, move list)

| Order | Label | Symbol | Color |
|---|---|---|---|
| 1 | Brilliant | !! | Teal #1BBC9B |
| 2 | Great | ! | Blue #74A0C4 |
| 3 | Book | open book icon | Tan #D5A47D |
| 4 | Best | star | Green #81B64C |
| 5 | Excellent | thumbs up | Green #81B64C |
| 6 | Good | check | Sage #96BC78 |
| 7 | Inaccuracy | ?! | Gold #F7C631 |
| 8 | Mistake | ? | Orange #FF9F51 |
| 9 | Miss | x | Coral #FF7769 |
| 10 | Blunder | ?? | Red #FA412D |

Panels: warm charcoal around #262421, subtly striped rows, a light coach bubble, green primary buttons. Check contrast at actual size.

### 8.2 Inspired by, not copied
The owner wants the Chess.com layout and color logic. Follow it, but keep this extension clearly its own, because it will be published and must not look like an official Chess.com page:
- Draw **original** icons. The symbols !!, !, ?!, ?, ?? are standard chess annotation and fine to use. Don't copy Chess.com's icon artwork, fonts, logos or images.
- Keep the Free Chess Review name, logo, the existing original piece set and the four selectable coach portraits.
- Keep the "Not affiliated with Chess.com" line.

---

## 9. Agents and ownership

### 9.1 Shared contracts (lead agrees on these before parallel work)
- **AnalysisState**: per half-move status (`pending`, `final`), raw evals, depth reached, comparison status, and progress counts.
- **DisplayGrade**: the single grade per half-move plus its note (opening name, "Only legal move", "Missed win").
- **ActivePosition**: main line vs trial line, current half-move, orientation.
- **OverlayIntent**: none, explain, best, reply. Exactly one at a time, cleared on navigation.

### 9.2 Ownership

| Agent | Owns | Must return |
|---|---|---|
| Performance | `src/lib/analysis.ts`, `engine.ts`, `explore.ts`, `cache.ts` (analysis parts), new `pool.ts` | Before/after timing table, search counts, final-depth checks, cancellation tests |
| Grades | `src/lib/opening.ts`, `classify.ts`, `types.ts`, `trends.ts`, `practice.ts`, `openings.json`, `config.ts` thresholds | Book, Miss, Forced fixtures, count reconciliation, cache v3 migration |
| Summary and notation | `src/ui/summary.ts`, `move-list.ts`, `eval-graph.ts`, `icons.ts`, review `style.css` | Screenshots of summary and move list, accessible badges, inline variation rows |
| Coaching and tactics | `src/ui/coach.ts`, `board.ts`, `explain.ts` (ui and lib), `src/lib/variation.ts` | Legal Best suggestions, fork and blocked-ray tests, overlay clearing, branch navigation |
| Lead integrator | `src/entrypoints/review/main.ts`, `src/ui/review.ts`, shared wiring | One smooth flow: summary, Start Review, guided review, trial line, Resume, Back |
| Independent reviewer (read-only) | Everything | Prioritized findings per milestone, independent reproduction, confirmation after fixes |

Use separate worktrees or strictly separate files. The lead owns merges and commits.

---

## 10. Milestones

Each milestone ends with `npm run verify` passing, a reviewer pass, `STATUS.md` and `DECISIONS.md` updated, then commit and push.

**M1. Speed.** A1 to A6. Accept: section 3.3.

**M2. Grades.** Book, Miss, Forced note, one display grade, cache v3. Accept: all section 5 tests, counts reconcile, trap regression passes, cached 1.2.1 reviews load correctly.

**M3. Summary and Start Review.** Section 4. Accept: summary shows within 1 s, Start Review active within 10 s on the typical game, ten rows in order with real zeroes, sticky button never covers Blunder, counts update live then settle, Back works without restarting, cache hit is instant.

**M4. Calm guided review.** Section 6.1 to 6.5. Accept: no default arrows, the removed panels and switch are gone, Best/Explain/Next work as specified, figurine notation is correct (including `♘f3`, castling, promotion, disambiguation), and the layout fits at 1280 x 800 and at a larger desktop size.

**M5. Inline variations.** Section 6.6. Accept: branch rows render under the parent move, Resume and Escape restore the exact state, underpromotion works, fast navigation doesn't break, the correct side is to move, and saved data is untouched.

**M6. Explaining arrows.** Section 7. Accept: the fork test in both orientations, the blocked ray, the non-fork, and stale arrows always cleared.

**M7. Polish and test build.** Section 8, plus narrow portrait and landscape layouts. All four coaches and saved preferences still work.

---

## 11. Tests to update

- Update `tests/e2e/review.spec.ts`, `variations.spec.ts` and `coach.spec.ts`. Replace the old expectations (two automatic arrows, separate Variation and Go deeper panels) with the new behavior.
- Keep all existing tactical, cache, keyboard, auto-review and practice coverage.
- Add: summary-first flow, Start Review timing (as a measured log, not a flaky hard assertion in CI), Book/Miss/Forced fixtures, count reconciliation, inline variation and Resume, explain-arrow geometry.
- Screenshots: 1280 x 800, a larger desktop size, narrow portrait and landscape, saved to `docs/screenshots/`.
- Report any intermittent failures, including the earlier manual archive lookup issue with automatic review turned off.

---

## 12. Release (test build only)

1. Bump the version to 1.3.0.
2. `npm run zip`. Extract the archive, load it unpacked in Chromium, confirm `manifest.json` is at the root and the installed version is correct, and run one complete sample review.
3. Update the `test-builds` branch ZIP, the matching source link, the SHA-256, `docs/DOTS.md` and `docs/TESTING.md`. Verify the public download link works.
4. At the top of `STATUS.md`, give the owner: the download link, the before/after timing table, screenshots of the summary and the guided review, what changed on screen, and the remaining limitations.
5. **Do not submit to the Chrome Web Store.**

---

## 13. Out of scope this session
- Changing the engine away from Stockfish or training any model.
- New paid features. The bring-your-own-key AI explanation stays as is (opt-in only).
- Mobile app work beyond keeping current layouts usable.