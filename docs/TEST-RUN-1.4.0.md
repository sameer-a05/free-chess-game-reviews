# Full test run for 1.4.0

**Test `f12bcbc6ad594bbe5605ea4e911eb1507ab5fc54` on `trainer/release`.** It replaces the `trainer/finish-140` candidate (`b5e7099`): that one still contains opening advice that the later chess reviews found to be wrong. All of its own corrections are included here.

Packs: Alapin 275 cards, Vienna 466, Fantasy 273, King's Indian 358, Caro-Kann 338. All five pass `npm run trainer:validate`, and type checking passes. **Not run on this commit:** the full unit suite, the browser tests and the packaged ZIP.

Vienna texts are still being corrected. That changes only `src/trainer/repertoires/vienna.*`, so results for the rest of the extension stay valid. After it, only the validator, the unit tests and `trainer-packs.spec.ts` need a rerun.

## Run

Node.js 24 and npm, in a fresh checkout of the commit above. On the Mac that also runs the engine checks, start each long command through the shared lock so they don't slow each other down: `node scripts/heavy.mjs "astra: verify" -- npm run verify`.

```sh
npm ci
npx playwright install chromium
npm run verify
```

`verify` stops at the first failing step. Its steps are type checking, unit tests, the repertoire validator, the production build and the browser tests. Keep the computer awake: sleep makes browser tests time out.

Then test the packaged extension, with the ZIP extracted to a new folder that has `manifest.json` at its root:

```sh
npm run zip
EXTENSION_DIR=/path/to/extracted npx playwright test tests/e2e/trainer-packs.spec.ts tests/e2e/review.spec.ts
```

## Reading the result

- `tests/e2e/auto-review.spec.ts:103` is known to be flaky. Rerun it once. A second failure is a real one.
- `tests/e2e/trainer-packs.spec.ts` plays one full drill in each of the five repertoires.
- The run rewrites pictures in `docs/screenshots`. Discard those with `git checkout -- docs/screenshots`.

Report the commit tested, passed and failed counts per step, and the full error text of each failure. Don't merge or submit anything to the Chrome Web Store.
