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
const paths: Record<Kind, string> = {
  pawn: 'M24 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M27 23h10l3 20H24z',
  rook: 'M18 9h7v7h4V9h6v7h4V9h7v14l-6 5v15H24V28l-6-5z',
  bishop: 'M32 4c-5 8-15 13-12 23c1 4 5 6 8 7l-5 9h18l-5-9c7-2 12-9 6-16L32 4M32 13l8 10',
  knight: 'M22 43l2-14-8-2 4-10 11-8 7-2 8 10-5 6 1 20zM26 18l4 1',
  queen: 'M17 15l8 8 7-14 7 14 8-8-7 28H24z',
  king: 'M29 4h6v7h7v6h-7v7h-6v-7h-7v-6h7zM24 27h16l-3 8 5 8H22l5-8z',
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
      <g fill="currentColor" stroke="var(--piece-stroke)" strokeWidth="2.1" strokeLinejoin="round">
        <path d={paths[kind]} />
        <path d="M21 43h22l4 8v4H17v-4z" />
      </g>
      <path d="M23 49h18" stroke="var(--piece-inlay)" strokeWidth="2.5" />
      <path
        d={connected ? 'M21 59h22' : 'M21 59h7m8 0h7'}
        stroke="var(--piece-link)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}
