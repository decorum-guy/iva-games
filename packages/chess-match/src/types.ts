import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'

export type Game = 'market' | 'seam' | 'impostor'
export const games: readonly Game[] = ['market', 'seam', 'impostor']
export type Pair<T> = Record<Side, T>
export type Market = { game: 'market'; prices: number[]; score: Pair<number>; lead: Side | null }
export type Seam = { game: 'seam'; row: number | null }
export type Impostor = {
  game: 'impostor'
  // Entry i carries the publicly trackable identity of the officer from origins[i].
  officers: number[]
  picks: Pair<number | null>
  ready: Pair<boolean>
  revealed: Pair<boolean>
}
export type Special = Market | Seam | Impostor
export type Step = Move & { kind: 'move' | 'reveal' }
export type Action = Step | { kind: 'recruit'; origin: number }
export type Command = Action | { kind: 'resign' | 'offer-draw' | 'accept-draw' }
export type Ending = 'mate' | 'lead' | 'stalemate' | 'kings' | 'repeat' | 'fifty' | 'agreement' | 'resignation'
export type Result = { winner: Side | null; reason: Ending }
export type Event = {
  side: Side; move: Step; piece: number; captured: number; check: boolean
  irreversible: boolean; previousEp: number; price?: number; previousRow?: number | null; row?: number | null; path?: number[]
}
export type State = {
  version: 1; position: Position; special: Special; history: Event[]
  repetitions: Record<string, number>; result: Result | null; offer: Side | null
}
export type View = Omit<State, 'repetitions'> & { publicCounts?: Record<string, number> }
