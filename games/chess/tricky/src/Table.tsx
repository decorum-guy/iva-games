import { useContext, type ComponentProps } from 'react'
import type { Move } from 'chess.js'
import { opposite, type Side } from './core.ts'
import { Board, Language, pieceName, useT, useSide } from './ui.tsx'
import { material } from './material.ts'
type Props = ComponentProps<typeof Board> & { moves: Move[] }
export function Table({ moves, ...props }: Props) {
  const t = useT(),
    side = useSide(),
    en = useContext(Language)
  const { taken, net } = material(props.fen, moves)
  function row(owner: Side) {
    const all = taken[owner],
      color = owner === 'white' ? 'b' : 'w',
      lead = net * (owner === 'white' ? 1 : -1)
    let offset = 0
    const pieces = all.map((kind, i) => {
      if (i) offset += all[i - 1] === kind ? 37 : 80
      return <use key={i} href={'#rack-' + color + kind} x={offset} width={100} height={100} />
    })
    const width = 100 + offset
    const desc =
      side(owner) +
      ' · ' +
      t('Взятые фигуры', 'Captured pieces') +
      ' ' +
      (all.map((k) => pieceName[k][+en]).join(', ') || t('нет', 'none')) +
      (lead > 0 ? ' · +' + lead : '')
    return (
      <div
        key={owner}
        className={'material by-' + owner}
        data-owner={owner}
        title={desc}
        role="img"
        aria-label={desc}
      >
        <span aria-hidden>
          <i className={'disc ' + owner} />
          {side(owner)}
        </span>
        {!!all.length && (
          <svg
            aria-hidden
            className="captured"
            viewBox={'0 0 ' + width + ' 100'}
            style={{ aspectRatio: width + ' / 100', width: width / 100 + 'em' }}
            preserveAspectRatio="xMinYMid meet"
          >
            {pieces}
          </svg>
        )}
        {lead > 0 && (
          <b aria-hidden className="plus">
            +{lead}
          </b>
        )}
      </div>
    )
  }
  return (
    <div className="tabletop">
      {row(opposite(props.bottom))}
      <Board {...props} />
      {row(props.bottom)}
    </div>
  )
}
