/**
 * Spaced repetition for repertoire cards (one card = owner-to-move position + repertoire move).
 *
 * SM-2 style with pass/fail grading, because a drill answer is either the repertoire move or not:
 *
 * - First correct answer: due in 1 day. Second consecutive: 6 days. After that the previous
 *   interval is multiplied by the card's ease and rounded to whole days, capped at 180 days.
 * - Ease starts at 2.5 and drops by 0.2 per lapse the card has ever had, down to 1.3 (SM-2's
 *   floor). It is derived from `lapses`, so CardState needs no extra field.
 *   Without lapses the intervals are 1, 6, 15, 38, 95, 180 days.
 * - A lapse (wrong move, or any hint, which the UI records as `correct: false`) resets the streak
 *   and brings the card back after 10 minutes, so it returns in the same session.
 * - A correct answer before the card is due does not advance it (no cramming credit, and the
 *   same early move played in many lines counts once).
 * - Stale-review guard: a card stores the move it was learned for. If the owner edits the
 *   repertoire so the position expects a different move, the old schedule no longer matches:
 *   the replacement gets its own schedule. The old one may still be in use in a different pack.
 * - A real-game departure (dueToday) at an existing card makes it due now and resets its streak
 *   (lapses and ease stay), so the next correct answer schedules 1 day, then 6, then x ease.
 * - History lives in chrome.storage.local under `trainer.history.v1`, bounded to the last 500
 *   answers, 2000 game ids and 5000 cards, and every read-modify-write runs under a Web Lock.
 *   Over the card cap, cards that are not due go first, least recently reviewed first (last
 *   review = due - interval); cards written by the current call are always kept.
 */
import type { CardState, History, Line, Options, Pack } from '../types'
import { candidates, key, targets, type Candidate } from './graph'
import { locked } from './storage'

export const HISTORY_KEY = 'trainer.history.v1'
export const DAY = 86_400_000
/** Retry delay after a lapse. */
export const RETRY = 600_000
export const START_EASE = 2.5
export const LAPSE_PENALTY = 0.2
export const MIN_EASE = 1.3
export const MAX_DAYS = 180
export const MAX_ATTEMPTS = 500
export const MAX_GAMES = 2000
export const MAX_CARDS = 5000
/** Accuracy covers this many recent answers in the pack. */
export const RECENT = 50

export function emptyHistory(): History {
  return { cards: {}, attempts: [], seen: [] }
}

export function ease(lapses: number) {
  return Math.max(MIN_EASE, START_EASE - LAPSE_PENALTY * lapses)
}

/** Next card state after an answer. Intervals and due dates are in milliseconds. */
export function schedule(
  old: CardState | undefined,
  uci: string,
  correct: boolean,
  now: number,
): CardState {
  // An answer for a different move than the card was learned for starts a new card.
  const previous = old?.uci === uci ? old : undefined
  const lapses = previous?.lapses ?? 0
  if (!correct) return { uci, streak: 0, interval: RETRY, due: now + RETRY, lapses: lapses + 1 }
  if (previous && previous.due > now) return previous
  const streak = (previous?.streak ?? 0) + 1
  const days =
    streak === 1 ? 1 : streak === 2 ? 6 : Math.round((ease(lapses) * previous!.interval) / DAY)
  const interval = Math.min(Math.max(days, 1), MAX_DAYS) * DAY
  return { uci, streak, interval, due: now + interval, lapses }
}

function normalizeHistory(value: unknown): History {
  const h = value as Partial<History> | undefined
  if (!h || typeof h !== 'object') return emptyHistory()
  return {
    // A malformed entry must not prevent the other cards from loading or
    // turn the cards dictionary into an array that drops named keys on save.
    cards: Object.fromEntries(Object.entries(h.cards ?? {}).filter(([, card]) =>
      typeof card?.uci === 'string' &&
      [card.due, card.interval, card.streak, card.lapses].every(Number.isFinite),
    )),
    attempts: Array.isArray(h.attempts)
      ? h.attempts.filter((a) => typeof a?.key === 'string' && typeof a.uci === 'string' &&
          typeof a.correct === 'boolean' && Number.isFinite(a.at))
      : [],
    seen: Array.isArray(h.seen) ? h.seen.filter((id) => typeof id === 'string') : [],
  }
}

/** Drops cards beyond `max`: not-due cards first, least recently reviewed first. Cards in
 * `keep` are never dropped. Mutates and returns `history`. */
export function pruneCards(history: History, now: number, keep: Set<string>, max = MAX_CARDS) {
  const excess = Object.keys(history.cards).length - max
  if (excess <= 0) return history
  const due = (card: CardState) => (card.due <= now ? 1 : 0)
  const drop = Object.entries(history.cards)
    .filter(([pos]) => !keep.has(pos))
    .sort(([, a], [, b]) => due(a) - due(b) || a.due - a.interval - (b.due - b.interval))
    .slice(0, excess)
  for (const [pos] of drop) delete history.cards[pos]
  return history
}

export async function loadHistory(): Promise<History> {
  return normalizeHistory((await browser.storage.local.get(HISTORY_KEY))[HISTORY_KEY])
}

// Bundled packs agree where they overlap, but a personal edit can give the
// same position two answers. Keep existing v1 FEN keys and add a move suffix
// only on collision. An alternate can outlive the primary card after pruning.
function cardKey(history: History, pos: string, uci: string) {
  const first = history.cards[pos]
  const alternate = pos + '|' + uci
  return (first && first.uci !== uci) || history.cards[alternate] ? alternate : pos
}

/** Saves one answer. `fen` may be a full FEN or a position key; `uci` is the expected move. */
export function record(fen: string, uci: string, correct: boolean): Promise<History> {
  return locked(HISTORY_KEY, async () => {
    const history = await loadHistory()
    const pos = key(fen)
    const at = Date.now()
    const id = cardKey(history, pos, uci)
    history.cards[id] = schedule(history.cards[id], uci, correct, at)
    history.attempts.push({ key: pos, uci, correct, at })
    history.attempts = history.attempts.slice(-MAX_ATTEMPTS)
    pruneCards(history, at, new Set([id]))
    await browser.storage.local.set({ [HISTORY_KEY]: history })
    return history
  })
}

/** Marks real-game departures due now. Items from a game id that was already processed are
 * ignored, so refreshing the report never re-marks the same game. */
export async function dueToday(items: { key: string; uci: string; id: string }[]): Promise<void> {
  if (!items.length) return
  await locked(HISTORY_KEY, async () => {
    const history = await loadHistory()
    const before = new Set(history.seen)
    const seen = new Set(history.seen)
    const now = Date.now()
    let changed = false
    const touched = new Set<string>()
    for (const item of items) {
      if (before.has(item.id)) continue
      seen.add(item.id)
      changed = true
      const pos = cardKey(history, key(item.key), item.uci)
      const old = history.cards[pos]
      touched.add(pos)
      // A real-game deviation is a request to practice, not a failed drill: due now and the
      // streak starts over, but lapses (and so ease) are untouched.
      history.cards[pos] =
        old?.uci === item.uci
          ? { ...old, due: Math.min(now, old.due), streak: 0 }
          : { uci: item.uci, due: now, streak: 0, lapses: 0, interval: 0 }
    }
    if (changed) {
      history.seen = [...seen].slice(-MAX_GAMES)
      pruneCards(history, now, touched)
      await browser.storage.local.set({ [HISTORY_KEY]: history })
    }
  })
}

export function isDue(history: History, fen: string, uci: string, now = Date.now()) {
  const card = history.cards[cardKey(history, key(fen), uci)]
  return card?.uci === uci && card.due <= now
}

/** True when the position has no card for this move yet (never answered, or edited since). */
export function isNew(history: History, fen: string, uci: string) {
  return history.cards[cardKey(history, key(fen), uci)]?.uci !== uci
}

export function totalDue(packs: Pack[], history: History, now = Date.now()) {
  const due = new Set<string>()
  for (const pack of packs) {
    for (const [pos, uci] of targets(pack)) {
      if (isDue(history, pos, uci, now)) due.add(cardKey(history, pos, uci))
    }
  }
  return due.size
}

export function progress(pack: Pack, history: History, now = Date.now()) {
  const moves = targets(pack)
  let learned = 0,
    due = 0
  for (const [pos, uci] of moves) {
    const card = history.cards[cardKey(history, pos, uci)]
    if (card?.uci !== uci) continue
    if (card.streak > 0) learned++
    if (card.due <= now) due++
  }
  const recent = history.attempts.filter((a) => moves.get(a.key) === a.uci).slice(-RECENT)
  const accuracy = recent.length
    ? Math.round((100 * recent.filter((a) => a.correct).length) / recent.length)
    : null
  return { total: moves.size, due, learned, accuracy }
}

/** Lines whose earliest due prompt is the most overdue. Empty when nothing is due. */
export function mostOverdue(lines: Candidate[], history: History, now: number) {
  let earliest = Infinity
  let priority: Candidate[] = []
  for (const line of lines) {
    let first = Infinity
    for (const prompt of line.prompts) {
      const card = history.cards[cardKey(history, prompt.key, prompt.uci)]
      if (card?.uci === prompt.uci && card.due <= now) first = Math.min(first, card.due)
    }
    if (!Number.isFinite(first)) continue
    if (first < earliest) {
      earliest = first
      priority = []
    }
    if (first === earliest) priority.push(line)
  }
  return priority
}

/** Weighted choice by line probability, deterministic for an injected random(). */
export function weighted(lines: Candidate[], random: () => number): Line | undefined {
  if (!lines.length) return undefined
  let target = random() * lines.reduce((sum, line) => sum + line.weight, 0)
  for (const { pack, path, weight } of lines) {
    target -= weight
    if (target < 0) return { pack, path }
  }
  const { pack, path } = lines.at(-1)!
  return { pack, path }
}

/**
 * The next line to drill from the selected packs. Follows active edges only and picks opponent
 * replies by sample frequency. With dueFirst: lines with the most overdue card come first, then
 * lines that still contain new cards, then everything; otherwise a plain weighted pick.
 */
export function pickLine(
  packs: Pack[],
  history: History,
  options: Options,
  now = Date.now(),
  random = Math.random,
): Line | undefined {
  const lines = packs
    .flatMap((pack) => candidates(pack, options))
    .filter((line) => line.prompts.length)
  if (!lines.length) return undefined
  if (options.dueFirst) {
    const overdue = mostOverdue(lines, history, now)
    if (overdue.length) return weighted(overdue, random)
    const fresh = lines.filter((line) => line.prompts.some((p) => isNew(history, p.key, p.uci)))
    if (fresh.length) return weighted(fresh, random)
  }
  return weighted(lines, random)
}

export function pickDue(packs: Pack[], history: History, now = Date.now()) {
  return totalDue(packs, history, now)
    ? pickLine(packs, history, { dueFirst: true, mainOnly: false, includeRare: true }, now)
    : undefined
}
