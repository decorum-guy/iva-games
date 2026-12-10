import type { GameState, Move, Side } from '../core'
export const ONLINE_PROTOCOL = 'signal-online-v1'
export type Command =
  | Move
  | { kind: 'resign' }
  | { kind: 'claim-draw' }
  | { kind: 'offer-draw' }
  | { kind: 'accept-draw' }
  | { kind: 'rematch' }
export interface OnlineSnapshot {
  roomId: string
  token?: string
  side: Side
  revision: number
  state: GameState
  players: { white: { name: string }; black: { name: string } | null }
  status: 'waiting' | 'playing' | 'finished' | 'abandoned'
  legalActions?: Move[]
  drawOffer?: Side | null
}
export interface OnlineSession {
  roomId: string
  token: string
  side: Side
}
