import type { Move, PieceSymbol } from 'chess.js'
import { side, type Side } from './core.ts'

// Inventory is historical. A promoted pawn wasn't captured, and taking its successor
// records the new piece. The point lead always comes from the displayed position.
const value: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const order = 'pnbrq'
export function material(fen: string, moves: readonly Move[]) {
  const taken: Record<Side, PieceSymbol[]> = { white: [], black: [] }
  for (const move of moves) if (move.captured) taken[side(move.color)].push(move.captured)
  let net = 0
  for (const c of fen.split(' ')[0]) {
    const symbol = c.toLowerCase() as PieceSymbol
    if (value[symbol]) net += value[symbol] * (c === symbol ? -1 : 1)
  }
  for (const list of Object.values(taken)) list.sort((a, b) => order.indexOf(a) - order.indexOf(b))
  return { taken, net }
}
export function displayed(
  moves: Move[],
  ply: number,
  branch?: { fen: string; moves: Move[]; cursor: number },
  attempt?: Move,
) {
  if (branch) {
    const start = moves[ply - 1]?.after === branch.fen ? ply : Math.max(0, ply - 1)
    return moves.slice(0, start).concat(branch.moves.slice(0, branch.cursor))
  }
  const history = moves.slice(0, ply)
  return attempt ? [...history, attempt] : history
}
