export type Color = 'w' | 'b'
export type Tag = 'main' | 'sideline' | 'trap'
export interface Edge {
  uci: string
  san: string
  next: string
  tag: Tag
  weight: number
  idea?: string
  inactive?: boolean
  disabled?: boolean
}
export interface PositionNode {
  moves: Edge[]
  plan?: string
}
export interface Pack {
  id: string
  name: string
  color: Color
  nodes: Record<string, PositionNode>
}
export interface Line { pack: Pack; path: string[] }
export interface Options { dueFirst: boolean; mainOnly: boolean; includeRare: boolean }
export interface CardState {
  uci: string
  due: number
  interval: number
  streak: number
  lapses: number
}
export interface History {
  cards: Record<string, CardState>
  attempts: { key: string; uci: string; correct: boolean; at: number }[]
  seen: string[]
}
