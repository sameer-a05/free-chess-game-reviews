// Types for select.mjs, so the TypeScript tests can import it.
export type Category = 'tactic' | 'quiet' | 'endgame'

export interface Item {
  id: string
  fen: string
  answers: string[]
  category: Category
  rating?: number
  themes?: string[]
  outcome?: string
  legalMoves?: number
  reference?: Record<string, unknown>
  prev?: { fen: string; uci: string }
  next?: string
  source: string
  license: string
}

export interface Candidate {
  id: string
  elo: number
  fen: string
  prev: { fen: string; uci: string }
  next?: string
  source: string
}

export interface TablebaseResponse {
  category: string
  moves: { uci: string; category: string }[]
}

export interface SearchLine {
  scoreType: 'cp' | 'mate'
  score: number
  pv?: string[]
}

export const LICENSE: 'CC0-1.0'
export const CATEGORIES: Category[]
export function uci(m: { from: string; to: string; promotion?: string }): string
export function pieces(fen: string): number
export function hash(s: string): number

export const PUZZLE_RULES: {
  bands: number[]
  perBand: number
  maxMatesPerBand: number
  maxDeviation: number
  minPopularity: number
  minPlays: number
}
export function pickPuzzles(
  csv: string,
  rules?: typeof PUZZLE_RULES,
): { items: Item[]; perBand: number[]; skipped: { malformed: number; illegal: number; filtered: number } }

export function splitGames(text: string): string[]
export function parseGame(game: string): { tags: Record<string, string>; sans: string[] } | undefined
export const GAME_RULES: Record<string, number>
export function gamePositions(
  text: string,
  options?: Partial<typeof GAME_RULES>,
): { quiet: Candidate[]; endgames: Candidate[]; skipped: { incomplete: number; filtered: number; illegal: number } }

export function tablebaseItem(candidate: Candidate, tb: TablebaseResponse | undefined): { item?: Item; reason?: string }
export function pickEndgames(
  candidates: Candidate[],
  lookup: (fen: string) => TablebaseResponse | undefined,
  want: number,
): { items: Item[]; stats: { win: number; draw: number } }

export const QUIET_RULES: { minGap: number; maxEval: number }
export function quietVerdict(
  fen: string,
  result: { bestmove: string; lines: SearchLine[] },
  rules?: typeof QUIET_RULES,
): string
export function stableBest(byDepth: Record<number, string>, depth: number, bestmove: string): boolean

export function itemProblems(item: Item): string[]
export function assemble(parts: Item[][]): Item[]
export function counts(suite: Item[]): Record<Category, number>
