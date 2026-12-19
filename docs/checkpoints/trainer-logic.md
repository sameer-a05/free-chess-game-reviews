# Checkpoint: trainer/logic

Last code commit: 0e838f4 (run `git log -1 origin/trainer/logic` for this note's own commit).

## Done

The whole Logic API from `docs/TRAINER_CONTRACTS.md` is in `src/trainer/lib/index.ts`, with the
exact contract signatures:

- Graph: `key`, `lines`, `pathTo`, `cards` (src/trainer/lib/graph.ts).
- Drill and history: `pickLine`, `loadHistory`, `record`, `dueToday`, `progress`
  (scheduler.ts). Scheduler parameters are documented at the top of scheduler.ts.
- Editor (T5): `loadPacks`, `edit`, `toggleLine`, `resetPack` (overlay.ts).
- PGN: `exportPgn`, `importPgn` (pgn.ts). Format is described at the top of pgn.ts.

Tests: 34 in `tests/trainer` (graph 4, scheduler 11, editor 11, pgn 6, plus the lead's
fair-play 2). They cover intervals growing, ease after lapses, lapse retry, due order, the
new-card tier, transposition cards, weighted picks with an injected random, trap share,
main-only and include-rare filters, choosing an alternative, adding an owner move and an
opponent reply, toggle, reset, overlay merging, an overlay surviving a bundled update, lenient
application of junk overlays, concurrent edits, PGN round trip (White and Black), importing
ordinary PGN, rejected imports, the stale-review guard and dueToday idempotence.
`npx tsc --noEmit` is clean.

Full `npm run verify` at f5d2dbe (through heavy.mjs): typecheck, 262 unit tests and build passed; e2e 28/29, with the one failure in `tests/e2e/auto-review.spec.ts:103` (no trainer code involved). That spec then passed 18/18 with `--repeat-each 3`, so it is flaky, not a regression.

## Behaviour notes for UI and games

- Call `loadPacks(packs)` once at start-up with the bundled packs from `src/trainer/packs.ts`;
  it registers them as the base that edits diff against (falls back to `packById`).
  `edit`/`toggleLine`/`importPgn` return the new effective pack; replace your copy with it.
- `edit` at an owner position makes the move active (stored alternative or new move). At an
  opponent position it adds the reply (or switches it back on). Added replies get a sample
  weight of 10% of the position's bundled sample so they are drilled and not filtered as rare.
  It throws `Error` with a user-facing message for an unknown path, an illegal move, or a move
  that repeats an earlier position. The engine warning (0.5 pawns) is the UI's job via
  `checkMove` from `src/trainer/play.ts`.
- `toggleLine(pack, path, false)` switches off the last edge of `path`; lines through it leave
  the drill but stay visible to editor navigation (`walk`, `nodeAt` follow every stored edge).
- Hints: record the answer as `record(key, uci, false)`; a lapse is due again in 10 minutes.
- Stale reviews: a card remembers its move. After an edit changes the move at a position, the
  old card is not due, not learned, and the next answer starts a new card. No cleanup needed.
- `dueToday(items)` ignores items whose game id was processed in an earlier call; several
  items from one game in one call are all applied.
- `importPgn` merges (it never deletes): new moves are added, the PGN's main owner move becomes
  active, comments replace ideas/plans. It rejects illegal moves, custom start positions,
  another pack's `FCRPack` tag, two active owner moves for one position, and loops, and stores
  nothing in that case. Error messages are readable sentences for the UI.
- Pick order with `dueFirst`: most overdue card's lines, then lines with a new card, then all.

## API additions (beyond the contract, all pure unless noted)

graph.ts: `ROOT`, `side(pos)`, `isOwner(pack, pos)`, `active(node)`, `play(pos, uci)` →
`{san, next}|undefined`, `walk(pack, path)` → position key, `nodeAt(pack, path)`,
`candidates(pack, options)` (lines with probability and prompts), `targets(pack)` (owner key →
move), `replyWeight(edge, sample)`, `validatePack(pack, legal?)`, `TRAP_SHARE`, `RARE_SHARE`.

scheduler.ts: `HISTORY_KEY`, `DAY`, `RETRY`, `ease(lapses)`, `emptyHistory()`,
`schedule(card, uci, correct, now)`, `isDue(history, key, uci, now?)`,
`isNew(history, key, uci)`, `totalDue(packs, history, now?)`, `pickDue(packs, history, now?)`,
`mostOverdue(lines, history, now)`, `weighted(lines, random)`.

overlay.ts: `Overlay` type, `OVERLAY_PREFIX`, `ADDED_SHARE`, `emptyOverlay`, `isEmptyOverlay`,
`sanitizeOverlay`, `edgeId(pos, uci)`, `applyOverlay(base, overlay)`, `diffOverlay(base, pack)`,
`editPack(pack, path, uci, idea?)`, `togglePack(pack, path, enabled)`, `reaches(pack, from, to)`,
`updatePack(pack, change)` (async, locked read-modify-write).

pgn.ts: `parsePgn(text)`, `mergePgn(pack, pgn)`, types `ParsedPgn`, `PgnMove`.

## Half-finished

Nothing.

## Next step

Wait for integration feedback from UI and games. If the lead wants an `Overlay` type or an
"added" flag on `Edge` in types.ts, move it there and re-export.
