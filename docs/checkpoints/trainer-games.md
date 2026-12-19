# Checkpoint: trainer/games (games integration agent)

Last code commit: 7a0910f (Games: repertoire report, archive snapshot, auto-due cards and matchGame messages). Branch also contains merges of origin/trainer/main, trainer/shared and origin/trainer/logic (398fdc9, for `dueToday`).

## Done
- `src/trainer/games/index.ts`: `mountReport(root, packs, open, check?)` and re-export of `matchGame` (contract signatures; `check` defaults to `checkMove` and exists for tests).
- `src/trainer/games/report.ts` (pure): `gameFor`, `matchGame`, `reportFor`, `line`, `fenAfter`, `numbered`. Coverage per color = covered (6 full moves = 12 plies in book, or the line or game ended in book) + early (someone left before ply 12) + outside (first move or first reply not in any pack of that color). Departure kinds `opening` (owner's own first move as White off-book, counted outside, not listed), `gap`, `opponent`, `owner`.
- `matchGame` messages: "You left your repertoire on move 4 (played 4.Bc4, your line is 4.fxe5).", "Your opponent left your repertoire on move 5 (played 5...Bg4).", "The game stayed in your repertoire until it ended on move N.", "You followed your repertoire to the end of the line on move N." Path = route up to the first deviation; with no deviation, the last owner decision.
- `src/trainer/games/archives.ts`: Chess.com via existing `recentGames` (current + previous month, max 100); Lichess via `https://lichess.org/api/games/user/<name>` NDJSON (max 100, standard, finished, no set-ups), covered by the existing `https://lichess.org/*` host permission.
- `src/trainer/games/store.ts`: snapshot `trainer.games.v1` = `{ lichess?, accounts?, updated?, games: {id, color, moves (<= 40 plies UCI), end?}[] }`, max 200 games, no player names. `refresh(packs)` only on button press, throws `NoAccountError` with no request when no account; one failing site becomes a warning; changed account drops its old games; calls `dueToday(report.due)` (idempotent by game id).
- `src/trainer/games/suggest.ts`: `suggest(gap, check, signal)` keeps the owner's most played move after the gap if `checkMove` loss <= 0.5, else Stockfish's best. `extend(pack, path, moves)` uses logic's `edit` when it is exported from `src/trainer/lib`, otherwise returns `added: false` and the report opens the editor at the in-pack position.
- UI: compact card (summary per color, last checked, Check recent games) + `<details>` Detailed report (coverage table, uncovered replies with Add a line, opponent departures with Add this reply, owner departures with Drill, optional Lichess username form). textContent only. Styles in `report.css` (scoped `.games-report`).
- Tests: `tests/trainer/games-report.test.ts`, `games-archives.test.ts`, `games-suggest.test.ts` (16 tests), fixtures in `games-fixtures.ts`. `npx vitest run tests/trainer` 28/28, `tsc --noEmit` clean.

## Half-finished
- e2e `tests/e2e/trainer-games.spec.ts`: waits for the trainer page (`src/entrypoints/trainer/`, branch trainer/ui) and at least one built pack (`src/trainer/repertoires/*.json`, branch trainer/content). Neither is on origin yet.
- `extend` switches to logic's `edit` automatically once exported; replace the shim with a direct import then.

## Next step
1. `git fetch && git merge origin/trainer/ui origin/trainer/content` when they push the trainer page and a pack.
2. Write `tests/e2e/trainer-games.spec.ts`: intercept `https://api.chess.com/pub/player/<name>/games/**` and `https://lichess.org/api/games/user/**` with fixture records (see `tests/trainer/games-fixtures.ts`), save the username via storage, open `/trainer.html`, press Check recent games, assert numbers, the Drill link and that no archive request happens before the click or without an account. Run through `node scripts/heavy.mjs "games: e2e" -- npx playwright test tests/e2e/trainer-games.spec.ts` after a build.
