// Look up endgame candidates in the public Lichess tablebase (read-only, sequential,
// about one request per second). The known answer is the set of moves that keep the
// best outcome (win, draw or loss) for the side to move.
// node tests/accuracy/build/tablebase.mjs <candidates.json> <cache.json> <out.json> [count]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const [input, cachePath, output] = process.argv.slice(2)
const want = Number(process.argv[5] || 40)
const { endgames } = JSON.parse(readFileSync(input, 'utf8'))
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, 'utf8')) : {}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
// Move categories are for the side to move after the move, so invert them.
const MOVER = { loss: 4, 'blessed-loss': 3, draw: 2, 'cursed-win': 1, win: 0 }
const CLEAN = new Set(['win', 'draw', 'loss'])
const OUTCOME = ['loss', 'cursed loss', 'draw', 'cursed win', 'win']

for (const c of endgames) {
  if (cache[c.fen]) continue
  const url = 'https://tablebase.lichess.ovh/standard?fen=' + encodeURIComponent(c.fen)
  const response = await fetch(url, { headers: { 'User-Agent': 'fcr-accuracy-suite' } })
  if (response.status === 429) {
    console.error('429, waiting 65 s')
    await wait(65000)
    continue
  }
  if (!response.ok) {
    console.error('HTTP', response.status, c.id)
    cache[c.fen] = { error: response.status }
  } else cache[c.fen] = await response.json()
  writeFileSync(cachePath, JSON.stringify(cache))
  await wait(1100)
}

const kept = []
const stats = { win: 0, draw: 0 }
for (const c of endgames) {
  const tb = cache[c.fen]
  if (!tb?.moves?.length || !CLEAN.has(tb.category)) continue
  if (!tb.moves.every((m) => m.category in MOVER && CLEAN.has(m.category))) continue
  const best = Math.max(...tb.moves.map((m) => MOVER[m.category]))
  const answers = tb.moves.filter((m) => MOVER[m.category] === best).map((m) => m.uci)
  const outcome = OUTCOME[best]
  // Keep positions where the choice matters: a best outcome other than a loss,
  // and at most a third of the legal moves keep it.
  if (outcome === 'loss' || answers.length > Math.max(1, Math.floor(tb.moves.length / 3))) continue
  if (stats[outcome] >= want * 0.6) continue
  stats[outcome]++
  kept.push({
    id: 'endgame-' + c.id.replace(/^game-/, ''),
    fen: c.fen,
    answers,
    category: 'endgame',
    outcome,
    legalMoves: tb.moves.length,
    prev: c.prev,
    next: c.next,
    source: 'Lichess game ' + c.source + '; answers from the Lichess tablebase API (tablebase.lichess.ovh)',
    license: 'CC0-1.0',
  })
  if (kept.length >= want) break
}
console.error('kept', kept.length, JSON.stringify(stats))
writeFileSync(output, JSON.stringify(kept, null, 1))
