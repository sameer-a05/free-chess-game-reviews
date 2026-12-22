# Full test run for 1.4.0

**Test `b5e70995f9c1fd3cc7e8ae367809dbf507dd832c` on `trainer/finish-140`.** All five repertoires are together there. The previous trainer/release run covered only Alapin. Type checking, 319 unit tests and all five pack validations passed on this candidate. The full production browser and extracted ZIP checks are still pending.

## Run

Node.js 24 and npm, in a fresh checkout of the candidate above.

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
