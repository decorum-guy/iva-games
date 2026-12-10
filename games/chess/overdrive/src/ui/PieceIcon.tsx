import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { PieceType, Side } from '../core'

export function PieceIcon({ type, side = 'white', size = 44 }: { type: PieceType; side?: Side; size?: number }) {
  const edition = side === 'white' ? 'w' : 'b'
  return <img className="od-piece-icon" src={chessArtUrl(`/assets/overdrive/portraits/${edition}-${type}.webp`)}
    width={size} height={size} alt="" draggable={false} aria-hidden="true" />
}
