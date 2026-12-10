import type { PieceType } from '../core'

export function PieceIcon({type,side,className=''}: {
  type: PieceType
  side: 'white' | 'black'
  className?: string
}) {
  const edition=side==='white'?'w':'b'
  return <img className={'wc-portrait '+className} src={`/assets/wildcard/atelier/${edition}-${type}.webp`}
    alt="" draggable={false} aria-hidden="true" />
}
