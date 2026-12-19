import type { CardState, History, Line, Options, Pack } from '../types'
import { candidates, key, targets } from './graph'
import { locked } from './storage'

const STORAGE = 'trainer.history.v1'
const DAY = 86_400_000
const RETRY = 600_000
const MAX_ATTEMPTS = 500
const MAX_GAMES = 2000

export function emptyHistory(): History {
  return { cards: {}, attempts: [], seen: [] }
}

/** Intervals and due dates use milliseconds. Early correct repetitions
 * (often the same opening move) don't count as additional days of recall. */
export function schedule(
  old: CardState | undefined,
  uci: string,
  correct: boolean,
  now: number,
): CardState {
  const previous = old?.uci === uci ? old : undefined
  const lapses = previous?.lapses ?? 0
  if (!correct) return { uci, streak: 0, interval: RETRY, due: now + RETRY, lapses: lapses + 1 }
  if (previous && previous.due > now) return previous
  const streak = (previous?.streak ?? 0) + 1
  const days = streak === 1 ? 1 : streak === 2 ? 6 : Math.round((2.5 * previous!.interval) / DAY)
  const interval = Math.min(days, 180) * DAY
  return { uci, streak, interval, due: now + interval, lapses }
}

export async function loadHistory(): Promise<History> {
  const value = (await browser.storage.local.get(STORAGE))[STORAGE] as History | undefined
  return value ?? emptyHistory()
}

export function record(fen: string, uci: string, correct: boolean): Promise<History> {
  return locked(STORAGE, async () => {
    const history = await loadHistory()
    const pos = key(fen)
    const at = Date.now()
    history.cards[pos] = schedule(history.cards[pos], uci, correct, at)
    history.attempts.push({ key: pos, uci, correct, at })
    history.attempts = history.attempts.slice(-MAX_ATTEMPTS)
    await browser.storage.local.set({ [STORAGE]: history })
    return history
  })
}

export async function dueToday(items: { key: string; uci: string; id: string }[]): Promise<void> {
  if (!items.length) return
  await locked(STORAGE, async () => {
    const history = await loadHistory()
    const seen = new Set(history.seen)
    const now = Date.now()
    let changed = false
    for (const item of items) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      changed = true
      const pos = key(item.key)
      const old = history.cards[pos]
      // A real-game deviation is a request to practice, not a failed drill.
      history.cards[pos] =
        old?.uci === item.uci
          ? { ...old, due: Math.min(now, old.due) }
          : { uci: item.uci, due: now, streak: 0, lapses: 0, interval: 0 }
    }
    if (changed) {
      history.seen = [...seen].slice(-MAX_GAMES)
      await browser.storage.local.set({ [STORAGE]: history })
    }
  })
}

export function isDue(history: History, fen: string, uci: string, now = Date.now()) {
  const card = history.cards[key(fen)]
  return card?.uci === uci && card.due <= now
}

export function totalDue(packs: Pack[], history: History, now = Date.now()) {
  const due = new Set<string>()
  for (const pack of packs) {
    for (const [pos, uci] of targets(pack)) {
      if (isDue(history, pos, uci, now)) due.add(pos)
    }
  }
  return due.size
}

export function progress(pack: Pack, history: History, now = Date.now()) {
  const moves = targets(pack)
  let learned = 0,
    due = 0
  for (const [pos, uci] of moves) {
    const card = history.cards[pos]
    if (card?.uci !== uci) continue
    if (card.streak > 0) learned++
    if (card.due <= now) due++
  }
  const recent = history.attempts.filter((a) => moves.get(a.key) === a.uci).slice(-50)
  const accuracy = recent.length
    ? Math.round((100 * recent.filter((a) => a.correct).length) / recent.length)
    : null
  return { total: moves.size, due, learned, accuracy }
}

export function pickLine(
  packs: Pack[],
  history: History,
  options: Options,
  now = Date.now(),
  random = Math.random,
): Line | undefined {
  let lines = packs.flatMap((pack) => candidates(pack, options)).filter((line) => line.prompts.length)
  if (!lines.length) return undefined
  if (options.dueFirst) {
    let earliest = Infinity
    let priority: typeof lines = []
    for (const line of lines) {
      let first = Infinity
      for (const prompt of line.prompts) {
        const card = history.cards[prompt.key]
        if (card?.uci === prompt.uci && card.due <= now) first = Math.min(first, card.due)
      }
      if (!Number.isFinite(first)) continue
      if (first < earliest) {
        earliest = first
        priority = []
      }
      if (first === earliest) priority.push(line)
    }
    if (priority.length) lines = priority
  }
  let target = random() * lines.reduce((sum, line) => sum + line.weight, 0)
  for (const { pack, path, weight } of lines) {
    target -= weight
    if (target < 0) return { pack, path }
  }
  const { pack, path } = lines.at(-1)!
  return { pack, path }
}

export function pickDue(packs: Pack[], history: History, now = Date.now()) {
  return totalDue(packs, history, now)
    ? pickLine(packs, history, { dueFirst: true, mainOnly: false, includeRare: true }, now)
    : undefined
}
