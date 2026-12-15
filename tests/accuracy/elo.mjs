// Elo difference with a 95% interval from match.mjs results, using game pairs
// (same opening, colors swapped) as the unit, so opening bias cancels.
// node tests/accuracy/elo.mjs <match.jsonl>
import { readFileSync } from 'node:fs'
const games = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const byPair = Object.groupBy(games, (g) => g.pair)
const pairs = Object.values(byPair).filter((p) => p.length === 2).map((p) => (p[0].liteScore + p[1].liteScore) / 2)
const n = pairs.length
const mean = pairs.reduce((a, b) => a + b, 0) / n
const sd = Math.sqrt(pairs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
const elo = (s) => -400 * Math.log10(1 / Math.min(Math.max(s, 1e-6), 1 - 1e-6) - 1)
const lo = mean - (1.96 * sd) / Math.sqrt(n), hi = mean + (1.96 * sd) / Math.sqrt(n)
const count = (f) => games.filter(f).length
console.log(JSON.stringify({
  games: games.length, pairs: n,
  liteWins: count((g) => g.liteScore === 1), draws: count((g) => g.liteScore === 0.5), fullWins: count((g) => g.liteScore === 0),
  liteScore: +mean.toFixed(4),
  eloLiteMinusFull: Math.round(elo(mean)), ci95: [Math.round(elo(lo)), Math.round(elo(hi))],
  reasons: Object.fromEntries(Object.entries(Object.groupBy(games, (g) => g.reason)).map(([k, v]) => [k, v.length])),
  movetime: games[0]?.movetime,
}, null, 1))
