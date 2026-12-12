import { King, type Move } from '@chess-2/engine-sdk/geometry'
import type { Motion } from '@iva-games/chess-table/board'
import type { Entry } from '../core/rules'

export function pieceMotion(move: Move, piece: number, transfer: Entry['transfer']): Motion[] {
  const { from, to } = move
  const side = Math.sign(piece)
  if (transfer === 'swap') {
    const arc = (p: number) => .39 * side * Math.sin(Math.PI * p)
    return [{ from, to, offsetZ: arc }, { from: to, to: from, offsetZ: p => -arc(p) }]
  }
  if (Math.abs(piece) === King && Math.abs(from - to) === 2) {
    // On the long side their paths cross at 80% of the move. Keep the lanes apart
    // until the rook passes the king, giving the rook more space along the rim.
    const arc = (p: number) => side * (1 - (1 - Math.sin(Math.PI * p)) ** 3)
    return [{ from, to, offsetZ: p => -.34 * arc(p) }, {
      from: from + (to > from ? 3 : -4), to: (from + to) / 2, offsetZ: p => .43 * arc(p),
    }]
  }
  return [move]
}
