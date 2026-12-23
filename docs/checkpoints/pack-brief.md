# Pack author brief

One author writes one pack. Read this, then `src/trainer/repertoires/alapin.pgn` for the tone and length of the texts, and `docs/OPENING_TRAINER.md` sections 3 and 4 for the rules.

## Ownership
- Yours: `src/trainer/repertoires/<id>.*`, `scripts/trainer/drafts/<id>.spec` and `docs/checkpoints/trainer-content-<id>.md`, in your worktree on your branch. Nothing else, and never `v14/*`.
- Commit and push after each batch of texts (about every 60). A usage limit can stop you at any moment; only pushed work survives. Each push says in your checkpoint what is done and the exact next step.

## Steps
1. **Read the tree.** `<id>.pgn` is already expanded from the spec with engine-sound moves. Judge every owner move as a strong club coach would: thematic, easy to remember, consistent across similar positions. `node scripts/trainer/draft.mjs <id> moves "e4 c6 d4"` shows the cached choices and what club players play. The engine sometimes picks odd moves (h4, a king walk); replace those with a natural move within about 35 cp by adding a `line:` or `main:` to the spec. Collect all changes, then run the tree once:
   `node scripts/heavy.mjs "<id>: tree" -- node scripts/trainer/draft.mjs <id> tree --engine`
   Text already written is kept. Two or three rounds at most.
2. **Check the moves at depth 20 before writing text.** `node scripts/trainer/validate.mjs --pack <id> --refresh`, then `node scripts/heavy.mjs "<id>: engine" -- node scripts/trainer/validate.mjs --pack <id> --engine`. An owner move more than 50 cp behind the best must be replaced through the spec. `<id>.exceptions.json` is only for established theory.
3. **Write the texts.** `draft.mjs <id> sheet` prints each owner move without an idea (`#ref`) and each leaf without a plan (`%ref`) with facts about the board. Write a notes file, one text per line, `#ref text` or `%ref text`, and merge it with `draft.mjs <id> text notes.txt`. `--under "e4 c6 d4"` limits the sheet to one branch.
4. **Check the texts.** `draft.mjs <id> claims` prints each text next to who stands on, attacks and defends every square it names. Read all of it and fix what is not true.
5. **Check the moves in the texts.** `node scripts/heavy.mjs "<id>: advice" -- node scripts/trainer/advice.mjs --pack <id> --engine`. Fix the text, not the check. Write lines out ("After ...Nxe4 Nxe4 Qxd4") instead of "take, then take back", so that the checker and the reader see the same board.
6. **Finish.** `node scripts/trainer/validate.mjs --pack <id>` passes offline and `npx vitest run tests/trainer/content.test.ts` passes. Update the checkpoint and push.

Engine work always goes through `heavy.mjs`; waiting for the lock is normal. Start it in the background and write texts meanwhile. Put temporary files in the scratchpad folder the lead gives you, not in the repo.

## Texts
- Idea: one short sentence (two at most) on why this move, for a player rated 1200 to 2000. Say what it does here, not a generality such as "develops a piece".
- Plan: two or three short sentences on the position at the end of the line: the pawn structure or the open file that matters, where the pieces go, what to aim for or watch.
- Trap: the reply's idea says how the trap works.
- **Every claim must be true on that board.** Earlier reviews found "hits the knight on c6" with no knight there, an attack running through the author's own pawn, and "wins a pawn" that is taken straight back. Use the facts in the sheet. When unsure, claim less.
- All text is original. Never copy from books, courses, websites or videos. No braces, no em dashes, no hype.
- Black moves are written with dots (...Nf6), White moves without (Nf3).

## Report to the lead
Commit hash; positions, cards, depth; exceptions with reasons; lowest coverage; the main lines, one line each; anything the tool lacked.
