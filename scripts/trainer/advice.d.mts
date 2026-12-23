import type { Color, Pack } from '../../src/trainer/types'

export interface AdviceFile {
  engine?: string
  depth?: number
  /** "<position>" -> [best move, score], "<position>|<uci>" -> score. */
  records?: Record<string, number | [string, number]>
}
export interface Reviewed {
  at: string
  text: string
  move: string
  reason: string
}
export interface Item {
  san: string
  side: Color
  status: 'legal' | 'later' | 'played' | 'impossible' | 'illegal'
  board?: 'exact' | 'reply' | 'free' | 'named'
  on?: string
  uci?: string
  judged?: boolean
  exempt?: boolean
  fault?: string
  at: string
  text: string
}
export interface AdviceReport {
  id: string
  texts: number
  moves: number
  judged: number
  exempt: number
  later: number
  played: number
  impossible: number
  illegal: number
  engine: number
  reviewed: number
}
export interface AdviceText {
  kind: 'idea' | 'plan'
  at: string
  text: string
  color: Color
  before?: string
  after: string
  own?: string
  path: string[]
  sans: string[]
}
export type Query = { key: string; uci?: string }
export type Answer = { best?: string; cp: number }

export const DEPTH: number
export const MAX_DROP: number
export function mentions(text: string): { san: string; side: Color; chained: boolean; clause: string }[]
export function readText(item: AdviceText): Generator<Query, Omit<Item, 'at' | 'text'>[], Answer>
export function texts(pack: Pack): AdviceText[]
export function checkAdvice(pack: Pack, file?: AdviceFile, reviewed?: Reviewed[]): { errors: string[]; report: AdviceReport; items: Item[]; used: Set<string> }
export function formatAdvice(result: { errors: string[]; report: AdviceReport }): string
export function loadAdvice(id: string): { file: AdviceFile; reviewed: Reviewed[] }
export function fillAdvice(pack: Pack, workers?: number): Promise<void>
export function adviceFiles(id: string): { records: string; reviewed: string }
