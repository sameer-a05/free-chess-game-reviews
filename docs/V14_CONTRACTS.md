# 1.4 shared contracts

Agreed before parallel work starts. These are the seams between the workstreams in [NEXT_SESSION.md](NEXT_SESSION.md). Change one only through the lead integrator, and record the change here.

## 1. Search service and priorities

Priority order: **current trial position > player's current main-game position > front-to-back main analysis > deferred rechecks.**

There are two tiers behind one set of rules:

| Tier | Owner | What runs there |
|---|---|---|
| Interactive lane (`src/lib/explore.ts`, `Explorer`) | Variations | The trial position on screen, plus any position on screen the background tier won't reach soon. One dedicated single-threaded worker. It starts immediately and never queues behind the full-game pass. The moment the displayed position changes, it cancels the old search. |
| Background pool (`src/lib/analysis.ts`, `pool.ts`) | Performance | Front-to-back main analysis in lanes. `prioritize(i)` moves the player's current main-game move (positions `i-1` and `i`) to the front. Deferred rechecks (C2 capped positions) run last. |

No duplicated work:
- Before searching, the interactive lane asks the integrator's `known(fen)` for the main analysis result (final or out-of-order `ready`). If that result is at least the target depth, it does not search.
- A main-game position at or below the preset depth goes to the pool through `prioritize`, not to the interactive lane (this is what `review.ts` `search()` already does).

CPU sharing: while the interactive lane is busy, the pool holds back one lane so a trial search doesn't fight the full-game pass for cores on small machines.

```ts
// src/lib/analysis.ts (Performance)
export interface AnalysisControl {
  /** Move the main-game move `index` (positions index-1 and index) to the front. */
  prioritize(index: number): void
  /** Hold back up to `lanes` lanes from *starting* new jobs (running searches finish).
   *  At least one lane always keeps working. reserve(0) releases. */
  reserve(lanes: number): void
}
export interface AnalysisOptions {
  workers?: number                 // explicit lane count (the 4-core profile uses 3)
  onPosition?: Progress
  registerPriority?: (prioritize: (index: number) => void) => void   // kept for compatibility
  registerControl?: (control: AnalysisControl) => void
  cloud?: boolean                  // C1, from the `cloudEval` setting (default true)
  flavor?: EngineFlavor            // 'lite' (default) or 'full' (Max accuracy preset, if C6 ships it)
}

// src/lib/explore.ts (Variations)
new Explorer({
  known?: (fen: string) => Position | undefined,   // main analysis lookup, from review.ts
  onBusy?: (busy: boolean) => void,                // review.ts wires this to control.reserve(busy ? 1 : 0)
  flavor?: EngineFlavor,                           // same engine as the main review
})
```

## 2. Engine

`src/lib/engine.ts` (Performance). The constructor keeps its first three positional parameters and gains a fourth:

```ts
export type EngineFlavor = 'lite' | 'full'
new Engine(variations = MULTIPV, threaded = false, hashMb = HASH_MB, flavor: EngineFlavor = 'lite')
```

`'full'` loads `/stockfish/stockfish-19-single.js` (or the threaded `stockfish-19.js`). It is only *bundled* if M3 decides to ship it (see C6). Until then `'full'` is for local measurement only.

A per-search budget (C2) is an option on `analyze`; a search that stops early resolves with the deepest **completed** depth and `capped: true`. It never claims a depth it didn't reach.

## 3. Position fields

`Position` (in `analysis.ts`) may gain these optional fields. Code that reads positions must tolerate them being absent (1.3 cached reviews don't have them).

```ts
source?: 'local' | 'cloud'   // C1
capped?: boolean             // C2: stopped by the per-position budget; `depth` is the deepest completed
rechecked?: boolean          // C5: searched on to DEPTH_DEEP before being marked final
```

`depth` always means the depth the result really came from. A position may now be published at a depth other than the preset: lower when capped, higher when cloud or rechecked. Any check like `pos.depth !== depth` or `before.depth < depth` must be updated to allow this, without ever accepting a quick preview (depth 12) as a grade.

## 4. Grades never change on screen

Unchanged from 1.3 and still the hardest rule: the pool publishes a contiguous prefix of **final** positions through `progress`. A position becomes final only after any recheck it needs (C5). `onPosition` may still deliver out-of-order results, which may feed the eval bar and drawer but never a grade.

## 5. Recheck policy

`src/lib/recheck.ts` (Accuracy) holds the pure decision: which moves are critical (graded Mistake, Miss, Blunder, Great or Brilliant; within 2 win% of a Best/Excellent/Good/Inaccuracy boundary; capped by C2). `analysis.ts` calls it. M3 is done on top of the merged M2, so the Accuracy agent may edit `analysis.ts` then.

## 6. Settings (`chrome.storage.local`)

| Key | Type | Default | Owner |
|---|---|---|---|
| `soundMuted` | boolean | `false` | Sound |
| `soundVolume` | number 0–1 | `0.6` | Sound |
| `cloudEval` | boolean | `true` | Performance |

Both the review page and the popup listen to `storage.onChanged`, so a change in one shows in the other.

## 7. Sound hooks

`src/lib/sound-events.ts` (Sound) exports a pure classifier:

```ts
export type SoundEvent = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'end' | 'illegal'
export function soundFor(move: { san: string; flags?: string; terminal?: Ply['terminal'] }, gameOver?: boolean): SoundEvent
```

`src/ui/sound.ts` (Sound) exports `playSound(event)`, which throttles (at most one sound per 80 ms, latest wins) and appends to a bounded test log, `globalThis.__fcrSounds: { event: SoundEvent; at: number; status: 'played' | 'muted' | 'dropped' }[]`. Tests assert on this log, never on audio output. Muted and throttled requests are logged too, so a consumer counting sounds heard must filter on `status === 'played'`. *(Changed 15 Dec 2026: `status` added, as merged in M4.)* `review.ts` and `practice.ts` call it at the points listed in plan section 2.3.

## 8. Tests and the shared machine

- All agents share one machine. Anything CPU-heavy (Playwright e2e, `npm run verify`, `scripts/benchmark.mjs`, accuracy-suite runs) must go through the CPU lock, so timings are never measured while another agent's browsers are running:
  `node scripts/heavy.mjs "<agent: what>" -- npm run verify`
  The lock file is in the shared git directory, so all worktrees of one clone share it. *(Changed 15 Dec 2026: the lock moved from `Downloads/fcr-tools` into the repository.)*
- Every timing names the machine it was measured on. Mac numbers are compared only with Mac numbers, Ryzen only with Ryzen.
- Typecheck, unit tests and builds don't need the lock.
- The Playwright profile blocks all external traffic. Network features (cloud eval) must be tested with intercepted routes and must degrade quietly when offline.
