// Accuracy suite runner. Runs the Stockfish.js builds from node_modules/stockfish
// (the same single-threaded WASM files the extension bundles) in Node, one engine,
// one position at a time, with the extension's primary-search settings: one line,
// 32 MB hash, a fresh `ucinewgame` before each position. Run it through the CPU lock.
//
// node tests/accuracy/run.mjs --setup lite-d18 --engine lite --depth 18
// node tests/accuracy/run.mjs --setup full-t700 --engine full --movetime 700
// Options: --suite <json> --out <jsonl> --context (search prev and after-next
// positions for the recheck simulation) --max-seconds <n> (stop early; rerun resumes)
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { Chess } from 'chess.js'
import { UciEngine, ROOT, machine } from './uci.mjs'

const { values: args } = parseArgs({
  options: {
    setup: { type: 'string' },
    engine: { type: 'string', default: 'lite' },
    depth: { type: 'string' },
    movetime: { type: 'string' },
    hash: { type: 'string', default: '32' },
    suite: { type: 'string', default: resolve(ROOT, 'tests/accuracy/suite.json') },
    out: { type: 'string' },
    context: { type: 'boolean', default: false },
    'max-seconds': { type: 'string' },
  },
})
const usage = 'usage: node tests/accuracy/run.mjs --setup <name> [--engine lite|full] (--depth <n> | --movetime <ms>) [--hash <MB>] [--suite <json>] [--out <jsonl>] [--context] [--max-seconds <n>]'
if (!args.setup || !(Number(args.depth) > 0 || Number(args.movetime) > 0)) {
  console.error(usage)
  process.exit(2)
}
if (!existsSync(args.suite)) {
  console.error(args.suite + ' does not exist yet. Build the fixture first (tests/accuracy/README.md, "Rebuilding the fixture").')
  process.exit(2)
}
const limit = args.depth ? { depth: Number(args.depth) } : { movetime: Number(args.movetime) }
const out = args.out ?? resolve(ROOT, 'docs/benchmarks/accuracy-' + args.setup + (args.context ? '-context' : '') + '.jsonl')
const suite = JSON.parse(readFileSync(args.suite, 'utf8'))
const done = new Set(
  existsSync(out)
    ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => r.id + '|' + r.role)
    : [],
)

const jobs = []
for (const item of suite) {
  if (!args.context) jobs.push({ item, role: 'position', fen: item.fen })
  else {
    if (item.prev) jobs.push({ item, role: 'prev', fen: item.prev.fen })
    if (item.next) {
      const board = new Chess(item.fen)
      board.move(item.next)
      if (!board.isGameOver()) jobs.push({ item, role: 'afterNext', fen: board.fen() })
    }
  }
}

const engine = await new UciEngine(args.engine).init({ hash: Number(args.hash), multipv: 1 })
console.error(args.setup, 'engine ready in', Math.round(engine.readyMs), 'ms;', jobs.length, 'jobs,', done.size, 'already done; on', host)
const started = performance.now()
const host = machine()
let count = 0
for (const { item, role, fen } of jobs) {
  if (done.has(item.id + '|' + role)) continue
  if (args['max-seconds'] && performance.now() - started > Number(args['max-seconds']) * 1000) {
    console.error('stopping early at the time limit; rerun to resume')
    break
  }
  await engine.newGame()
  const r = await engine.search(fen, limit)
  const line = r.lines[0]
  const record = {
    setup: args.setup,
    engine: args.engine,
    limit,
    id: item.id,
    role,
    category: item.category,
    ...(item.rating && { rating: item.rating }),
    bestmove: r.bestmove,
    ...(role === 'position' && { correct: item.answers.includes(r.bestmove) }),
    depth: r.depth,
    scoreType: line?.scoreType,
    score: line?.score,
    nodes: line?.nodes,
    ms: Math.round(r.ms),
    machine: host,
  }
  appendFileSync(out, JSON.stringify(record) + '\n')
  count++
  if (count % 25 === 0) console.error(count, 'done', Math.round((performance.now() - started) / 1000) + ' s')
}
engine.quit()
console.error('finished', count, 'searches in', Math.round((performance.now() - started) / 1000), 's')
process.exit(0)
