# Implementation decisions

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

### Variations

- A trial line keeps coaching. After every trial move the coach bubble shows the move's grade and, under a thin rule, "Best here: ♘f5 (+1.4)" for the side to move with a **Play best** button. Repeated clicks walk the engine's best continuation. A collapsed **Best line** toggle lists up to `LINE_LENGTH` figurine moves; clicking one plays the line up to that move inside the trial. The eval is formatted with `formatEval`, from White's perspective like the rest of the app.
- Buttons, simplified: in a trial the action row is Explain, Best and Resume. Best (renamed from Reply, same as the main line) toggles one green arrow plus a description of the best move. The old in-trial **Play it** is gone because Play best in the bubble does the same thing. In the Analysis drawer, "Show …'s best move", "Play …" and the PV text are hidden inside a trial because they repeated Best, Play best and Best line; the drawer shows depth, Go deeper, win chance and **Top choices** instead. On the main line the drawer is unchanged.
- Arrows stay on demand: the one green arrow appears while Play best or Best is hovered (or keyboard-focused), or while Best is pressed. The hover state is read live, so walking the line with repeated Play best clicks keeps showing the next move while the pointer stays on the button. Escape, or pressing Best again, hides the arrow even while the pointer is still on Best; the next pointer entry or keyboard focus shows it again. Only keyboard focus counts as a preview, so a mouse click's focus does not keep the arrow after a key press.
- One search lane for the position on screen (`Explorer`, V14_CONTRACTS §1). Order: the displayed position, then the position before the move (for its grade), then optionally Top choices. Before each job it asks `known(fen)` (the main analysis, final or out-of-order ready) and skips work that is already at the target depth. A new position cancels the running search at once (its worker is disposed); asking again for the same position with no new work keeps the running search. A worker that finished normally stays alive and idle, with its hash, for the next trial position, so walking a line does not reload Stockfish each time. `onBusy` reports when the lane is searching; `review.ts` maps it to `control.reserve(busy ? 1 : 0)` once the lead passes `registerControl`.
- Staleness: every Explorer callback checks its generation, every result is keyed by FEN, and the UI renders only results for the FEN on screen. Best here, Play best, Best line and each Top choice are also checked for legality against the displayed FEN before they are drawn, and Play best/line/Top choice clicks are ignored if their FEN no longer matches. While the lane works on the displayed position the bubble says "Thinking… depth N" (and the drawer "Stockfish · depth N → 18"); no best move is shown until a settled result exists.
- Trial grades use the same `annotate` as game moves, from **settled** positions only: the main analysis (whatever depth it published, since it grades the game itself, so capped or rechecked depths are fine) or a completed interactive search at the selected depth or deeper. A quick depth-12 preview is flagged inside `Explorer` and is never graded or offered as Best here. Book and Miss use the game move at the branch point for the first trial move, then the previous trial move's grade when it has one. A trial grade is computed once per trial ply and kept, so it never changes on screen (a later Go deeper cannot regrade it). Grades show in the bubble and on the trial row's button with the main list's convention (badges for notable grades; Excellent, Good and Forced stay quiet but carry the grade in the label and tooltip). They never reach `moves`, counts, accuracy, graph, practice, trends or the cache; an e2e test compares the saved review byte for byte.
- Top choices come from a separate MultiPV 3 search, because MultiPV changed the trap's best move (see above): the best move and grades always come from the single-line search. It runs only while the Analysis drawer is open, after the single-line jobs, in the same lane (the single-line worker is released first, so only one worker searches at a time) and is cancelled like any other search. It is labelled "3-line search · depth N" with a tooltip explaining that the order can differ from Best here. `Engine` keeps only two lines and sets MultiPV once at start-up, so a small `LineSearch` session in `src/lib/top-lines.ts` reads all three lines itself; the lead may fold it into `Engine` later.
- Book and Miss continuity, grading, Resume and Escape are otherwise unchanged: Resume and Escape return to the exact main-game move, orientation and move-list scroll position.
- Layout of Best here: Best line and Play best are one group that wraps as a unit, right-aligned, so Play best never ends up alone on a new row. When the panel is narrower than 480 px (phones, portrait and landscape), Best here always takes its own row, even while the bubble says "Thinking…", so Play best stays in the same place while the player clicks through a line. Thinking and error text wrap instead of widening the bubble.
- The open Analysis drawer may now shrink below its usual maximum height (it scrolls, and its summary row stays visible). Without this, an expanded best line plus the open drawer pushed the move controls out of the fixed-height panel on a phone. The move list still gives up its height first, as before. An e2e test checks phone portrait (390×844), phone landscape (844×390), 1280×800 and 1920×1080 in this tallest state: no sideways scrolling, no overlap, nothing cut off.
- Top choices asks Stockfish for at most as many lines as there are legal moves. Stockfish prints only that many, so a position with one or two legal moves would otherwise never finish a depth.
