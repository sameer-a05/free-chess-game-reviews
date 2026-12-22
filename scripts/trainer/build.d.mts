import type { Chess } from 'chess.js'
import type { Color, Pack } from '../../src/trainer/types'

export type Popularity = Record<string, Record<string, number>>
export interface PgnMove {
  san: string
  comments: string[]
  vars: PgnMove[][]
}
export const ROOT: string
export const REPERTOIRES: string
export const START: string
export function fenKey(fen: string): string
export function turnOf(key: string): Color
export function boardOf(key: string): Chess
export function parsePgn(text: string): { headers: Record<string, string>; line: PgnMove[]; problems: string[] }
export function compile(text: string, options?: { popularity?: Popularity }): { pack: Pack; scope: string[]; exclude: string[]; problems: string[] }
export function serializePack(pack: Pack): string
export function extractPopularity(pack: Pack, sample: Popularity): Popularity
export function serializePopularity(pop: Popularity): string
export function packIds(dir?: string): string[]
export function packFiles(id: string, dir?: string): { pgn: string; json: string; popularity: string; engine: string; exceptions: string }
export function readJson<T>(file: string, fallback: T): T
export function buildPack(id: string, dir?: string): { pack: Pack; scope: string[]; exclude: string[]; problems: string[] }
