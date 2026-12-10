import { King, Knight, Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import { create } from '../core/paradox'
import type { Pair } from '../core/paradox'
export function exercise(step: number) {
  const fixtures: Record<string, number>[] = [
    { a1: King, e4: Knight, h8: -King, b7: -Queen, h7: -Rook, g7: -Pawn },
    { a1: King, h8: -King, c3: Knight, f3: Knight, d5: -Rook, g5: -Rook },
    { e1: King, a8: -King, e2: -Rook, h2: -Rook },
  ]
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(fixtures[step])) board[square(at)] = piece
  const pairs: Pair[] =
    step === 0
      ? []
      : step === 1
        ? [
            [square('c3'), square('f3')],
            [square('d5'), square('g5')],
          ]
        : [[square('e2'), square('h2')]]
  return create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0 }, pairs)
}
