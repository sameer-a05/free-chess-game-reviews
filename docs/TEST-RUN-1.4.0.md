# Full test run for 1.4.0

Run this on the exact commit that is to be released. Results are in [STATUS](../STATUS.md).

## Run

Node.js 24, npm and `openssl`, in a fresh checkout. On a Mac that also runs engine checks, start each long command through the shared lock so they don't slow each other down: `node scripts/heavy.mjs "release: verify" -- npm run verify`.

```sh
npm ci
npx playwright install chromium
npm run verify
```

`verify` stops at the first failing step. Its steps are type checking, unit tests, the repertoire validator with the explanation checker, the production build and the browser tests. Keep the computer awake: sleep makes browser tests time out.

Then test the packaged extension, with the ZIP extracted to a new folder that has `manifest.json` at its root:

```sh
npm run zip
EXTENSION_DIR=/path/to/extracted npx playwright test tests/e2e/trainer-packs.spec.ts tests/e2e/review.spec.ts
```

## Reading the result

- No test is known to be flaky. The old "Failed to fetch" in `auto-review.spec.ts` was a test fault and is fixed; the cause is in [DECISIONS](../DECISIONS.md). Treat any failure as real and keep its full text.
- `tests/e2e/trainer-packs.spec.ts` plays one full drill in each of the five repertoires. `tests/e2e/review.spec.ts` reviews one game.
- The run rewrites pictures in `docs/screenshots`. Discard those with `git checkout -- docs/screenshots`.

## By hand, in normal Chrome

Chess.com refuses automated browsers, so these two need a person:

1. Automatic review on: finish a game, or open a recent finished one, and check that the review opens by itself.
2. Automatic review off: open a finished game and select **Free Review**.

Report the commit tested, passed and failed counts per step, and the full error text of each failure. Don't submit anything to the Chrome Web Store.
