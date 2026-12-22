# Checkpoint: trainer UI (branch trainer/ui)

Owner: Trainer UI agent. Files: `src/entrypoints/trainer/`, `src/trainer/ui/`, `tests/e2e/trainer*.spec.ts` (not trainer-games, trainer-play, trainer-fair), `tests/e2e/trainer-helpers.ts`, `docs/screenshots/trainer-*.png`.

## State

- Last code commit: see `git log -1 -- src/trainer/ui src/entrypoints/trainer` on trainer/ui (T5: editor; T4 was 62b4144, T2 974d29b).
- Merged in: origin/trainer/main, trainer/shared (c204244, exports `notation`), origin/trainer/logic (f5d2dbe, full API incl. editor), origin/trainer/games (mountReport, mounted on Home).
- Screenshots are written only with `TRAINER_SCREENSHOTS=1` (helper `shot` in `tests/e2e/trainer-helpers.ts`).

## Done (T2)

- `trainer.html` (WXT entrypoint `src/entrypoints/trainer/`), dark theme with the review page palette, header with brand, link back to `review.html`, sound mute/volume.
- Home: one card per pack (side, name, positions, due, % learned, accuracy, a learned meter), Learn / Drill / Play it out, **Drill everything due**, Repertoire report slot (mounts `mountReport` from `src/trainer/games/index.ts` when that file exists in the build, found with `import.meta.glob`; otherwise a placeholder). "No repertoires yet" when no pack is built.
- Drill: `pickLine` (due first by default), opponent replies auto-played with sounds, correct move = sound + check + idea, wrong move = illegal sound, piece goes back, "Not your repertoire move", the move and its idea, `record(..., false)`; Hint 1 = `board.hint(from)`, Hint 2 = shows the move (a lapse is recorded on the first hint); Skip plays the move (lapse); line end shows the leaf plan, Next line (Space), Play it out button (goes to mode=play). One record per card per line.
- Drawer: options (due first, main lines only, include rare sidelines, pack or all; saved under `trainer.ui.v1`) and a compact tree of the active pack (click a move to drill lines through it).
- Deep links `?pack&path&mode`, every UCI segment checked against the pack edges (`walk`), no FEN accepted. Bad links fall back to Home with a notice.
- Keyboard: Escape = Home, Space = Next line, H = Hint.
- Test fixture (`src/trainer/ui/fixture.ts`): loaded only when no pack is built AND `trainer.fixture.v1` is true in storage (only the e2e tests set it).
- e2e `tests/e2e/trainer.spec.ts` (9 tests, all pass): home, correct move, wrong move, hints, line end + plan + Space, progress across reload, deep links, Escape + 1920 layout, 1280 fit. Tests derive expected moves from the built pack JSON (or the fixture), so they keep working once alapin.json lands.
- Screenshots: `docs/screenshots/trainer-{home,drill}-{1280,1920}.png`, `trainer-drill-end-1280.png`.

## Done (T4)

- Learn (`src/trainer/ui/learn.ts`): picks the first line with an unlearned card (or lines through a deep-link path, starting at that position), steps with ←/→/Home/End or the buttons, green arrow plus idea for each owner move (Learn only), opponent moves show their sample share, the owner may play the arrowed move on the board; at the end the plan, then **Play it back** (no arrows, trainer plays replies, wrong move corrected with a hint marker, Hint button) which records answers (`record`); Next line (Space).
- Play it out (`src/trainer/ui/playout.ts`): from the path (or the end of a main line from Home, or the drill's line end), strength picker over `LEVELS` (saved in `trainer.ui.v1` as `level`), `playReply` with an AbortController, Stop and review any time (also while Stockfish thinks), `gradePlay` list with grade and best move, Restart, tree drawer to pick another start.
- e2e: `tests/e2e/trainer-learn.spec.ts` (3) and `tests/e2e/trainer-playout.spec.ts` (3, records worker `postMessage` to check `UCI_LimitStrength` / `UCI_Elo` / depth for the chosen level). With trainer.spec.ts: 15 passed.

## Done (T5)

- Editor (`src/trainer/ui/editor.ts`, `?mode=edit`, reachable from each Home card's "Edit repertoire" and the report's edit links): navigates every stored edge (inactive and switched-off too), lists the moves at the position with their state (your move, stored alternative, share of games, off); **Use this move** (`edit`), playing a new owner move makes it active and runs `checkMove` (warning above 0.5 pawns, never blocks; the old move stays as a stored alternative), playing a new opponent move adds the reply, **Turn off / Turn on** (`toggleLine`), **Export PGN** (dialog with text, copy, download), **Import PGN** (dialog, readable errors, nothing stored on failure), **Reset** with a confirm dialog (`resetPack`, then reload the bundled pack). ←/→ step, Escape Home.
- `data.ts` calls `lib.loadPacks` directly; `app.ts` `open()` replaces the page's copy of a pack with the one passed in (report edits), so links into new moves validate.
- e2e `tests/e2e/trainer-editor.spec.ts` (5): alternative, engine warning, add reply + toggle (+ Home total drops, deep link through an off edge), PGN round trip + reset + bad PGN, bad edit link. All trainer specs: 20 passed. `npx vitest run tests/trainer`: 50 passed.

## Done (phase 1 of session 3)

- Merged origin/trainer/main and origin/trainer/logic (03c94c9 review fixes: candidates end a line where nothing survives the filters, empty paths dropped, dueToday streak reset, pruneCards); origin/trainer/games was already in. No conflicts.
- Empty repertoires: Drill shows "No lines to drill" (points to the drawer options and Edit repertoire), Learn shows "Nothing to learn here" with its buttons disabled, Play it out from Home starts from the opening position with a note, Home shows 0 positions. e2e `every line turned off` in trainer-editor.spec.ts (no page errors).
- innerHTML audit: every pack, PGN, idea, plan and error string reaches the DOM via textContent or `escape()`; the innerHTML templates only hold static markup and escaped names.
- Results: tsc clean, vitest 285 passed, trainer e2e 22 passed (incl. trainer-games).

## Done (T7 polish, session 3)

- Layout: < 900 px stacks the board over the panel; < 560 px tightens padding, icon-only "Game reviews" link, one-column options, wrapping editor rows. Checked by e2e at 390x844 and 768x1024 (every mode, drawer open, no sideways scroll), 1280x800 fit and 1920 (existing tests).
- Accessibility: coach bubble is `role=status aria-live=polite aria-atomic`, prompt `aria-live=polite`, move errors `aria-live=assertive`; tree rows, choice rows (now with their status) and icon buttons labelled; focus moves to the view heading (`h1[tabindex=-1]`, with a visually hidden mode name) after every route change, and `document.title` names the view; Home no longer renders over a newer route (`stale()`); editor dialogs keep Tab inside, Escape closes them only, focus returns to the opener.
- Keyboard: a "Type a move" box in every session (SAN or UCI, same path as a board move, readable error) so Drill, Learn, Play it out and the editor work without a mouse. Shortcuts via `shortcuts()` in session.ts ignore modifiers, open dialogs and text fields/selects/sliders: Drill H hint, S skip, Space next line, Escape home; Learn ←/→/Home/End, Space, H; editor ←/→; Escape in the move box only clears it. `aria-keyshortcuts` on the buttons.
- Reduced motion: CSS transitions/animations off, board animation off (shared board), opponent reply delay 60 ms instead of 450 ms (`replyDelay()`).
- Editor: Add/Edit idea on your active move (dialog, `edit(pack, path, uci, idea)`, '' removes), the idea shown under the row as text.
- e2e: new `tests/e2e/trainer-a11y.spec.ts` (7: 390 and 768 layouts, keyboard-only drill, Learn arrows + focus after route changes incl. back/forward, live regions + labels, dialog focus trap/return, reduced motion reply timing) and an idea test in trainer-editor.spec.ts. 390/768 screenshots are written with TRAINER_SCREENSHOTS=1 (`home-390`, `drill-390`, `home-768`, `drill-768`).

- Full `npm run verify` on trainer/ui at 8a2283e (through the lock): typecheck clean, vitest 285 passed, e2e 59 passed (30 trainer), exit 0.

- Review nits (ui+games review): Learn `nextLine()` returns if the view was torn down while saving; Drill Space acts only at a line end (or the empty/caught-up states), the Next line button title says it leaves a line without scoring the rest. e2e in trainer-a11y.spec.ts. Trainer e2e 31 passed, vitest 285.

- Report polish (lead request, after the Alapin preview): disabled primary buttons (Drill everything due, Check recent games) are neutral and outlined instead of muted green (style.css); games files changed in a separate commit for the games owner's review (section spacing, coverage table, aria-disabled + hint). e2e in trainer.spec.ts; screenshots retaken: trainer-home-{1280,1920,390,768}, trainer-report-1280. Trainer e2e 35 passed, vitest 314.

## Half-finished / waiting on others

- Screenshots in docs/screenshots still show the test fixture; retake with TRAINER_SCREENSHOTS=1 once alapin.json is in the build.

## Next step

Lead: after alapin.json is merged, run the trainer specs with TRAINER_SCREENSHOTS=1 to retake every trainer-*.png (now including the 390/768 ones). UI: T6.2 review-page link is the games/review owners'; remaining UI work is whatever the independent review of trainer/ui finds.
