# trainer/content checkpoint

Owner: content agent. Worktree `C:\Users\sameer\Downloads\trainer-content`, branch `trainer/content`.

## State

- Done: PGN compiler `scripts/trainer/build.mjs` (convention documented at the top of the file), validator `scripts/trainer/validate.mjs` (offline default, `--refresh`, `--engine`, `--pack`, `--verbose`), type declarations for both, unit tests `tests/trainer/content.test.ts` (20 passing).
- Half-finished: Alapin pack `src/trainer/repertoires/alapin.pgn` not started yet.
- Next step: write the Alapin PGN, run `--refresh` once the lead's 1 GB sample is in `scripts/trainer/sample.json`, then `node scripts/heavy.mjs "content: alapin engine" -- node scripts/trainer/validate.mjs --pack alapin --engine`.
