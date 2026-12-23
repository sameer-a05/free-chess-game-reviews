# Full test run for 1.4.0

**Test `50baf4974da5074a6c3934b159041fef96c38d6f` on `trainer/release`.** All five packs are final here. If you already started on `f12bcbc`, finish that run: the only difference is 78 Vienna texts. Then rerun just `npm run trainer:validate`, `npm test`, `npm run build` and `npx playwright test tests/e2e/trainer-packs.spec.ts` on this commit. Don't use `trainer/finish-140`: it still contains opening advice that later chess reviews found to be wrong. Its own corrections are all included here.

Packs: Alapin 275 cards, Vienna 466, Fantasy 273, King's Indian 358, Caro-Kann 338. All five pass `npm run trainer:validate`, and type checking passes. **Not run on this commit:** the full unit suite, the browser tests and the packaged ZIP.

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
