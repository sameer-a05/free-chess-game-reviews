# Opening Trainer checkpoint

Read [the plan](OPENING_TRAINER.md) and [contracts](TRAINER_CONTRACTS.md). Base main is 2df98ad. The owner delegated the fifth-pack decision. Include Black Caro-Kann at T3b. Do not touch v14 branches or publish to the store. Each row names the last code commit or the branch tip for this push. Run git log -1 on the named branch for the exact checkpoint revision.

| Branch | Revision | State | Next step |
|---|---|---|---|
| trainer/main | T0 tip | Contracts and worktrees | Lead supplies sample, engine cache and shared UI hooks, validates Alapin |
| trainer/content | T0 base | Ready | Alapin PGN, compiler and validator, then other packs |
| trainer/logic | T0 base | Ready | Graph, scheduling, persistence, editing, PGN tests |
| trainer/ui | T0 base | Ready | Home and Drill, then Learn, play and editor |
| trainer/games | 9f286c0 | T6 pure matching, coverage, deviation grouping and due lists. 6 tests and TypeScript passed. | Build filtered archive snapshots, suggestion flow and report UI |
| trainer/review | T0 base | Read-only | Independently reproduce each milestone and recheck fixes |
| trainer/chess | T0 base | Read-only | Review every main line and trap plus a sideline sample |

Use separate sibling worktrees trainer-<role>. Run npm ci in a new checkout. Serialize engine work, browser tests and verification with node scripts/heavy.mjs "agent and task" -- npm run verify. Only integrate verified candidates with independent review. Release steps are in T7.
