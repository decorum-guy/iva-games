import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { PieceType, Side } from '../core'

export function PieceIcon({ type, side = 'white', size = 44, active = false }: { type: PieceType; side?: Side; size?: number; active?: boolean }) {
  const edition = side === 'white' ? 'w' : 'b'
  const portrait = `${edition}-${type}${active ? '-active' : ''}.webp`
  return <img className="od-piece-icon" src={chessArtUrl(`/assets/overdrive/portraits/${portrait}`)}
    width={size} height={size} alt="" draggable={false} aria-hidden="true" />
}
