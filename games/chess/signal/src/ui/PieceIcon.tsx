import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { Kind, Side } from '../core'
export const pieceNames = {
  ru: {
    pawn: 'Пешка',
    knight: 'Конь',
    bishop: 'Слон',
    rook: 'Ладья',
    queen: 'Ферзь',
    king: 'Король',
  },
  en: {
    pawn: 'Pawn',
    knight: 'Knight',
    bishop: 'Bishop',
    rook: 'Rook',
    queen: 'Queen',
    king: 'King',
  },
}
export function PieceIcon({
  kind,
  color,
  connected = true,
}: {
  kind: Kind
  color: Side
  connected?: boolean
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`piece-icon ${color} ${connected ? 'connected' : 'disconnected'}`}
    >
      <image transform={kind === 'pawn' ? `translate(32 32) scale(${pawnScale('signal', '2d')}) translate(-32 -32)` : undefined} href={chessArtUrl('/assets/signal/atelier/' + (color === 'white' ? 'w-' : 'b-') + kind + '.webp')}
        x="0" y="-1" width="64" height="62" />
      <path
        d={connected ? 'M21 59h22' : 'M21 59h7m8 0h7'}
        stroke="var(--piece-link)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
