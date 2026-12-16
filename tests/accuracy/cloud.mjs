// Which suite positions are in the Lichess cloud-eval database, and does its best
// move match the known answer? Sequential, about one request per second, stops on
// HTTP 429. Network only, no engine.
// node tests/accuracy/cloud.mjs [suite.json] [out.jsonl]
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROOT } from './uci.mjs'

const suitePath = process.argv[2] || resolve(ROOT, 'tests/accuracy/suite.json')
if (!existsSync(suitePath)) {
  console.error(suitePath + ' does not exist yet. Build the fixture first (tests/accuracy/README.md).')
  process.exit(2)
}
const suite = JSON.parse(readFileSync(suitePath, 'utf8'))
const out = process.argv[3] || resolve(ROOT, 'docs/benchmarks/accuracy-cloud.jsonl')
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id) : [])
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (const item of suite) {
  if (done.has(item.id)) continue
  const url = 'https://lichess.org/api/cloud-eval?multiPv=2&fen=' + encodeURIComponent(item.fen)
  let response
  try {
    response = await fetch(url, { headers: { 'User-Agent': 'fcr-accuracy-suite', Accept: 'application/json' } })
  } catch (e) {
    console.error('network error (' + (e.cause?.code ?? e.message) + '): stopping. Rerun later to resume.')
    process.exit(1)
  }
  if (response.status === 429) {
    console.error('HTTP 429: stopping. Rerun later to resume.')
    process.exit(1)
  }
  const record = { setup: 'cloud', id: item.id, category: item.category, status: response.status, at: new Date().toISOString() }
  if (response.ok) {
    const data = await response.json()
    const pv = data.pvs?.[0]
    record.depth = data.depth
    record.knodes = data.knodes
    record.bestmove = pv?.moves?.split(' ')[0]
    record.lines = data.pvs?.length
    record.correct = item.answers.includes(record.bestmove)
  }
  appendFileSync(out, JSON.stringify(record) + '\n')
  await wait(1100)
}
const rows = readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
for (const category of ['tactic', 'quiet', 'endgame', 'all']) {
  const list = rows.filter((r) => category === 'all' || r.category === category)
  const hits = list.filter((r) => r.status === 200)
  console.log(category, 'in cloud', hits.length + '/' + list.length, 'correct', hits.filter((r) => r.correct).length + '/' + hits.length, 'depths', hits.map((r) => r.depth).join(','))
}
