# trainer/content-caro checkpoint

Owner: Caro-Kann pack author (Black). Worktree `~/Desktop/free-chess-review-worktrees/trainer-content-caro`, branch `trainer/content-caro`. Owns only `src/trainer/repertoires/caro.*`, `scripts/trainer/drafts/caro.spec` and this file.

## State

- **Done**: move tree, depth-20 engine records, all ideas and plans, claims read against the board. Offline validation and `tests/trainer/content.test.ts` pass. 559 positions, 281 cards, 166 leaves, no exceptions; lowest coverage 90.5% (positions with 200+ games).
- **Next step**: the chess reviewer checks the pack; fix the findings through the spec (moves) or `draft.mjs caro text` (texts).

## Systems chosen

- Advance 3.e5 Bf5: ...e6 and ...c5 against every setup. Main lines 4.Nf3 (5.Be2 and 5.Bd3), 4.Bd3, 4.h4 h5.
- Exchange: knight on f3, then ...Bg4 (h3 Bxf3); no knight there, then ...Bf5; 4.Bd3 Nc6 5.c3 Nf6 6.Bf4 Bg4, and ...e5 when White does not cover e5.
- Panov: ...Nf6, ...e6, ...Be7, ...Nxd5; ...dxc4 only after the bishop has left f1.
- Classical 3.Nc3 and 3.Nd2: 4...Bf5. Fantasy: 3...e6 and ...Bb4. Two Knights: 3...Bg4 4.h3 Bxf3.
- Second moves 2.Nf3, 2.Nc3, 2.Bc4, 2.f4, 2.c4, 2.d3: always 2...d5.
- Traps: Advance 4.f4 e6 5.g4 Qh4+; Exchange 4.Bd3 Nc6 5.Nf3 Bg4 6.h3 Bxf3 and ...Nxd4; Fantasy 4.Be3 dxe4 5.fxe4 Qh4+.

## Leaves with 200+ sample games, on purpose

They keep the pack near the card budget; the plan covers the next moves.

- 2.d3 d5 3.exd5 cxd5 (428), 2.Bc4 d5 3.exd5 cxd5 4.Bb5+ Bd7 (324), 2.Nf3 d5 3.exd5 cxd5 4.Bb5+ Bd7 (220): quiet, no threats.
- Advance 4.f4 e6 5.Nf3 c5 (234), Exchange 5.Nc3 Bg4 6.Be2 e6 (220): the usual setup follows.
- 2.c4 d5 3.cxd5 cxd5 4.exd5 Nf6 5.Nc3 Nxd5 (200): the pawn is regained.
