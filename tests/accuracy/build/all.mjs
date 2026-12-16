// Build the accuracy fixture (tests/accuracy/suite.json) in one command, from the
// decompressed downloads in the data folder (fetch.mjs puts them there):
//
//   node tests/accuracy/build/all.mjs [--data tests/accuracy/data] [--fetch]
//
// Steps: tactics from the puzzle file, candidate positions from the games file,
// endgame answers from the Lichess tablebase API (network, about one request per
// second), quiet-position answers from the full engine (CPU-heavy: this step alone
// runs through the shared CPU lock, scripts/heavy.mjs), then assemble and check.
// Every network and engine result is cached in the data folder, so a rerun resumes.
// Options: --out writes the fixture elsewhere (for a trial build). --fetch downloads first (fetch.mjs). --threads/--hash size the full engine
// (default: logical cores minus 2, 512 MB). --no-lock runs the engine step without
// the lock, for when the whole build already runs inside it. FCR_HEAVY points to
// heavy.mjs on branches that predate it.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { ROOT } from '../uci.mjs'

const { values: args } = parseArgs({
  options: {
    data: { type: 'string', default: resolve(ROOT, 'tests/accuracy/data') },
    out: { type: 'string', default: resolve(ROOT, 'tests/accuracy/suite.json') },
    fetch: { type: 'boolean', default: false },
    threads: { type: 'string' },
    hash: { type: 'string', default: '512' },
    'no-lock': { type: 'boolean', default: false },
    tactics: { type: 'string', default: '80' }, // fixed by the rating bands in select.mjs
    quiet: { type: 'string', default: '35' },
    endgames: { type: 'string', default: '40' },
    'screen-depth': { type: 'string', default: '16' },
    'deep-depth': { type: 'string', default: '26' },
  },
})
const data = resolve(args.data)
const here = (f) => resolve(ROOT, 'tests/accuracy/build', f)
const at = (f) => resolve(data, f)

function step(title, command, commandArgs) {
  console.error('\n== ' + title)
  const r = spawnSync(command, commandArgs, { stdio: 'inherit', cwd: ROOT })
  if (r.status !== 0) {
    console.error(`"${title}" failed (exit ${r.status ?? r.signal}). Fix it and rerun; finished steps are cached.`)
    process.exit(1)
  }
}
const node = (title, script, scriptArgs) => step(title, process.execPath, [here(script), ...scriptArgs])

if (args.fetch) node('download and decompress', 'fetch.mjs', [data])
for (const f of ['puzzles.csv', 'games.pgn'])
  if (!existsSync(at(f))) {
    console.error(`${at(f)} is missing. Run with --fetch, or see tests/accuracy/README.md.`)
    process.exit(2)
  }

node('tactics', 'select-puzzles.mjs', [at('puzzles.csv'), at('tactics.json')])
node('candidate positions', 'select-game-positions.mjs', [at('games.pgn'), at('candidates.json'), '650', '300'])
node('endgame answers (tablebase API)', 'tablebase.mjs', [at('candidates.json'), at('tb-cache.json'), at('endgames.json'), args.endgames])

const reference = [here('reference-full.mjs'), at('candidates.json'), at('ref-cache.json'), at('quiet.json'), args['screen-depth'], args['deep-depth'], args.quiet, args.threads ?? '', args.hash]
if (args['no-lock']) step('quiet answers (full engine)', process.execPath, reference)
else {
  const heavy = process.env.FCR_HEAVY ?? resolve(ROOT, 'scripts/heavy.mjs')
  if (!existsSync(heavy)) {
    console.error(`The CPU lock (${heavy}) is missing. Set FCR_HEAVY to scripts/heavy.mjs of a clone that has it, or pass --no-lock inside the lock.`)
    process.exit(2)
  }
  step('quiet answers (full engine, through the CPU lock)', process.execPath, [heavy, 'accuracy: full-engine reference', '--', process.execPath, ...reference])
}

node('assemble and check', 'assemble.mjs', [at('tactics.json'), at('quiet.json'), at('endgames.json'), resolve(args.out)])
const suite = JSON.parse(readFileSync(resolve(args.out), 'utf8'))
const short = ['tactic', 'quiet', 'endgame'].filter((c, i) => suite.filter((s) => s.category === c).length < Number([args.tactics, args.quiet, args.endgames][i]))
if (short.length) console.error('warning: short on ' + short.join(', ') + '; see the messages above')
console.error('\nDone. Next: npm test (fixture checks), then the engine runs in tests/accuracy/README.md.')
