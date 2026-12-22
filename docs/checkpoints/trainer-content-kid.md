# trainer/content-kid checkpoint

Owner: KID pack author. Worktree `~/Desktop/free-chess-review-worktrees/trainer-content-kid`, branch `trainer/content-kid`. Owns only `src/trainer/repertoires/kid.*` and this file.

## State

- **Done**: pack skeleton `kid.pgn` (headers, 1.d4 Classical main line to move 14), popularity refreshed, JSON built.
- **Half-finished**: everything else (coverage at 1.d4 trunk, other White systems, 1.c4, 1.Nf3, other first moves). No engine records yet.
- **Waiting on**: `[Exclude "e2e4"]` header support from trainer/content (lead will message); until then the start-position coverage check fails because of 1.e4 only.
- **Next step**: fill the 1.d4 Nf6 2.c4 g6 3.Nc3 Bg7 4.e4 d6 trunk (f4, f3, Bd3, h3, Be2, Bg5, Be3), then 3.Nf3 / g3 / Bg5 / Bf4 / e3, then anti-KID (London, Trompowsky, Torre/Colle, 2.Nf3), then 1.c4, 1.Nf3, rare first moves.

Pipeline: `node scripts/trainer/build.mjs --pack kid`; `node scripts/trainer/validate.mjs --pack kid --refresh`; engine through the lock: `node scripts/heavy.mjs "kid author: engine" -- node scripts/trainer/validate.mjs --pack kid --engine`.
