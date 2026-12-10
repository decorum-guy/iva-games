import { King, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import { create, slot } from '../core/umbra'
export function exercise(step: number) {
  const waking = Array<number>(64).fill(0),
    shadow = Array<number>(64).fill(0)
  if (step < 2) {
    waking[square('h1')] = King
    waking[square('h8')] = -King
    waking[square(step === 0 ? 'a1' : 'a4')] = Rook
    shadow[square('a4')] = -Rook
  } else {
    waking[square('f6')] = King
    waking[square('g7')] = Queen
    waking[square('h8')] = -King
  }
  return create(
    { board: waking, turn: step === 0 ? 'white' : 'black', castle: 0, ep: -1, quiet: 0 },
    shadow,
    step === 3 ? [slot(0, square('h8'))] : [],
  )
}
