# trainer/content-kid checkpoint

Owner: KID pack author. Worktree `~/Desktop/free-chess-review-worktrees/trainer-content-kid`, branch `trainer/content-kid`. Owns only `src/trainer/repertoires/kid.*`, `scripts/trainer/drafts/kid.spec` and this file.

## State

- **Tree**: final in `kid.spec`. 709 positions, 358 cards, 195 leaves, 28 plies deep. Coverage passes everywhere; all owner moves within 50 cp at depth 20, no exceptions.
- **Texts**: all ideas and plans written. The texts for 2.Bg5, 2.Nc3, 2.e3, part of 2.Nf3 and all first moves other than 1.d4 came from two helper writers and were merged here.
- **Checks**: moves and pieces named in the texts were compared with the board by script; about 1,150 concrete lines from the plans were played out and run through the engine at depth 16. Plans that failed or were doubtful were rewritten and the new lines run again. Both chess reviews (first moves and 2.c4; 1.d4 without 2.c4) are applied.

## Choices a reviewer should know

- ...e5 against the Classical, h3, 5.Bd3 and the Fianchetto; ...c5 against 5.f3, 5.f4, the Averbakh and other early Bg5 lines.
- With a white pawn on c4 the d-pawn always goes to d6. When White plays Nc3 without c4, Black plays ...d5 (2.Nc3 d5, 2.Bf4 g6 3.Nc3 d5, 2.Nf3 g6 3.Nc3 d5, 2.Bg5 g6 3.Nc3 d5). That is not a Grunfeld, and 2...g6 there lost about 70 cp.
- London: without h3 ...Nh5 hunts the bishop; with h3 ...Nbd7, ...Qe8 and ...e5. With White's bishop on d3, ...h6 and ...g5 fails to Nxg5 and Qxh5, so those plans avoid ...g5.
- Colle: with a white pawn on c4 ...Nbd7, because d5 would hit a knight on c6; otherwise ...Nc6. The cards state this rule.
- Six leaves have 200 or more sample games (1.c4 Nf6 2.Nf3 g6; 2.e3 g6 3.Bd3 Bg7; 1.c4 Nf6 2.g3 g6 3.Bg2 Bg7; 1.g3 Nf6 2.Bg2 g6; 1.c4 Nf6 2.Nc3 g6 3.Nf3 Bg7; 1.b3 Nf6 2.Bb2 g6 3.e3 Bg7). They stop because Black's next moves are the same setup and the plan names them.

## Next step

A short second look at the texts changed after d20dae6, then the lead integrates.
