import { pawnScale } from '@iva-games/chess-table/pawn-scale'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import type { PieceType } from '../core'

export function PieceIcon({type,side,className='',ice=false,blood=false}: {
  type: PieceType
  side: 'white' | 'black'
  className?: string
  ice?: boolean
  blood?: boolean
}) {
  const edition=side==='white'?'w':'b'
  const finish=(ice ? '-frost' : '')+(blood ? '-debt' : '')
  return <img style={type === 'pawn' ? { scale: pawnScale('wildcard', '2d') } : undefined} className={'wc-portrait '+className} src={chessArtUrl(`/assets/wildcard/atelier/${edition}-${type}${finish}.webp`)}
    alt="" draggable={false} aria-hidden="true" />
}
