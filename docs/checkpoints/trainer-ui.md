# Checkpoint: trainer UI (branch trainer/ui)

Owner: Trainer UI agent. Files: `src/entrypoints/trainer/`, `src/trainer/ui/`, `tests/e2e/trainer*.spec.ts` (not trainer-games, trainer-play, trainer-fair), `tests/e2e/trainer-helpers.ts`, `docs/screenshots/trainer-*.png`.

## State

- Last code commit: see `git log -1 -- src/trainer/ui src/entrypoints/trainer` on trainer/ui (T2: trainer page, Home and Drill).
- Merged in: origin/trainer/main, origin/trainer/shared, origin/trainer/logic (398fdc9).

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

## Half-finished / waiting on others

- `notation` from `src/ui/move-list.ts` is not exported yet (lead request). `src/trainer/ui/notation.ts` uses it when exported, else plain SAN.
- `loadPacks` overlay (logic) not in the barrel yet; `data.ts` calls it when present.
- Learn, Play it out and edit modes route back Home with "coming in the next update".

## Next step

T4: `src/trainer/ui/learn.ts` (walk a line, idea per owner move, green arrow via `board.annotate(undefined, [uci])`, arrows to step, then replay from memory) and `src/trainer/ui/playout.ts` (`playReply` with `LEVELS` picker, Stop, `gradePlay` review), wire in `app.ts`, tests in `tests/e2e/trainer-learn.spec.ts` and `tests/e2e/trainer-playout.spec.ts`.
