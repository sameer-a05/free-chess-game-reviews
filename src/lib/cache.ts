import { summarize } from './trends'
import { CACHE_BYTES, CACHE_MAX_GAMES, CACHE_VERSION } from './config'
import { forDisplay, type Review, type ReviewedPly } from './types'
import { LABELS } from './classify'
import type { Position } from './analysis'

const prefix = 'review:'
const encoder = new TextEncoder()
type Cached = Review & { version: number; createdAt: number }

export async function pgnId(pgn: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', encoder.encode(pgn))
  return 'pgn-' + Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join('')
}

function supported(value: unknown): value is Cached {
  const entry = value as Partial<Cached> | null
  return (
    (entry?.version === CACHE_VERSION || entry?.version === 2) &&
    Number.isFinite(entry.createdAt) &&
    Number.isInteger(entry.depth) &&
    Boolean(entry.headers && entry.accuracy && entry.initialFen) &&
    Array.isArray(entry.plies) &&
    entry.plies.length > 0
  )
}

function hasScore(position: Position | undefined) {
  return (
    Number.isFinite(position?.score) &&
    (position?.scoreType === 'cp' || position?.scoreType === 'mate') &&
    (position.scoreType !== 'mate' || position.score !== 0 || Boolean(position.winner)) &&
    Number.isInteger(position.depth) &&
    Array.isArray(position.pv)
  )
}

// Upgrade a 1.2.1 review on read. Leave the source intact until the next normal
// write so merely opening Trends cannot evict entries or race a fresh analysis.
function restore(value: unknown): Cached | undefined {
  if (!supported(value)) return
  if (value.version === CACHE_VERSION) return value
  const plies: ReviewedPly[] = []
  for (const ply of value.plies) {
    if (
      !ply ||
      ply.ply !== plies.length + 1 ||
      !ply.fenAfter ||
      !ply.fenBefore ||
      !ply.bestMoveUci ||
      !ply.bestSan ||
      !LABELS.includes(ply.label) ||
      !Number.isFinite(ply.winBefore) ||
      !Number.isFinite(ply.winAfter) ||
      !hasScore(ply.evalBefore) ||
      !hasScore(ply.evalAfter)
    ) return
    plies.push(forDisplay(ply, plies.at(-1)))
  }
  return { ...value, version: CACHE_VERSION, plies }
}

export async function getReview(id: string): Promise<Review | undefined> {
  const key = prefix + id
  const item = (await browser.storage.local.get(key))[key]
  return restore(item)
}

export async function listReviews(): Promise<Review[]> {
  const stored = await browser.storage.local.get(null)
  return Object.keys(stored)
    .filter((key) => key.startsWith(prefix))
    .map((key) => restore(stored[key]))
    .filter((entry): entry is Cached => entry !== undefined)
    .sort((a, b) => b.createdAt - a.createdAt)
}

function size(key: string, value: unknown) {
  return encoder.encode(key).byteLength + encoder.encode(JSON.stringify(value)).byteLength
}

async function write(key: string, review: Review) {
  const local = browser.storage.local
  const entry: Cached = {
    ...review,
    summary: summarize(review),
    version: CACHE_VERSION,
    createdAt: Date.now(),
  }
  let bytes = size(key, entry)
  const candidates: { key: string; createdAt: number; bytes: number }[] = []
  const expired: string[] = []
  for (const [name, item] of Object.entries(await local.get(null))) {
    if (name === key) continue
    if (!name.startsWith(prefix))
      bytes += size(name, item) // Reserve settings without evicting them.
    else if (!supported(item)) expired.push(name)
    else candidates.push({ key: name, createdAt: item.createdAt, bytes: size(name, item) })
  }
  if (bytes > CACHE_BYTES) throw new Error('This review is too large for the local cache.')

  // Chrome accounts for both key bytes and JSON data. Evict the oldest until
  // the remaining suffix fits, with room for the entry being saved.
  candidates.sort((a, b) => a.createdAt - b.createdAt)
  for (const item of candidates) bytes += item.bytes
  let count = candidates.length + 1
  for (const item of candidates) {
    if (count <= CACHE_MAX_GAMES && bytes <= CACHE_BYTES) break
    expired.push(item.key)
    bytes -= item.bytes
    count--
  }
  if (expired.length) await local.remove(expired)
  await local.set({ [key]: entry })
}

export async function saveReview(id: string, review: Review): Promise<void> {
  const save = () => write(prefix + id, review)
  // Coordinate the read, eviction and write across all open extension tabs.
  if (globalThis.navigator?.locks) await navigator.locks.request('review-cache', save)
  else await save()
}

// A pasted score can be re-analyzed from its own record after a schema change.
export async function previousPgn(id: string): Promise<string | undefined> {
  if (!id.startsWith('pgn-')) return
  const key = prefix + id
  const record = (await browser.storage.local.get(key))[key] as Partial<Review> | undefined
  if (record?.pgn && (await pgnId(record.pgn)) === id) return record.pgn
}
