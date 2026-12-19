#!/usr/bin/env node
// Builds the opponent-reply popularity sample for the Opening Trainer from the
// Lichess open database (database.lichess.org, CC0). Nothing here runs in the extension.
//
//   node scripts/heavy.mjs "lead: sample" -- node scripts/trainer/sample.mjs
//
// It reads the first BYTES of one monthly dump (a ranged download, cached under
// .trainer-data/ and kept out of Git), keeps rated blitz and rapid games where both
// players are rated 1400 to 2000, and counts the moves played in the first MAX_PLY
// half-moves. The same month and byte budget always give the same result.
//
// Output (rebuilt by this script):
//   scripts/trainer/sample.json       { "<4-field FEN>": { "<uci>": count } } (ignored by Git)
//   scripts/trainer/sample-meta.json  source, filters and totals (committed)
//
// Counting uses a move trie that only records the children of a node after it has
// been reached EXPAND times, so memory stays bounded while every line that club
// players actually repeat is counted. The trie is then replayed once with chess.js
// and merged by position, so transpositions share their counts. Because a node's replies
// are recorded only from its EXPAND-th visit on, each path into a position loses its first
// EXPAND-1 games: a position's total (the sum of its reply counts) is slightly below the
// number of games that reached it. Reply shares are unaffected. Move-quality glyphs
// (Nf3?!) are stripped so analysed and unanalysed games share trie nodes.
import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync, writeFileSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Decompress } from 'fzstd'
import { Chess } from 'chess.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const MONTH = process.env.TRAINER_SAMPLE_MONTH || '2026-11'
const BYTES = Number(process.env.TRAINER_SAMPLE_BYTES || 1_000_000_000)
const MIN_ELO = 1400
const MAX_ELO = 2000
const MAX_PLY = 32
const EXPAND = 6
const MIN_KEEP = 5 // positions reached fewer times are left out of sample.json
const FILE = `lichess_db_standard_rated_${MONTH}.pgn.zst`
const URL = `https://database.lichess.org/standard/${FILE}`
const CACHE_DIR = join(ROOT, '.trainer-data')
const CACHE = join(CACHE_DIR, `${FILE}.first-${BYTES}`)
const OUT = join(ROOT, 'scripts/trainer/sample.json')
const META = join(ROOT, 'scripts/trainer/sample-meta.json')

async function download() {
  if (existsSync(CACHE) && statSync(CACHE).size === BYTES) return
  mkdirSync(CACHE_DIR, { recursive: true })
  const part = CACHE + '.download'
  let have = existsSync(part) ? statSync(part).size : 0
  if (have > BYTES) have = 0
  console.error(`[sample] downloading ${URL} bytes ${have}-${BYTES - 1}`)
  const res = await fetch(URL, { headers: { Range: `bytes=${have}-${BYTES - 1}` } })
  if (res.status !== 206) throw new Error(`expected a ranged response, got HTTP ${res.status}`)
  const out = createWriteStream(part, { flags: have ? 'a' : 'w' })
  let got = have
  let last = Date.now()
  for await (const chunk of res.body) {
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r))
    got += chunk.length
    if (Date.now() - last > 10000) {
      console.error(`[sample] ${(got / 1e6).toFixed(0)} / ${(BYTES / 1e6).toFixed(0)} MB`)
      last = Date.now()
    }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())))
  if (statSync(part).size !== BYTES) throw new Error('download ended early; run again to resume')
  renameSync(part, CACHE)
}

// The trie: each node is [count, children Map<san, node> | null].
const root = [0, new Map()]
const stats = { games: 0, kept: 0, plies: 0 }

function addGame(sans) {
  let node = root
  node[0]++
  for (let i = 0; i < sans.length; i++) {
    if (node[1] === null) {
      if (node[0] < EXPAND) return
      node[1] = new Map()
    }
    let next = node[1].get(sans[i])
    if (!next) {
      next = [0, null]
      node[1].set(sans[i], next)
    }
    next[0]++
    node = next
  }
}

const tokenRe = /\{[^}]*\}|\([^)]*\)|\$\d+|\d+\.(?:\.\.)?|1-0|0-1|1\/2-1\/2|\*/g
function sansOf(movetext) {
  const out = []
  for (const tok of movetext.replace(tokenRe, ' ').split(/\s+/)) {
    const san = tok.replace(/[?!]+$/, '')
    if (!san) continue
    out.push(san)
    if (out.length >= MAX_PLY) break
  }
  return out
}

let header = { event: '', white: 0, black: 0 }
function onLine(line) {
  if (line.charCodeAt(0) === 91 /* [ */) {
    if (line.startsWith('[Event ')) {
      stats.games++
      header = { event: line, white: 0, black: 0 }
    } else if (line.startsWith('[WhiteElo ')) header.white = parseInt(line.slice(11), 10) || 0
    else if (line.startsWith('[BlackElo ')) header.black = parseInt(line.slice(11), 10) || 0
    return
  }
  if (!line.startsWith('1.') || !header.event) return
  const ok =
    /^\[Event "Rated (Blitz|Rapid)\b/.test(header.event) &&
    header.white >= MIN_ELO && header.white <= MAX_ELO &&
    header.black >= MIN_ELO && header.black <= MAX_ELO
  header.event = ''
  if (!ok) return
  const sans = sansOf(line)
  if (sans.length < 2) return
  stats.kept++
  stats.plies += sans.length
  addGame(sans)
}

async function count() {
  const decoder = new TextDecoder()
  let rest = ''
  let lastGame = 0
  const z = new Decompress((chunk) => {
    const text = rest + decoder.decode(chunk, { stream: true })
    const lines = text.split('\n')
    rest = lines.pop()
    for (const l of lines) onLine(l)
    if (stats.games - lastGame >= 250000) {
      lastGame = stats.games
      console.error(`[sample] ${stats.games} games read, ${stats.kept} kept`)
    }
  })
  for await (const chunk of createReadStream(CACHE, { highWaterMark: 1 << 20 })) {
    try {
      z.push(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.length))
    } catch (e) {
      // The ranged download ends mid-frame; everything decoded before that point is kept.
      console.error(`[sample] stopped at a truncated frame: ${e.message}`)
      break
    }
  }
  // The last, possibly partial game was never followed by a full moves line; drop it.
}

function positions() {
  const map = new Map() // key -> Map(uci -> count)
  const chess = new Chess()
  const walk = (node) => {
    if (!node[1]) return
    const key = chess.fen().split(' ').slice(0, 4).join(' ')
    let moves = map.get(key)
    if (!moves) map.set(key, (moves = new Map()))
    for (const [san, child] of node[1]) {
      let mv
      try {
        mv = chess.move(san)
      } catch {
        continue // a malformed SAN in the dump; count nothing below it
      }
      const uci = mv.from + mv.to + (mv.promotion || '')
      moves.set(uci, (moves.get(uci) || 0) + child[0])
      walk(child)
      chess.undo()
    }
  }
  walk(root)
  return map
}

await download()
console.error(`[sample] counting ${CACHE}`)
const t0 = Date.now()
await count()
console.error(`[sample] ${stats.kept} of ${stats.games} games kept in ${((Date.now() - t0) / 1000).toFixed(0)} s; merging positions`)
const map = positions()
const keys = [...map.keys()].sort()
const out = {}
let kept = 0
for (const k of keys) {
  const moves = map.get(k)
  let total = 0
  for (const c of moves.values()) total += c
  if (total < MIN_KEEP) continue
  const sorted = [...moves.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  out[k] = Object.fromEntries(sorted)
  kept++
}
writeFileSync(OUT, JSON.stringify(out))
const meta = {
  source: URL,
  license: 'CC0 1.0 (Lichess open database)',
  month: MONTH,
  bytes: BYTES,
  filters: { event: 'Rated Blitz or Rated Rapid', minElo: MIN_ELO, maxElo: MAX_ELO, bothPlayers: true },
  maxPly: MAX_PLY,
  expandAfter: EXPAND,
  note: 'Counts are games that continued from a position after the move trie expanded it; each path into a position drops its first expandAfter-1 games, so totals are slightly below games reached. Shares are unbiased.',
  minGamesPerPosition: MIN_KEEP,
  gamesRead: stats.games,
  gamesKept: stats.kept,
  positions: kept,
  startPositionGames: Object.values(out['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'] || {}).reduce((a, b) => a + b, 0),
}
writeFileSync(META, JSON.stringify(meta, null, 2) + '\n')
console.error(`[sample] wrote ${kept} positions to ${OUT}`)
console.log(JSON.stringify(meta, null, 2))
