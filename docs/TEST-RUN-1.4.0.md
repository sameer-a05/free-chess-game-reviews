# Full test run for 1.4.0

**Current candidate: `caddbab6f03e0af0a82196873edeb855e7366e22` on `trainer/release`.** It is `50baf49` (five final packs) plus trainer/astra-fixes `72fd2ae` and trainer/astra-store `d96ff36`.

| Check | Result | Run on |
|---|---|---|
| Browser suite | 79 of 79 | `72fd2ae` (reported by Astra) |
| Browser suite, original candidate | 71 of 72; the accessibility test timed out reading 770 labels and was rewritten | `f12bcbc` (reported by Astra) |
| Unit tests | 326 of 326 | `caddbab` |
| Pack validation | 5 of 5 | `caddbab` |
| Production build, five full drills, games report | 11 of 11 | `caddbab` |
| Five full drills on the extracted ZIP | 6 of 6 | `caddbab` |

**Open:** `tests/e2e/auto-review.spec.ts:103` passed in the full run but failed its repeat with "Failed to fetch". It must be explained, as a test problem or an app problem, before the merge into `main`.

The only differences between `72fd2ae` and the candidate are 78 Vienna texts, documents and store images.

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
