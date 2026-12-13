# Free Chess Review • Next session

**Handoff from desktop testing on December 13, 2026**

Baseline [1.2.1 at 8d8ac94](https://github.com/sameer-a05/free-chess-game-reviews/tree/8d8ac944984f667b5818c032e253c6cc38ca06b8) · [Current review](screenshots/mid-game.png) · [Current variation](screenshots/variation.png) · [Project status](../STATUS.md)

> **Start here next session.** Read this file, [DECISIONS.md](../DECISIONS.md) and the latest status. Use agents for the independent tasks below. Implement the review redesign in small verified milestones. Keep the desktop extension hands-off after a game. Show me how fast it became, what changed on screen and where to get the updated test ZIP. Do not submit to the Chrome Web Store.

This is a plan. Version 1.2.1 still has the old review flow. The examples below capture the eight comparison screenshots so the next team can work without access to the original chat.

## What the player wants

1. **Give analysis about ten seconds of head start.** Standard took roughly two minutes in one real game. Get the player to a useful summary and **Start Review** quickly while Stockfish finishes in the background.
2. **Recognize opening theory.** A known opening move such as 1.e4 should read **Book** even when Stockfish also ranks it first.
3. **Make each turn easy to understand.** One short coach explanation, an optional **Best** or **Explain**, and an obvious **Next**. Put trial lines inside the move list and offer **Resume**.
4. **Show the idea behind the move.** Use arrows to explain a threat or tactic on request. Match the reference's compact notation, color hierarchy and player counts. Keep the existing original pieces, four selectable portraits and Free Chess Review identity.

## 1. Get to a useful review sooner

### Why Standard can take minutes

[analysis.ts](../src/lib/analysis.ts) searches the starting position and then each successive position in sequence. Standard asks the local Stockfish 19 Lite worker for depth 18. When the played move matches the engine's top choice and alternatives exist, a second worker searches that position again at the same depth with two candidate lines. The comparison helps distinguish Great and Brilliant. Terminal positions use the known result.

The 110-half-move example can require up to 111 primary searches plus comparisons. Search time varies with position complexity, hardware and other work. Archive publication and game retrieval can also add delay. The two-minute report is a user observation, not a benchmark. **A ten-second timer alone saves no engine time.**

### Requested flow

| State | What the player sees | Behavior |
| --- | --- | --- |
| Waiting for a finished game | Existing archive status, if needed | Keep automatic import. Begin engine work only after completion is confirmed. |
| Fresh game, first ~10 seconds | Starting board, players, short progress message and real progress | Start computing immediately. Use the existing background tab. Count elapsed time from the start of local analysis, including time spent in the background. |
| Summary ready | Compact evaluation graph, both players, accuracy, ten grading rows and a sticky green **Start Review** | Let the player choose when to begin. A completed or cached game skips any remaining wait. |
| Still calculating near 10 seconds | Same summary with **Preliminary** and actual coverage, e.g. “72 of 110 moves checked” | Enable **Start Review** when the first move has useful feedback. Mark unknown values with a dash. If even the first move is pending, show honest progress and prioritize it. |
| Guided review | First played move, its coach message and **Next** | Continue analysis without taking focus, changing the selected move or jumping back to the summary. Prioritize a pending position the player visits. |
| Finished | Final grades, graph and accuracy | Update quietly and cache the complete review. Back returns to the summary without restarting analysis. |

**Implementation proposal to benchmark.** First try a time-budgeted, shallow, single-line pass across the whole game. For 110 half-moves, ten seconds allows roughly 90 ms per position before overhead. Adapt the budget to game length and measured throughput. A fixed depth 12 can still be slow. In the background, refine to the chosen depth and defer the two-line comparisons. Measure the extra cost of this first pass. Compare with simply prioritizing opening moves and the current position if it increases total time too much.

- Keep Quick 12, Standard 18 and Deep 22 meaningful. Mark estimated counts and accuracy until final. A missing comparison is pending evidence for Great or Brilliant. Never claim the selected depth was reached early.
- Retain separate single-line and comparison searches for final grades. Reuse compatible results safely, including side to move, castling, en passant and draw history. Avoid simultaneous duplicate work between the main game and a variation. Benchmark optional two-thread mode before changing the default.
- When a position changes, refresh both adjacent grades that depend on it. Replace old counts instead of incrementing twice. Cancel stale searches on navigation or depth change. Never let late results overwrite a different position, a newer search or a completed cache entry.
- Record timing locally for archive wait, fetch, worker startup, first useful move, **Start Review** enabled, first full provisional summary, final depth and comparison work. Compare before and after on the same machine with a short game, a typical game and a 100–110+ half-move game. Repeat cold runs, test background tabs and report medians and slowest runs. A cache hit should start no engine worker. Report misses of the ten-second goal honestly.

## 2. Summary, Book and Miss

**References 1–2.** Leave the board at the starting position, oriented for the saved player. In the right panel put the graph above two aligned player columns with names, avatars or initials and accuracy. Scroll the contents independently. Pin **Start Review** across the bottom without covering Blunder. Keep the following order and show measured zeroes.

```text
                  White          Black
Accuracy           64.3           64.0
Brilliant             0    !!        0
Great                 2     !        2
Book                  3    book      2
Best                 18     ★       22
                 … remaining rows …
            [      Start Review      ]
```

Numbers above illustrate the reference layout only. Calculate values from our game. The board can flip without swapping the meaning of the player columns.

| Order | Label | Badge | Approximate reference color |
| --- | --- | --- | --- |
| 1 | Brilliant | !! | Teal `#1BBC9B` |
| 2 | Great | ! | Blue `#74A0C4` |
| 3 | Book | Open book | Tan `#D5A47D` |
| 4 | Best | Star | Green `#81B64C` |
| 5 | Excellent | Thumbs up | Green `#81B64C` |
| 6 | Good | Check | Sage `#96BC78` |
| 7 | Inaccuracy | ?! | Gold `#F7C631` |
| 8 | Mistake | ? | Orange `#FF9F51` |
| 9 | Miss | × | Coral `#FF7769` |
| 10 | Blunder | ?? | Red `#FA412D` |

Use a neutral label at left, a colored number for White, a centered circular badge with a light symbol, then a colored number for Black. Use one palette across summary, board marker, coach, graph and move list. Start with warm charcoal panels around `#262421`, subtly striped rows, a light coach bubble and green primary buttons. Check contrast at actual size. Use original icons and accessible labels.

**Reference 3, 1.e4.** The bundled opening index already recognizes this position as B00, King’s Pawn Game. [opening.ts](../src/lib/opening.ts) currently checks the resulting position through eight half-moves. [move-list.ts](../src/ui/move-list.ts) adds a book symbol alongside the engine grade. [classify.ts](../src/lib/classify.ts) has no Book or Miss label. This explains the contradictory first impression.

- Make **one primary display grade per half-move**. Derive it consistently for the coach, board, list, graph and summary, including restored games. Preserve the raw engine evaluation for analysis, accuracy and practice.
- A verified opening match gets Book before engine grades. Use the opening name and a short idea, e.g. “1.e4 controls d5 and opens lines for the bishop and queen.” Never mark every early move Book by turn number. Test a recognized transposition and an unlisted reply. Audit the eight-half-move cutoff and missing prefixes against the bundled data before extending coverage.
- Show **Miss** separately from **Mistake** and **Blunder**. A first implementation can map the existing “Missed win” note to Miss. Today that case is a Blunder with a note when the mover drops from at least 90% winning chances to at most 50%. Document and test this local rule. Avoid counting it twice or promising exact agreement with another service.
- Preserve Forced internally. Suggested presentation is a neutral “Only legal move” note outside the ten graded rows. Reconcile each player's graded, forced and pending totals against their actual moves. Preserve practice eligibility and explain any changes to trends. Recompute display labels on cache load or migrate safely.

## 3. One review panel for the game and trial lines

**References 3–5.** The existing **Black to move / Go deeper** panel suggests the next reply. The separate **Variation** strip tracks a trial line. They compete for attention and can suggest a move for the opposite side from the coach's explanation. Remove both persistent panels and the always-on **Best move** switch. Keep the underlying capabilities.

```text
[ Board + slim eval bar ]    [ ← Summary        Game Review ]
                             [ Portrait | 6…Be7 · Excellent ]
                             [          | One clear reason. ]
                             [ Explain ] [ Best ] [ Next → ]
                             [  6.    O-O          ♝e7      ]
                             [  7.    a4           O-O      ]
                             [  … scrollable moves …        ]
                             [ compact evaluation graph     ]
                             [ First  Prev  Play  Next  Last]
```

- Give **Next** the strongest visual weight. For a simple book move it can span the row. For other moves show only useful actions. A small score in the coach bubble is enough. Move depth, win percentages, principal variation and **Go deeper** into an optional analysis view. Keep board flip and practice accessible.
- **Explain** describes what the played move does on the resulting board. Use verified geometry or a supported engine line and plain language. Local explanations must work offline without a key. Preserve the separate opt-in for any paid AI request.
- **Best** compares the mover's choice with an alternative from the position **before** the move. Preview that board, show one legal suggestion, say why it helps and offer **Try it**. Never silently play it. If the move was already best, explain why or omit this action. A **Best reply** belongs to the side to move **after** the move and must be explicitly labeled.
- **Move list.** Align number, White and Black in three compact columns. Use small light filled figurines for White and outlined figurines for Black, followed by the SAN remainder. Show `♘f3` once, never `♘Nf3`. Preserve captures, disambiguation, check, mate, promotions and castling. Keep ordinary moves neutral. Put notable colored badges **before** the matching tinted notation. Use a small highlight behind only the active move. Keep full SAN and grade available to assistive technology.
- **Graph and controls.** Use a compact light/dark filled evaluation graph, sparse colored highlights and a thin cursor. Keep the five transport buttons aligned below. If playback is added, pause on manual interaction and at the end. Support keyboard navigation and reduced motion.

**Reference 6, inline exploration.** Let the player drag or click any legal move or try the suggested alternative. Insert a wrapped, indented line with a thin vertical rule immediately under its parent move. The example branches at 22...Ne8 and continues to 32.Rc6. Preserve the following game rows. Highlight the current trial move, update the same coach and offer the correct reply on demand after **every** trial move. Replace the main action with a prominent green **Resume**. Resume or Escape restores the exact original move, orientation and list location. Selecting a mainline move jumps there. Trial lines never alter saved moves, counts, accuracy, graph data, practice or trends.

## 4. Arrows must explain the position

**References 7–8, same position with Black at the bottom.** On **41.Qh6+**, the current extension draws the move just played, h7 → h6, and a possible reply, f8 → f7. Neither line explains why the queen move is strong.

| Player action | Expected board |
| --- | --- |
| Step to 41.Qh6+ | Subtle origin and destination highlights, one Great badge by h6 if graded Great, no automatic arrows. |
| Choose **Explain** | Two warm amber arrows **from h6 to f8** and **from h6 to d6**. “The queen checks the king and attacks the pawn on d6 at the same time.” |
| Request a reply | Clear the explanation first. Only show a legal Black reply from the current position. |
| Advance, rewind, switch branches or dismiss | Remove stale arrows and explanation. A board flip must preserve the correct chess squares. |

Reconstructed test position **before** the move, with a placeholder half-move clock. Verified with chess.js that Qh6+ is legal and the queen on h6 attacks both targets. Use this for geometry and UI tests, not for repetition or historical clock claims.

```text
5k2/7Q/3p4/p3P1p1/1P2Pq2/6P1/6r1/7K w - - 0 41
```

Generalize the explanation. Check for a real attack, blockers and the identity of the moved piece. Do not promise material is won without confirming the continuation. Test a blocked ray and a non-fork. For the **6...Be7** example, explain how development clears the way for castling and illustrate e8 → g8 only when justified. If there is no useful visual, use text alone.

## Agent assignments for the implementation session

The lead owns integration, shared contracts and commits. Agree on analysis readiness, the display grade, the active position and overlay intent before agents edit. Use separate worktrees or assign non-overlapping files.

| Agent | Responsibility and starting files | Evidence to return |
| --- | --- | --- |
| Performance | `src/lib/analysis.ts`, `engine.ts`, `explore.ts`, `cache.ts` | Before/after timing table, search counts, cancellation and final-depth checks |
| Openings and grades | `src/lib/opening.ts`, `classify.ts`, `types.ts`, `trends.ts`, `practice.ts` | Book, Miss and Forced fixtures, count reconciliation and cache compatibility |
| Summary and notation | `src/ui/summary.ts`, `move-list.ts`, `eval-graph.ts`, `src/entrypoints/review/style.css` | Summary and compact move list screenshots, accessible badges and inline row rendering |
| Coaching and tactics | `src/ui/coach.ts`, `board.ts`, `src/lib/variation.ts` | Legal pre/post suggestions, fork and blocked-ray tests, overlay clearing and branch navigation |
| Lead integrator | `src/entrypoints/review/main.ts`, `src/ui/review.ts`, shared config and wiring | One coherent summary → review → exploration → resume flow |
| Independent reviewer | Read-only review after each milestone. Inspect diffs, timings and actual Chromium screens | Prioritized findings, independent reproduction and confirmation after fixes |

### Delivery checklist

- [ ] **Milestone 1.** Establish baseline timings, implement progressive analysis, reconcile grades and verify final results against the same Standard fixtures. Preserve offline PGN, both supported sites, completed-game checks and automatic background import. Never analyze live games.
- [ ] **Milestone 2.** Ship the summary and guided review together. Check all ten rows, sticky button, Book on 1.e4, a non-book Best, a Miss, cache reload and no default arrows.
- [ ] **Milestone 3.** Verify the fork in both orientations, inline variations, underpromotion, fast navigation, correct side to move and exact Resume behavior. Keep all four coaches and saved preferences working.
- [ ] Update `tests/e2e/review.spec.ts`, `variations.spec.ts` and `coach.spec.ts`. Replace old expectations of two automatic arrows and separate panels with the new behavior. Retain the existing tactical, cache and keyboard coverage. Inspect screenshots at 1280 × 800 and a larger desktop size, plus narrow portrait and landscape layouts.
- [ ] Run `npm run verify` and independent review at each milestone. Update `STATUS.md` and `DECISIONS.md`, commit and push verified work. Report any intermittent failures, including the previous manual archive lookup issue with automatic review off.
- [ ] After verification, version and package with `npm run zip`. Load the extracted archive in Chromium, verify `manifest.json` at its root, check the installed version, and run a complete sample review. Update the `test-builds` ZIP, matching source link, SHA-256, [Dots instructions](DOTS.md) and [testing guide](TESTING.md). Verify the public download. Return the link, timings, screenshots and remaining limitations. Leave publication to the owner.
