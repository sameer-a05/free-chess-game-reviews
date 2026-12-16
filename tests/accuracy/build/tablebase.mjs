// Answers for endgame candidates from the public Lichess tablebase API (Syzygy,
// read-only). Polite: one request at a time, about one per second, and only as many
// lookups as it takes to keep `count` positions. Responses are cached, so a rerun
// (after a network error or HTTP 429) resumes without asking again.
// node tests/accuracy/build/tablebase.mjs <candidates.json> <cache.json> <endgames.json> [count=40]
// The answer rule is in select.mjs tablebaseItem.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pickEndgames } from './select.mjs'

const [input, cachePath, output] = process.argv.slice(2)
if (!input || !cachePath || !output) {
  console.error('usage: node tests/accuracy/build/tablebase.mjs <candidates.json> <cache.json> <endgames.json> [count]')
  process.exit(2)
}
const want = Number(process.argv[5] || 40)
const API = 'https://tablebase.lichess.ovh/standard?fen='
const PAUSE_MS = 1100
const { endgames } = JSON.parse(readFileSync(input, 'utf8'))
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function lookup(fen) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let response
    try {
      response = await fetch(API + encodeURIComponent(fen), { headers: { 'User-Agent': 'fcr-accuracy-suite', Accept: 'application/json' } })
    } catch (e) {
      console.error('network error:', e.cause?.code ?? e.message, '; attempt', attempt)
      await wait(5000 * attempt)
      continue
    }
    if (response.status === 429) {
      console.error('HTTP 429: waiting 65 s')
      await wait(65000)
      continue
    }
    if (!response.ok) return { error: response.status }
    return response.json()
  }
  throw new Error('tablebase unreachable; rerun later to resume from the cache')
}

let requests = 0
let failed
// Look up candidates in order until the selection has enough positions.
for (let n = 1; n <= endgames.length; n++) {
  const { items } = pickEndgames(endgames.slice(0, n - 1), (fen) => cache[fen], want)
  if (items.length >= want) break
  const c = endgames[n - 1]
  if (cache[c.fen]) continue
  try {
    cache[c.fen] = await lookup(c.fen)
  } catch (e) {
    failed = e
    break
  }
  requests++
  writeFileSync(cachePath, JSON.stringify(cache))
  if (requests % 25 === 0) console.error(requests, 'lookups')
  await wait(PAUSE_MS)
}

const { items, stats } = pickEndgames(endgames, (fen) => cache[fen], want)
console.error('kept', items.length, 'of', want, JSON.stringify(stats), ';', requests, 'new lookups')
writeFileSync(output, JSON.stringify(items, null, 1) + '\n')
if (failed) {
  console.error(failed.message)
  process.exit(1)
}
if (items.length < want) console.error('warning: not enough endgames; select more candidates (select-game-positions.mjs) and rerun')
