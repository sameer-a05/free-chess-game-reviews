// Pure selection rules for the accuracy fixture (no files, no network, no engine),
// shared by the build scripts in this folder and unit-tested in
// tests/accuracy-build.test.ts. Types: select.d.mts.
import { Chess } from 'chess.js'

export const LICENSE = 'CC0-1.0'
export const CATEGORIES = ['tactic', 'quiet', 'endgame']
export const uci = (m) => m.from + m.to + (m.promotion ?? '')
export const pieces = (fen) => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length
/** Small stable string hash, so a game's sampled ply doesn't depend on file order. */
export const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

function board(fen) {
  try {
    return new Chess(fen)
  } catch {
    return undefined
  }
}

function play(b, move) {
  try {
    return b.move(move)
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------- puzzles

export const PUZZLE_RULES = {
  bands: [800, 1050, 1300, 1550, 1800, 2050, 2300, 2550, 2800],
  perBand: 10,
  maxMatesPerBand: 3,
  maxDeviation: 90,
  minPopularity: 80,
  minPlays: 500,
}

/** Pick tactics from (a prefix of) the Lichess puzzle CSV, in file order:
 * PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags.
 * A puzzle's FEN is the position before the opponent's move; the first UCI move is
 * the opponent's and the answer is the second. Rows that are cut off, malformed or
 * illegal are counted in `skipped`, never thrown. */
export function pickPuzzles(csv, rules = PUZZLE_RULES) {
  const { bands, perBand, maxMatesPerBand } = rules
  const picked = bands.slice(0, -1).map(() => [])
  const mates = bands.map(() => 0)
  const skipped = { malformed: 0, illegal: 0, filtered: 0 }
  const rows = csv.replace(/\r/g, '').split('\n')
  for (const row of rows) {
    if (!row || row.startsWith('PuzzleId,')) continue
    if (picked.every((band) => band.length >= perBand)) break
    const [id, fen, moves, rating, deviation, popularity, plays, themes, url] = row.split(',')
    // A row cut off by the truncated download has no game URL.
    if (!id || !fen || !moves || !themes || !url?.startsWith('https://')) {
      skipped.malformed++
      continue
    }
    const r = Number(rating)
    const band = bands.findIndex((low, i) => r >= low && r < (bands[i + 1] ?? -Infinity))
    if (band < 0 || picked[band].length >= perBand) continue
    if (!(Number(deviation) <= rules.maxDeviation && Number(popularity) >= rules.minPopularity && Number(plays) >= rules.minPlays)) {
      skipped.filtered++
      continue
    }
    const list = moves.split(' ')
    const tags = themes.split(' ')
    const mate = tags.some((t) => t.startsWith('mate'))
    if (mate && mates[band] >= maxMatesPerBand) continue
    const b = board(fen)
    const prevFen = b?.fen()
    if (!b || list.length < 2 || !play(b, list[0])) {
      skipped.illegal++
      continue
    }
    const puzzleFen = b.fen()
    const legal = b.moves({ verbose: true })
    if (!legal.some((m) => uci(m) === list[1])) {
      skipped.illegal++
      continue
    }
    let answers = [list[1]]
    if (list.length === 2 && tags.includes('mateIn1')) {
      // Lichess accepts any checkmate on a puzzle's last move.
      answers = legal
        .filter((m) => {
          b.move(m)
          const mated = b.isCheckmate()
          b.undo()
          return mated
        })
        .map(uci)
      if (!answers.includes(list[1])) {
        skipped.illegal++
        continue
      }
    }
    if (mate) mates[band]++
    picked[band].push({
      id: 'puzzle-' + id,
      fen: puzzleFen,
      answers,
      category: 'tactic',
      rating: r,
      themes: tags,
      prev: { fen: prevFen, uci: list[0] },
      source: 'Lichess puzzle ' + id + ' (https://lichess.org/training/' + id + ')',
      license: LICENSE,
    })
  }
  return { items: picked.flat(), perBand: picked.map((b) => b.length), skipped }
}

// ---------------------------------------------------------------- games

const RESULT = /(1-0|0-1|1\/2-1\/2|\*)\s*$/

/** Split a PGN file (or a decompressed prefix of one) into games. */
export function splitGames(text) {
  return text.replace(/\r/g, '').split(/\n(?=\[Event )/).filter((g) => g.startsWith('[Event '))
}

/** Tags and SAN moves of one game, or undefined if it is cut off (no result token
 * at the end of the movetext, as for the last game of a truncated download). */
export function parseGame(game) {
  const split = game.indexOf('\n\n')
  if (split < 0) return
  const tags = {}
  for (const [, name, value] of game.slice(0, split).matchAll(/\[(\w+) "([^"]*)"\]/g)) tags[name] = value
  const movetext = game
    .slice(split)
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^()]*\)/g, ' ')
    .replace(/\$\d+/g, ' ')
    .trim()
  if (!RESULT.test(movetext)) return
  const sans = movetext
    .replace(RESULT, '')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/[?!]+/g, '')
    .split(/\s+/)
    .filter(Boolean)
  return { tags, sans }
}

export const GAME_RULES = {
  quiet: 300,
  endgames: 250,
  minBaseSeconds: 180,
  quietMinElo: 1800,
  quietMinPlies: 70,
  quietFirstIndex: 26, // position after ply 27
  quietSpan: 30, // ... to the position after ply 56
  quietMinPieces: 16,
  quietMinMoves: 15,
  endgameMinElo: 1200,
  endgameMaxPieces: 7,
  endgameSpan: 4,
  endgameMinMoves: 4,
}

/** Candidate quiet middlegame and endgame positions from Lichess standard games
 * (CC0). Answers come later: reference-full.mjs (quiet) and tablebase.mjs (endgames). */
export function gamePositions(text, options = {}) {
  const rules = { ...GAME_RULES, ...options }
  const quiet = []
  const endgames = []
  const skipped = { incomplete: 0, filtered: 0, illegal: 0 }
  for (const raw of splitGames(text)) {
    if (quiet.length >= rules.quiet && endgames.length >= rules.endgames) break
    const game = parseGame(raw)
    if (!game) {
      skipped.incomplete++
      continue
    }
    const { tags, sans } = game
    const site = tags.Site
    const id = site?.split('/').pop()
    const elo = Math.min(Number(tags.WhiteElo), Number(tags.BlackElo))
    const base = Number(tags.TimeControl?.split('+')[0])
    if (!id || !Number.isFinite(elo) || !(base >= rules.minBaseSeconds) || (tags.SetUp && tags.SetUp !== '0')) {
      skipped.filtered++
      continue
    }
    const b = new Chess()
    const history = []
    let legal = true
    for (const san of sans) {
      const fenBefore = b.fen()
      const move = play(b, san)
      if (!move) {
        legal = false
        break
      }
      history.push({ fenBefore, uci: uci(move), fenAfter: b.fen(), capture: Boolean(move.captured) })
    }
    if (!legal) {
      skipped.illegal++
      continue
    }
    const context = (i) => ({
      fen: history[i].fenAfter,
      prev: { fen: history[i].fenBefore, uci: history[i].uci },
      next: history[i + 1]?.uci,
    })
    // Quiet middlegame: one position per game.
    if (quiet.length < rules.quiet && elo >= rules.quietMinElo && history.length >= rules.quietMinPlies) {
      const i = rules.quietFirstIndex + (hash(id) % rules.quietSpan)
      const c = context(i)
      const p = new Chess(c.fen)
      if (!history[i].capture && !p.inCheck() && pieces(c.fen) >= rules.quietMinPieces && p.moves().length >= rules.quietMinMoves && !p.isGameOver() && c.next)
        quiet.push({ id: 'game-' + id + '-' + (i + 1), elo, ...c, source: site + '#' + (i + 1) })
    }
    // Endgame: a position shortly after the game first reaches seven or fewer pieces.
    if (endgames.length < rules.endgames && elo >= rules.endgameMinElo) {
      const first = history.findIndex((h) => pieces(h.fenAfter) <= rules.endgameMaxPieces)
      if (first < 0) continue
      const i = first + (hash(id) % rules.endgameSpan)
      if (!history[i + 1]) continue
      const c = context(i)
      const p = new Chess(c.fen)
      if (c.fen.split(' ')[2] === '-' && !p.isGameOver() && p.moves().length >= rules.endgameMinMoves)
        endgames.push({ id: 'game-' + id + '-' + (i + 1), elo, ...c, source: site + '#' + (i + 1) })
    }
  }
  return { quiet, endgames, skipped }
}

// ---------------------------------------------------------------- tablebase

// Lichess tablebase move categories are for the side to move *after* the move,
// so invert them to rank moves for the side to move now.
const MOVER = { loss: 4, 'blessed-loss': 3, draw: 2, 'cursed-win': 1, win: 0 }
const CLEAN = new Set(['win', 'draw', 'loss'])
const OUTCOME = ['loss', 'cursed loss', 'draw', 'cursed win', 'win']

/** The known answer for one endgame candidate from its Lichess tablebase response:
 * every move that keeps the best outcome for the side to move. Returns `{ item }`, or
 * `{ reason }` when the position is not used. */
export function tablebaseItem(candidate, tb) {
  if (!tb?.moves?.length) return { reason: 'no tablebase answer' }
  if (!CLEAN.has(tb.category) || !tb.moves.every((m) => CLEAN.has(m.category)))
    return { reason: 'cursed, blessed or unknown outcome' }
  const best = Math.max(...tb.moves.map((m) => MOVER[m.category]))
  const answers = tb.moves.filter((m) => MOVER[m.category] === best).map((m) => m.uci)
  const outcome = OUTCOME[best]
  // Keep positions where the choice matters: a best outcome other than a loss, and
  // at most a third of the legal moves keep it.
  if (outcome === 'loss') return { reason: 'lost whatever is played' }
  if (answers.length > Math.max(1, Math.floor(tb.moves.length / 3))) return { reason: 'too many moves keep the outcome' }
  return {
    item: {
      id: 'endgame-' + candidate.id.replace(/^game-/, ''),
      fen: candidate.fen,
      answers,
      category: 'endgame',
      outcome,
      legalMoves: tb.moves.length,
      prev: candidate.prev,
      next: candidate.next,
      source: 'Lichess game ' + candidate.source + '; answers from the Lichess tablebase API (tablebase.lichess.ovh)',
      license: LICENSE,
    },
  }
}

/** Pick up to `want` endgames in candidate order, at most 60% of them wins and 60%
 * draws. `lookup(fen)` returns the cached tablebase response. */
export function pickEndgames(candidates, lookup, want) {
  const kept = []
  const stats = { win: 0, draw: 0 }
  for (const c of candidates) {
    if (kept.length >= want) break
    const { item } = tablebaseItem(c, lookup(c.fen))
    if (!item || stats[item.outcome] >= want * 0.6) continue
    stats[item.outcome]++
    kept.push(item)
  }
  return { items: kept, stats }
}

// ---------------------------------------------------------------- quiet reference

export const QUIET_RULES = { minGap: 40, maxEval: 250 }

/** Is the full engine's answer for a quiet position clear enough to be a known
 * answer? `result` has `bestmove` and `lines` (MultiPV 2, scores in centipawns from
 * the side to move). Returns 'ok' or the reason it is not used. */
export function quietVerdict(fen, result, rules = QUIET_RULES) {
  const [a, b] = result.lines ?? []
  if (!a || !b || a.scoreType !== 'cp' || b.scoreType !== 'cp') return 'mate or one line'
  if (Math.abs(a.score) > rules.maxEval) return 'eval ' + a.score
  if (a.score - b.score < rules.minGap) return 'gap ' + (a.score - b.score)
  const p = new Chess(fen)
  const move = play(p, result.bestmove)
  if (!move) return 'illegal best move'
  if (move.captured || move.promotion || p.inCheck()) return 'not quiet'
  return 'ok'
}

/** The best move did not change over the last three completed depths. */
export function stableBest(byDepth, depth, bestmove) {
  return [depth - 2, depth - 1, depth].every((d) => byDepth[d] === bestmove)
}

// ---------------------------------------------------------------- the fixture

const FIELDS = ['id', 'fen', 'answers', 'category', 'rating', 'themes', 'outcome', 'legalMoves', 'reference', 'prev', 'next', 'source', 'license']

/** Problems with one fixture item (empty when it is fine). */
export function itemProblems(item) {
  const problems = []
  if (!item.id) problems.push('no id')
  if (!CATEGORIES.includes(item.category)) problems.push('category ' + item.category)
  if (!item.source) problems.push('no source')
  if (item.license !== LICENSE) problems.push('license ' + item.license)
  const b = board(item.fen)
  if (!b) return [...problems, 'bad fen']
  const legal = new Set(b.moves({ verbose: true }).map(uci))
  if (!item.answers?.length) problems.push('no answers')
  for (const answer of item.answers ?? []) if (!legal.has(answer)) problems.push('illegal answer ' + answer)
  if (item.answers?.length >= legal.size) problems.push('every legal move is an answer')
  if (item.prev) {
    const before = board(item.prev.fen)
    if (!before || !play(before, item.prev.uci) || before.fen() !== b.fen()) problems.push('prev does not lead to fen')
  }
  if (item.next && !legal.has(item.next)) problems.push('illegal next ' + item.next)
  if (item.category === 'endgame' && pieces(item.fen) > 7) problems.push('endgame with more than 7 pieces')
  return problems
}

/** Merge the parts into the fixture, in a fixed field order. Throws on duplicate
 * ids or invalid items. */
export function assemble(parts) {
  const suite = parts.flat().map((item) => Object.fromEntries(FIELDS.filter((f) => item[f] !== undefined).map((f) => [f, item[f]])))
  const seen = new Set()
  const errors = []
  for (const item of suite) {
    if (seen.has(item.id)) errors.push(item.id + ': duplicate id')
    seen.add(item.id)
    for (const p of itemProblems(item)) errors.push(item.id + ': ' + p)
  }
  if (errors.length) throw new Error('invalid fixture items:\n' + errors.join('\n'))
  return suite
}

export function counts(suite) {
  return Object.fromEntries(CATEGORIES.map((c) => [c, suite.filter((s) => s.category === c).length]))
}
