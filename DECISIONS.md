# Implementation decisions

## Release 1.4.0

- **Explanation checker.** `npm run trainer:validate` now also reads the moves written in ideas, plans and trap notes (`scripts/trainer/advice.mjs`). A written move must be legal where the text puts it. A recommended move may cost at most 1.5 pawns at depth 20 and may not allow an avoidable mate. Warnings are exempt. A plan's first step is tested against the opponent's best reply; for later steps the opponent passes, and the move may not lose more than 1.5 pawns compared with not playing it. The first full run found 131 problems. Every one was fixed in the text; nothing is excused.
- The checker doesn't understand claims in words ("wins a pawn") or moves described in words ("take back with the queen"). A chess reviewer reads those. New texts should write the moves out.
- **The flaky one-click test.** The occasional "Failed to fetch" in the one-click review test was a fault in the test setup, not in the extension. In about 2% of runs (6 of 340), Playwright never intercepted requests from the tab the extension had just opened, so a normal request missed the fake Chess.com response and hit the test profile's network block. Waiting and retrying did not help, but reloading the tab did. The test now uses a local HTTPS server in place of api.chess.com, so the tab makes its real request. It passed 300 times in a row, then 30 more on the committed version, and it fails if the extension loses its Chess.com permission. We could not confirm the flow against the live service, because Chess.com's bot check refuses automated browsers, so it still needs a manual check in normal Chrome.
- That test makes its certificate with `openssl`, so `npm run verify` needs it. macOS and Linux have it; on Windows, Git for Windows includes it.
- The paused v14 work (speed, accuracy, variations) is planned for 1.5.0. Its branches were not touched.

## Trainer candidate 50baf49

- 1.4.0 is the Opening Trainer release. The paused v14/* branches (also called "1.4" in older notes) are not part of it.
- Packs may be larger than the first card target (Vienna 466): trimming saved only about 50 cards, and lines can be turned off in the trainer.
- Where two sets of text corrections touched the same line, the engine-checked wording was kept, except two Caro-Kann plans where the castling order from finish-140 was right.
- 1.c4 Nf6 2.Nc3 g6 3.e4 is answered with 3...d6 instead of 3...Bg7, because 4.e5 is common and then loses a pawn. 1.b3 was added.

## Trainer candidate b5e7099

- Keep both Fantasy transpositions after 1.e4 c6 2.d4 g6 or 2...e6 followed by 3.Nc3 d5 4.f3. They reach the same positions as 3.f3 followed by 4.Nc3. White retains +0.35 or +0.22 respectively at depth 20, giving up 0.65 or 0.64 pawns versus the top choice. These are the only two approved exceptions across the packs.
- Regenerate Black Caro-Kann from its newer PGN. The stale JSON produced 69 validation errors. The coaching corrections across all four packs preserve the reviewed move choices.

## Previous decisions

- Run the extension tests with Playwright Chromium in an isolated persistent profile. Use intercepted site routes to exercise SPA navigation without involving any live board.
- Keep three verbatim game records from the January 2024 Hikaru monthly archive as a compact fixture. The public game URL has a numeric ID while the Link header can use a UUID.
- Require a decisive or drawn PGN result or a terminal board. Unfinished scoresheets cannot enter analysis.
- Use depth 18 by default, following §8.5, which supersedes the earlier depth 14 example. A completed non-terminal search must reach its requested depth.
- Copy the npm Stockfish 19 lite single worker and same-basename WASM together on installation. Generated files stay out of Git and are always in the extension package.
- Use the vertical board rail for evaluation, place the detail card next to the controls and keep the graph full-width. The 1280 × 800 layout reserves exactly 286 pixels outside the square board.
- Screenshot fixtures use example players and the supplied trap. The Chess.com retrieval tests use actual public records.
- Cache SHA-256 identifiers for pasted games, with a 200-game cap and a 9 MB ceiling so storage remains within the ordinary Chrome quota. Serialize writes with Web Locks.
- Use one-time session storage transfers. Strip transfer tickets from history and keep only the review ID for repeat visits.
- Render the original knight icon from scripts/icon.svg using Playwright Chromium at each required size.
- Practice uses the matched player or both sides for unmatched PGNs. The score counts first attempts. Legal alternatives are checked at the original search depth against the pre-move win chance, allowing a two-point margin.
- Search two principal variations for Great and Brilliant. Compare full-depth scores in the mover’s perspective. A legal exchange sequence on the landing square estimates material risk.
- MultiPV 2 alone changed the trap recommendation from Bxf7+ to O-O at depth 18. Preserve a dedicated single-line session for the primary evaluation. For every best move with alternatives, run a second, independent MultiPV 2 comparison at the same depth and award special labels only if both searches agree.
- Index 1,764 CC0 opening positions from the first eight plies by board, turn, rights and en passant state. A book icon coexists with the quality badge because a known trap can still be a mistake.
- Keep a compact summary in each cached review. The trends page scopes results to the saved username or both players. Unclassified PGNs use base time plus 40 increments for a speed estimate.
- Optional explanations use the OpenAI Responses API and a user-provided key. Restrict local storage to trusted extension contexts, require an optional origin grant, disable provider response storage and render plain text only. Tests simulate the permission prompt and network response without a billable request.
- On Lichess, retain only the public eight-character game ID. Request metadata with moves suppressed before downloading a PGN for an explicitly completed standard game. Prefix Lichess cache entries with li- to avoid collisions.
- Keep single-threaded Stockfish as the default for deterministic reviews. Two-thread Lite is opt-in, uses extension-page COOP and COEP and falls back to the single-threaded worker on errors. Reopening a cached review never starts a search.
- Use Prettier as a one-off development formatter. It is MIT licensed and adds no runtime or build dependency.
- Keep generated builds separate from source. The installable Chrome ZIP has its manifest at the root. GitHub’s repository ZIP requires a local build.

## 1.1 · Interactive analysis

- Keep original board colors, coach illustration, chess pieces and icons. A familiar side-by-side layout puts the verdict, alternative and next reply beside the board. Move classifications use the documented local rules.
- Use a private chess.js history for each trial, including the original prefix. Honor an unclaimed draw when the recorded game continued. End a trial that reaches a fresh repetition, 50-move draw or other terminal position.
- Keep one trial line in the review tab. Backtracking retains future moves until a different move replaces that continuation. Trials never modify the recorded game, grades, cache or trends.
- A separate, single-threaded Stockfish worker evaluates trial moves and focused searches. Reuse original positions and keep up to 128 recent results in memory. Cancel obsolete searches and ignore stale callbacks.
- Show the first available depth-12 line during longer searches. Allow a single position to be analyzed to depth 22 independently of the saved review. Recorded grades stay at the game’s selected depth.
- Keep the Lite builds for fast local loading. A one-game comparison with the large engine informs future experiments, without assigning an Elo to this configuration.

## 1.1.1 · Classic chess pieces

- Redraw all 12 local SVGs with slender outlines and simple shading based on the supplied reference. Use a sage and cream board and keep the extension’s own visual identity.
- Keep graphics acceleration on moving pieces, and avoid a separate compositor layer for each resting piece to prevent blurred edges on fractional squares. Lighten the dark miniatures on the dark move list.

## 1.2 · Automatic post-game reviews

- Enable automatic reviews by default after username setup. The popup explains public archive checks and gives the player an off switch. Preserve the manual button and offline PGN entry.
- The content script reports supported Chess.com play paths without query strings or fragments. The Play Online screen receives no button or analysis. No board, moves, player details or result are read from the game page.
- Share one Chrome alarm across all watched games, revalidate monthly archives about every 30 seconds, respect rate limits and allow ten minutes after the last URL signal for delayed publication. No permanent polling when the player leaves.
- Match the exact ID on game pages with a five-minute allowance for post-game redirects. On Play Online, accept new live game finishes only since the watch began. Require the saved player, standard rules, a valid end time and a completed PGN.
- Use a background tab to avoid interrupting a rematch. Deduplicate across tabs and worker suspension using temporary session markers, cached games and serialized requests. A manual click during an automatic lookup reuses the open review.
- Recommend automatic archive import on mobile app launch or resume. The phone’s share menu can provide precise game selection later. See docs/MOBILE.md.

## 1.2.1 · Coach portraits

- Bundle four original portraits with the extension so they work offline. Mira is the default. The portrait button opens a native dialog so keyboard navigation and Escape work without moving the board.
- Save the chosen name in local extension storage and update open review tabs. The choice has no effect on Stockfish, move explanations or review records.
- Give desktop assistants an explicit link to the packaged extension and directions to verify the manifest in the file manager before using Chrome’s folder picker.

## 1.3 · Review redesign

- Measure three public finished games with 40, 80 and 110 half-moves. Use a fresh browser profile per run. Compare against the unmodified 1.2.1 package. Keep all measurement local.
- Accept final position results by index and publish a contiguous prefix for grades. Grade readiness depends on both adjacent positions and on the preceding grade. Never count a trial in the recorded game.
- Preserve the raw engine label separately from one display grade. Retain one mainline cursor, a private trial branch and an orientation. Only one overlay can be active at a time, chosen from none, explain, best and reply.

### M1 · Scheduling

- Use one to four single-threaded primary workers with three adjacent positions per chunk. The default leaves one logical processor available. A selected position and its predecessor can jump ahead of unstarted jobs. Each active lane waits for its comparison, keeping concurrent work bounded. The separately selectable threaded mode retains a single primary lane.
- A single shared comparison session uses 16 MB of hash. A depth-14 probe screens closely grouped alternatives. If either best-line estimate suggests a gap of at least five percentage points, confirm at the selected depth. Great and Brilliant require agreement at the selected depth. A short screen could miss a deep only move. Searching every position with MultiPV 2 changed the trap recommendation to O-O. Keep primary searches single-line.
- Time import and searches in the local Performance timeline. Archive wait estimates the gap from the server finish timestamp to our successful poll. The browser stores no telemetry or long-term timing history.

### M1 follow-up · Comparison workers and pool size

- The shared comparison worker was the bottleneck: it was busy 85 to 90% of the total time while four lanes queued behind it. Each lane now owns its comparison worker. A lane still waits for its own comparison, so active searches never exceed the lane count. On the Ryzen 5 5600 this cut the 80 half-move review from 43 to 32 seconds, with four lanes.
- Lanes = logical cores minus one, capped by Chrome's `navigator.deviceMemory`: 6 lanes at 8 GB or more, 4 lanes below that or when unknown, 2 lanes at 4 GB or less. Six lanes brought the 80 and 110 half-move reviews to about 23 and 37 seconds.
- Memory: each Stockfish Lite worker costs about 145 MB of private memory. Measured above idle Chromium during a 110 half-move review: about 1.2 GB with 4 lanes and 1.7 GB with 6. All workers close when the review finishes, so this is a peak of about 30 seconds. The four-lane memory cap exists for machines where that peak would hurt.
- The threaded mode stays a single lane and opt-in. For many independent positions the single-threaded pool is faster.

### M2 to M7 · Review flow (integration)

- Open every review on the summary. A cached review shows final counts with Start Review active immediately. A fresh review shows dashes until a side has graded moves, then live counts marked "so far". Start Review activates once the first ten half-moves (or the whole game, if shorter) have final grades, and starts on the first move.
- A main-line grade is shown only once the grade before it is final, because Book and Miss depend on the previous move. A prioritized, out-of-order engine result helps the eval bar and drawer, but the coach says "Checking this move…" until the chain reaches it. A grade on screen never changes.
- The four overlay intents (none, explain, best, reply) are one variable. Every navigation resets it. Best previews the board before the played move with one green arrow. Try it starts a trial from that earlier position. In a trial line the same button becomes Reply, for the side to move.
- Trial lines render inside the move list, directly under the row they branch from. Next becomes a green Resume, and Escape first clears an overlay and then resumes. A trial from the starting position sits above the first row.
- The board redraws only when the displayed position changes. Engine progress cannot cancel a drag in progress.
- Depth, principal variation, Go deeper, the full reply line and the optional OpenAI button move into a collapsed Analysis drawer.
- The summary board is view-only. Trial moves start from the guided review.
- Build an early main-line grade only from the game analysis at the selected depth, never from Go deeper or trial-line searches. Grade a trial move only once both of its positions reach the selected depth, not from the quick depth-12 preview.
- Jumping ahead to an unchecked move moves its position to the front of the queue. The eval bar and drawer update at once, but the grade waits until the moves before it are graded, because Book and Miss depend on them. Analysis runs front to back faster than a person reads, so in practice this wait is short.
- Back and Resume both leave a trial line. Resume restores the board orientation and move-list scroll position from when the line started.

## 1.4

### Sound

- All seven sounds are original, synthesized for this project by `scripts/sounds.mjs`: a seeded noise burst and decaying wooden resonances for move, capture (a heavier double knock), castle (two clicks) and illegal (a low, muted thunk); short bell tones for check (a bright two-tone), promote (a rising four-note chime) and the game end (a soft strummed C major chord with a marimba-like timbre). No recordings or third-party sound sets, so there is no licensing question. 16-bit mono WAV at 22.05 kHz, 108 KB in total. A unit test re-renders them and checks that the committed files match, peak below −0.9 dBFS, no DC offset and silent first and last samples.
- One event per move, from the SAN (a recorded `Ply` has no flags), with chess.js flags used when present. Priority end > check > promote > capture > castle > move. The final position of the recorded game is always `end` because only finished games can be reviewed, which covers resignations and agreed draws.
- `review.ts` reports every navigation to `reviewSounds`. A step of exactly one move forward on the same line plays that move. A move played from the main line opens a trial at its first move and plays too. Everything else is a jump and is silent, including the graph (even its next point) and Resume. End plays the game end once on arrival at the final position. Clicking the next move in the list counts as a step. Start Review steps to the first move, so it plays it.
- Throttle: a sound plays at once unless another started less than 80 ms ago; then it waits for the end of the gap and a newer request replaces it. A burst plays its first and its latest sound, never two within 80 ms, and never delays a single step.
- chessground only accepts legal destinations, so an illegal move is a drag of a movable piece released over a different square that is not a legal destination. It plays `illegal` in the review board (main line or trial) and in Practice. Dropping off the board or back on the start square is a cancel and stays silent. Clicks that deselect stay silent.
- Web Audio: every sound is decoded once per tab with an offline context, and the playback context is created inside the first user gesture, so Chrome never blocks or warns about autoplay. Gain equals the volume setting.
- Settings `soundMuted` (default false) and `soundVolume` (default 0.6) in `chrome.storage.local`. The review header and the popup each have a one-click mute button (`aria-pressed`) and a 5 % step slider. Moving the slider while muted unmutes. The slider saves on commit, so a storage echo never pulls the thumb back mid-drag. On narrow screens the controls share the second header row with Practice. Reduced motion does not affect sound.
- `globalThis.__fcrSounds` keeps the last 200 requests as `{ event, at, status }`, where status is `played`, `muted` or `dropped` (replaced by a newer sound within the gap). Tests assert on it, never on audio output.

## Opening Trainer

- T0 starts from 2df98ad with the merged move sounds. All paused work stays separate. The owner delegated the choice of a fifth pack. Add Black Caro-Kann after the core four to cover 1.e4 and teach the same center from both sides.
- Schedule by the first four position fields. Use a simple SM-2 style interval increase with a short retry on a lapse. It works offline and the next due time can be explained directly from each answer. Replacing the target move invalidates its old schedule.
- Count six full moves for report coverage. The study page accepts only legal paths in a local repertoire and never accepts a live board or an arbitrary position in a URL.

### T0 verification

A new extension tab can start a request before Playwright attaches the archive fixture. The test browser blocks outside traffic. The manual lookup test now retries only if the tab reported a failed fetch and the fixture observed zero archive requests. It still requires the expected player and exactly one intercepted archive call. The independent reviewer reproduced this case. No change to live or automatic review behavior.

### Session 2 (2026-12-18)

- The previous session's unpushed content, UI and shared worktrees were on another machine and could not be recovered here. The rebuild starts from the pushed branches. Nothing pushed was lost.
- Popularity sample: the first 1 GB of the November 2026 Lichess dump, rated blitz and rapid, both players 1400 to 2000, about 1 million games (the old sample had 14,736, too thin 8 to 14 half-moves deep). One fixed month and byte budget make the sample reproducible. Counting uses a move trie that records a node's replies only after 6 visits, which bounds memory and drops only each line's first few games.
- Coverage (owner instruction): apply the 90% reply-coverage rule only where the sample has at least 200 games. Below that, include replies down to a 5% share and report the position as low data instead of failing it. With few games a 90% target would force rare one-off replies into the repertoire.
- Engine checks run in Node with the npm package's full NNUE single-threaded Stockfish 19 at depth 20, several processes in parallel. A depth-20 search takes about 2 seconds per position on the Ryzen 5 5600.
- Repertoire report coverage counts a game as covered when it stays in book for six full moves, or when the line or the game ends while still in book. With that rule covered, left early and not in repertoire always add up to the total.
- The report reads Lichess games through the public export `lichess.org/api/games/user/<name>` (credentials omitted, at most 100 games, only on "Check recent games"). The existing `https://lichess.org/*` host permission already covers it, so no new permission is needed. The extension has no saved Lichess username setting, so the report stores one locally under its own key. Chess.com games come through the existing archive code.
- "Add a line" outside the packs suggests the owner's own most-played move if Stockfish puts it within 0.5 pawns of best, otherwise Stockfish's move. No popularity data is bundled for positions outside the packs.
- Scheduler: SM-2 style with pass/fail grading rather than FSRS. A drill answer is either the repertoire move or not, and SM-2's few fixed parameters are easy to test and explain. A correct answer schedules the card 1 day out, then 6 days, then the previous interval times the card's ease (rounded to days, capped at 180). Ease starts at 2.5 and drops 0.2 per lapse to a floor of 1.3, computed from the stored lapse count. A wrong move or any hint is a lapse: the card returns after 10 minutes, in the same session. Early correct answers don't advance a card. Each card remembers the move it was learned for, so an edit retires the old schedule.
- Editor overlays store only deltas (active choice, added moves, replaced ideas and plans, disabled and re-enabled edges) per pack. After a bundled update, entries whose position and move still exist apply again and the rest are skipped. Added opponent replies get 10% of the position's sample weight so they are drilled.
- Coverage at very small totals: the 5% rule is kept as written. At 5 to 19 games a single game is already 5%, so lines end with a plan where the data is that thin instead of adding one-off replies.

### Session 3 (2026-12-19)

- trainer/shared merged after independent review. Review fixes: the engine cache rejects an illegal or non-exact UCI before searching (Stockfish silently ignores an illegal `searchmoves` move and would record it as equal to best); `play.ts` creates no engine after an abort and rejects with the abort reason; the fair-play test resolves WXT path aliases, fails on any local import it cannot resolve, and finds directory-form and .tsx content scripts.
- Popularity counts: the sample's move trie records a node's replies only from its sixth visit, so each path into a position drops its first five games. Reply shares are unbiased; position totals are slightly below the number of games reached (at most 2.5% at the 200-game coverage threshold). Recorded in sample-meta.json. Move-quality glyphs are stripped before counting.
- `npm run verify` rewrites the tracked review screenshots in docs/screenshots as a side effect; restore them (`git checkout -- docs/screenshots`) unless a screenshot change is intended.
- A repertoire departure found in a real game (`dueToday`) makes the card due now and resets its streak, so the next correct drill answer schedules it 1 day out instead of extending a long interval. Lapses and ease are untouched: a game departure is a request to practice, not a failed drill.
- Merge order this session: shared, then logic, then UI with games, then T1 (Alapin). Logic, UI and games were merged before T1 once each was reviewed and verified, because they share no files with the content pipeline; T1's verify then ran every UI and games browser test against the real Alapin pack.
- Fantasy gets its own branch (`trainer/content-fantasy`) and worktree, so Vienna and Fantasy are written in parallel without two authors sharing one checkout. Both merge into `trainer/content`, then `trainer/main`.
- A Black pack declares the first moves it does not cover with `[Exclude "e2e4"]` (King's Indian): at its first opponent position those replies leave the coverage denominator and may not appear in the pack. The Caro-Kann uses `[Scope "e2e4"]` instead.
- The Alapin preview ZIP keeps version 1.3.0 (Chrome versions are numbers only) and is labelled as a preview on the test-builds branch; the minor version bump comes with the T7 release.

### Session 4 (2026-12-22)

- Packs are drafted from a short spec by `scripts/trainer/draft.mjs`: opponent replies follow the coverage rule and owner moves come from the spec or a depth-16 engine ranking that prefers natural, often played moves within 25 cp. The validator still checks every owner move at depth 20, so the faster ranking never decides whether a move is sound. Drafting one probe at a time behind the shared lock was what used up the last session.
- The review page checks the player's name and the start position before it loads the repertoires, so a game that cannot match costs nothing.
- Clearing the Lichess username in the report also deletes that account's stored games.
- The store listing's single purpose is "Free chess study: review your finished games and practice your openings, all in your browser." The privacy statement lists what the trainer stores and when it contacts Chess.com and Lichess.
