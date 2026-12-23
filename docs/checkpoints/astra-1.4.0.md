# Free Chess Review 1.4.0 · Astra test and review handoff

> **Later change.** The one-click test described here was replaced before the release, because its fake response still depended on the fault it was working around. The cause and the final test are in [DECISIONS](../../DECISIONS.md), under Release 1.4.0.

The original [f12bcbc](https://github.com/sameer-a05/free-chess-game-reviews/tree/f12bcbc6ad594bbe5605ea4e911eb1507ab5fc54) run was **71 passed, 1 failed** in Chromium. All five full drills passed. **All 8 checks passed on the extracted ZIP**. The separate repeat of the known flaky one-click test failed after passing in the suite. The two original errors are reproduced in full below. Results from subsequent work are separate.

## What ran

I used the [release test instructions at 2b13331](https://github.com/sameer-a05/free-chess-game-reviews/blob/2b133318198737f1a225a0457b08ccd0be32b9d4/docs/TEST-RUN-1.4.0.md). All three checkouts started at `f12bcbc6ad594bbe5605ea4e911eb1507ab5fc54` on `trainer/release`. The release test used a detached checkout. No changes to the opening packs, release branches or store listing were published.

The environment was Linux x86-64 with Node 24.22.3, npm 11.19.1, Playwright 1.66.0 and Chrome for Testing 160.0.8195.19. The browser suite loaded the production extension with two workers, fresh profiles, mocked game services and external traffic blocked. These checks cover the included content and offline browser behavior. They do not establish live service availability or verify Vienna edits made after this commit.

| Original checkout | Passed | Failed | Evidence |
| --- | ---: | ---: | --- |
| `npm ci` | 1 | 0 | 149 packages. Deprecation warning for chessground 9.2.1 |
| `npx playwright install chromium` | 1 | 0 | Browser available |
| Type checking | 1 | 0 | WXT preparation and TypeScript |
| Unit tests | 319 | 0 | 30 files |
| `npm run trainer:validate` | 5 | 0 | All 1,710 cards across the five packs |
| Production build | 1 | 0 | Chrome Manifest V3 |
| Full browser suite | 71 | 1 | 72 run, 0 skipped. `npm run verify` exited 1 |
| `npm run zip` | 1 | 0 | Built a test package from the original checkout |
| Fresh extraction and manifest check | 1 | 0 | Root manifest identified Free Chess Review 1.4.0, MV3 |
| ZIP · `trainer-packs.spec.ts` | 6 | 0 | Pack list and one full line per pack |
| ZIP · `review.spec.ts` | 2 | 0 | Guided review and reopening from cache |
| Separate repeat of `auto-review.spec.ts:103` | 0 | 1 | Original suite passed this case. The required extra run failed |

Card counts were Alapin 275, Vienna 466, Fantasy 273, King's Indian 358 and Caro-Kann 338. A full line per pack exercises a representative path through each opening. The validator covers the full collection.

## Why the two checks needed attention

1. **Accessible names.** The test had already checked the coach live regions and the tree buttons. It exhausted 180 seconds reaching the 770th visible button, making several browser round trips for each control. The revised test checks all the same labels in two browser reads, with no increase to the timeout. It passed **1/1 in 3.6 seconds** on the unchanged extracted package.
2. **One-click review.** The original suite passed this case, then the isolated repeat showed a **Failed to fetch** alert instead of the player. This is consistent with the new extension tab starting a request before Playwright can intercept it. The test profile blocks real network access. The repeat failure remains recorded separately.

## Results after fixes

| Checkout and change | Passed | Failed |
| --- | ---: | ---: |
| [72fd2ae](https://github.com/sameer-a05/free-chess-game-reviews/commit/72fd2ae82250e6f326d66ba827c85e95cd805c33) · Type checking | 1 | 0 |
| Unit tests, 30 files | 326 | 0 |
| Pack validation | 5 | 0 |
| Production build | 1 | 0 |
| Full browser suite, including all five drills and the batched label check | 79 | 0 |
| Unchanged original ZIP · batched label check | 1 | 0 |
| Unchanged original ZIP · synchronized one-click test, six fresh profiles | 6 | 0 |
| [65808fd](https://github.com/sameer-a05/free-chess-game-reviews/commit/65808fd429c775695b4fedf4392cc2e887259454) · type checking after the test-only change | 1 | 0 |
| Same application build · entire auto-review spec after the test-only change | 6 | 0 |

The full fixes run finished with exit code 0. Only the one-click test changed afterward. The final test holds the archive client's Web Lock while the new tab receives a mock monthly archive. It requires the correct game and player, exactly one request to the expected monthly endpoint, no background archive fetch and no Retry click. The production one-click flow is unchanged. The grouped run and six repetitions verify this path with a fixture. A live Chess.com request remains outside the scope of the offline suite.

### Development checks

- Three new account tests reproduced the bugs before the fix (8 passed, 3 failed), then all 11 passed.
- A first draft of the one-click test checked the final URL before releasing the lock (0 passed, 6 failed). It still included `&type=live` while loading.
- Moving the assertion after release passed 6/6 against the original ZIP. Using only the lock still produced a **Failed to fetch** alert once in a grouped run (5 passed, 1 failed). The final version supplies the fixture directly in the review tab to remove this dependency on browser routing. See the log archive for the complete development runs.

## Trainer code review

Reviewed the trainer and entrypoint changes from `main` at `2df98ad` to the pinned candidate. Changes are on `trainer/astra-fixes`. No repertoire files were edited.

| Issue and impact | Change | Regression coverage |
| --- | --- | --- |
| A previous account's games could appear after changing usernames. A late response could replace a newer report. | Read the snapshot and account together, filter by player, refresh open reports on account changes and reject stale results. Clarified which explanation action sends data to OpenAI. | `games-archives.test.ts`, `trainer-games.spec.ts`, `ai.spec.ts` |
| A personal edit at a shared position could overwrite the schedule for a different expected move. Damaged entries could prevent good cards from loading. | Preserve existing keys and store separate schedules for conflicting moves. Ignore malformed entries without discarding valid answers. | `scheduler.test.ts` |
| The due counter could go stale. Filters could hide due lines and keep a global drill running after the user caught up. | Update counts in place, handle the retry timer and drill all due lines. Restore switching repertoires at the next line in regular drills. | `trainer.spec.ts` |
| Failed editor saves left the board out of sync. Analysis could outlive navigation and a 51-centipawn loss could round down to 50. | Restore the saved board after failure, stop stale callbacks and use full precision for the threshold. | `trainer-editor.spec.ts`, `games-suggest.test.ts` |
| Hints depended on color. Automatic replies and failed writes could go unannounced. A completed lesson still allowed moves. | Name the square, announce replies, preserve a save error as an alert and lock a finished lesson. | `trainer.spec.ts`, `trainer-learn.spec.ts`, `trainer-a11y.spec.ts` |

## Store handoff

[trainer/astra-store at d96ff36](https://github.com/sameer-a05/free-chess-game-reviews/tree/d96ff36ca33b22289e13e7f60cb420dec32292ed/docs/store/1.4.0) contains five 1280 × 800 PNGs, the 440 × 280 promo PNG and its editable SVG, and listing text. The screenshots use the pinned production build. The popup is enlarged over the trainer tab and the home view is zoomed out to fit all five packs.

[STORE.md](https://github.com/sameer-a05/free-chess-game-reviews/blob/d96ff36ca33b22289e13e7f60cb420dec32292ed/docs/STORE.md) covers permissions, reviewer steps, updates and switching from unpacked installs. [PRIVACY.md](https://github.com/sameer-a05/free-chess-game-reviews/blob/d96ff36ca33b22289e13e7f60cb420dec32292ed/docs/PRIVACY.md) describes trainer storage and limits, archive lookups, session data and the optional OpenAI request. Check that the public privacy link serves the revised policy and that the home image still matches the final counts before submission.

## Release owner checks

- For Vienna text changes alone, rerun `npm test`, `npm run trainer:validate`, `npm run build` and `npx playwright test tests/e2e/trainer-packs.spec.ts`.
- If integrating application changes, run `npm run verify` on the combined tree. Build the final ZIP with its checksum, extract to an empty directory and run the two package specs again with `EXTENSION_DIR` set to the directory containing `manifest.json`. The original test package predates both the fixes and final Vienna edits.
- No branch was merged into the release. Nothing was submitted to the Chrome Web Store.

## Original failure output

### Full verification

```text
  1) tests/e2e/trainer-a11y.spec.ts:121:1 › coach messages and results are announced through live regions

    Test timeout of 180000ms exceeded.

    Error: locator.getAttribute: Target page, context or browser has been closed
    Call log:
      - waiting for locator('button:visible').nth(769)


      135 |   for (const button of await page.locator('.tree button').all()) expect(await button.getAttribute('aria-label')).toBeTruthy()
      136 |   for (const button of await page.locator('button:visible').all()) {
    > 137 |     const name = ((await button.getAttribute('aria-label')) ?? (await button.innerText())).trim()
          |                                 ^
      138 |     expect(name, await button.evaluate((b) => b.outerHTML.slice(0, 80))).not.toBe('')
      139 |   }
      140 | })
        at /workspace/work/astra-test-f12/tests/e2e/trainer-a11y.spec.ts:137:33

    Error Context: test-results/trainer-a11y-coach-message-edde7-ounced-through-live-regions/error-context.md
```

### Required one-click repeat

```text
  1) tests/e2e/auto-review.spec.ts:103:1 › turning auto-review off stops automatic lookups and preserves the one-click button

    Error: expect(locator).toHaveText(expected) failed

    Locator: locator('#Black strong')
    Expected: "Goi_Manne"
    Timeout: 10000ms
    Error: element(s) not found

    Call log:
      - Expect "toHaveText" locator('#Black strong') with timeout 10000ms
      - waiting for locator('#Black strong')


      125 |   await expect(black.or(blocked)).toBeVisible()
      126 |   if (calls.length === 0 && await blocked.isVisible()) await review.locator('#retry').click()
    > 127 |   await expect(black).toHaveText('Goi_Manne')
          |                       ^
      128 |   expect(calls).toHaveLength(1)
      129 | })
      130 |
        at /workspace/work/astra-test-f12/tests/e2e/auto-review.spec.ts:127:23

    Error Context: test-results/auto-review-turning-auto-r-8218f-serves-the-one-click-button/error-context.md
```

### Intermediate grouped run with the lock alone

```text
  1) tests/e2e/auto-review.spec.ts:103:1 › turning auto-review off stops automatic lookups and preserves the one-click button

    Error: expect(page).toHaveURL(expected) failed

    Expected: "chrome-extension://nbjjfgaflncnligcmkciefnkkmpjcojk/review.html?gameId=100122095751"
    Received: "chrome-extension://nbjjfgaflncnligcmkciefnkkmpjcojk/review.html?gameId=100122095751&type=live"
    Timeout:  10000ms

    Call log:
      - Expect "toHaveURL" with timeout 10000ms
        23 × locator resolved to <html lang="en">…</html>
           - unexpected value "chrome-extension://nbjjfgaflncnligcmkciefnkkmpjcojk/review.html?gameId=100122095751&type=live"


      135 |   await unlock.evaluate((release) => release())
      136 |   await unlock.dispose()
    > 137 |   await expect(review).toHaveURL(root + '/review.html?gameId=100122095751')
          |                        ^
      138 |   await expect(review.locator('#Black strong')).toHaveText('Goi_Manne')
      139 |   expect(calls).toHaveLength(1)
      140 | })
        at /workspace/work/astra-fixes-f12/tests/e2e/auto-review.spec.ts:137:24

    Error Context: test-results/auto-review-turning-auto-r-8218f-serves-the-one-click-button/error-context.md
```
