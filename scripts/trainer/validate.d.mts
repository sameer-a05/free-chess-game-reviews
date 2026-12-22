import type { Pack } from '../../src/trainer/types'
import type { Popularity } from './build.mjs'

export interface EngineRecord {
  engine: string
  depth: number
  best: string
  bestCp: number
  moveCp: number
}
export interface CoverageRow {
  key: string
  line: string
  games: number
  covered: number
  replies: number
  status: 'ok' | 'FAIL' | 'low data' | 'no data' | 'leaf' | 'scope'
}
export interface Report {
  id: string
  /** The [Scope] moves in SAN, e.g. "1.e4 c5"; empty when the pack has none. */
  scope: string
  /** The [Exclude] replies in SAN at the first opponent position after the Scope; empty when none. */
  exclude: string
  positions: number
  cards: number
  ownerMoves: number
  maxDepth: number
  exceptions: number
  unusedEngineRecords: number
  coverage: {
    checked: number
    ok: number
    fail: number
    lowData: number
    noData: number
    leaves: number
    leavesWithData: number
    atLeast200: number
  }
  rows: CoverageRow[]
}
export interface Result {
  errors: string[]
  warnings: string[]
  report: Report
}
/** Engine name every record must carry (from engine.mjs). */
export const ENGINE_NAME: string
export const MIN_DEPTH: number
export const MAX_LOSS: number
export const MIN_GAMES: number
export const MIN_COVER: number
export const LOW_SHARE: number
export function validatePack(input: {
  id?: string
  pgn: string
  json?: string
  /** Contents of <id>.popularity.json; undefined means the file is missing, which is an error. */
  popularity?: Popularity
  engine?: Record<string, EngineRecord>
  exceptions?: Record<string, string>
}): Result
export function crossPackErrors(packs: Pack[], only?: string[]): string[]
export function formatReport(result: Result, options?: { verbose?: boolean }): string
