# trainer/content: Vienna pack checkpoint

Owner: content agent (Vienna author). Worktree `~/Desktop/free-chess-review-worktrees/trainer-content`, branch `trainer/content`. Files: `src/trainer/repertoires/vienna.*` and this note.

## State

- **Done**: tree, depth-20 records for all 466 White moves (no exceptions), all ideas and plans, tactical check of the texts.
- `validate.mjs --pack vienna` passes offline: 926 positions, 466 cards, 225 leaves, max depth 33 plies; lowest coverage 90.6% (3.f4 d6 4.Nf3). `content.test.ts` passes.
- **Tactical check**: moves named in the texts were played out at depth 14 to 16, including each plan's moves against Black's likely replies; 78 texts were corrected. This is an engine check by the author, not an independent review of the whole pack.
- **Next step**: integration by the lead.

## System choices (depth-20 Stockfish, cp for White; sample = Lichess Nov 2026 1400-2000)

- 1.e4 e5 2.Nc3 (16,683 games). Black's replies covered: 2...Nc6 (39.6%), 2...Nf6 (26.4%), 2...d6 (12.1%), 2...Bc5 (9.6%), 2...Bb4 (3.9%), 2...c6 (3.5%) = 95.1%.
- vs 2...Nf6: 3.f4, the Vienna Gambit (-13 vs 3.Nf3 +11, inside the 50 cp limit). 3...d5 4.fxe5 Nxe4 5.Nf3 (best, -14; 5.Qf3 -18, 5.d3 -54); 3...exf4 4.e5 (+57); 3...d6 4.Nf3 (+29); 3...Nc6 4.fxe5 Nxe5 5.d4 (+169); 3...Bb4 4.fxe5 (+406).
- vs 2...Nc6: 3.Bc4 (+6 vs 3.Nf3 +10). 3...Nf6 4.d3 (+13); 3...Bc5 4.d3 (+11; transposes to 3...Nf6 4.d3 Bc5 after ...Nf6).
- vs 2...d6: 3.d4 (engine best, +43, and only 111 sample games after it).
- vs 2...Bc5: 3.Nf3 (best, +22; 3.Qg4 is -42).
- vs 2...Bb4: 3.Nf3 (best, +38).
- vs 2...c6: 3.d4 (best, +61).

## Choices made while building the tree

- 3.Bc4 Bc5 4.d3 replaces 4.Qg4 as the lead asked. After 4...d6 it is 5.Na4, because 5.f4 Bxg1 6.Rxg1 Qh4+ is about -97.
- 2...Nc6 3.Bc4 Bb4 keeps 4.Qh5: the natural 4.Nge2 was about 60 cp worse at depth 20.
- 2...Bb4 3.Nf3 Bxc3 is met by 4.dxc3, chosen as the easier plan.
- 2...d6 3.d4 Nc6 4.Bb5 transposes to the 3...exd4 main line.
- 7.Nd5 Qd7 in the 4...Qe7 trap: 8.exd6+ Be7 9.Nxc7+, since 8.Nxc7+ at once was 1.18 worse.
