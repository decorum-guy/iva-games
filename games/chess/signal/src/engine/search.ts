import { searchGame } from '@chess-2/engine-sdk'
import type { GameAdapter, SearchBudget, SearchOptions } from '@chess-2/engine-sdk'
import {
  canClaimDraw,
  claimDraw,
  inCheck,
  legalMoves,
  moveKey,
  network,
  pieceAt,
  positionKey,
  transition,
} from '../core'
import type { GameState, Kind, Move, Side } from '../core'
export type EngineAction = Move | { kind: 'claim-draw' }
export const presets: (SearchBudget & { level: number; elo: number })[] = Array.from(
  { length: 10 },
  (_, i) => ({
    level: i + 1,
    elo: 400 + i * 200,
    maxDepth: i < 2 ? 1 : i < 5 ? 2 : i < 8 ? 3 : 4,
    maxNodes: [24, 48, 90, 150, 250, 400, 650, 1000, 1600, 2500][i],
    maxTimeMs: [100, 140, 200, 280, 400, 550, 700, 900, 1200, 1600][i],
    temperature: [180, 120, 80, 45, 25, 15, 8, 3, 1, 0][i],
  }),
)
const values: Record<Kind, number> = {
  pawn: 100,
  knight: 320,
  bishop: 340,
  rook: 530,
  queen: 970,
  king: 0,
}
export function evaluate(s: GameState, side: Side): number {
  let score = 0
  for (const color of ['white', 'black'] as const) {
    const connected = new Set(network(s, color).connected),
      sign = color === side ? 1 : -1
    for (const p of s.pieces.filter((p) => p.color === color)) {
      const x = p.square % 8,
        y = Math.floor(p.square / 8),
        center = 3.5 - (Math.abs(x - 3.5) + Math.abs(y - 3.5)) / 2,
        active = connected.has(p.id)
      score +=
        sign *
        (values[p.kind] +
          (p.kind === 'king' ? 0 : active ? values[p.kind] * 0.12 : -values[p.kind] * 0.12) +
          center * (p.kind === 'king' ? -3 : 9) +
          (p.kind === 'pawn' ? (color === 'white' ? y : 7 - y) * 6 : 0))
    }
    if (inCheck(s, color)) score -= sign * 32
  }
  return score
}
export const adapter: GameAdapter<GameState, EngineAction, Side> = {
  id: 'signal',
  version: 'signal@1-engine1',
  information: 'perfect',
  player: (s) => s.turn,
  legalActions: (s) =>
    canClaimDraw(s) ? [...legalMoves(s), { kind: 'claim-draw' }] : legalMoves(s),
  outcomes: () => [{ chance: undefined, weight: 1 }],
  apply: (s, m) => ('kind' in m ? claimDraw(s) : transition(s, m, false)),
  terminal: (s) => s.result,
  evaluate,
  actionKey: (m) => ('kind' in m ? 'claim-draw' : moveKey(m)),
  turnsElapsed: (a, b) => Math.max(1, b.ply - a.ply),
  canEvaluate: () => true,
  cacheIdentity: (s) => ({ position: positionKey(s) + '|' + s.quietPly, history: s.repetition }),
  orderActions: (s, moves) =>
    moves.map((action) => ({
      action,
      priority:
        'kind' in action
          ? 0
          : (pieceAt(s, action.to)
              ? values[pieceAt(s, action.to)!.kind] * 10 - values[pieceAt(s, action.from)!.kind]
              : 0) + (action.promotion ? values[action.promotion] : 0),
    })),
  fallbackScore: (s, a, p, priority) => ('kind' in a ? 0 : evaluate(s, p) + priority * 0.01),
}
export function search(s: GameState, level = 3, options: SearchOptions = {}) {
  return searchGame(adapter, s, presets[Math.max(0, Math.min(9, level - 1))], options)
}
