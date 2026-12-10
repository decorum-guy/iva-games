import { lazy, Suspense, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { file, name, rank } from '@chess-2/engine-sdk/geometry'
import type { Palette, SculptureFactory } from './theme'

const Spatial = lazy(() => import('./Board3D'))
const kinds = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const namesRu = ['', 'пешка', 'конь', 'слон', 'ладья', 'ферзь', 'король']
export const pieceLabel = (piece: number, ru: boolean) => piece
  ? (ru ? (piece > 0 ? 'Белые, ' : 'Чёрные, ') + namesRu[Math.abs(piece)]
    : (piece > 0 ? 'White ' : 'Black ') + kinds[Math.abs(piece)])
  : ru ? 'пусто' : 'empty'
export function imageUrl(id: string, piece: number) {
  return '/assets/' + id + '/' + (piece > 0 ? 'w-' : 'b-') + kinds[Math.abs(piece)] + '.svg'
}
export type Cell = { piece?: number; hidden?: boolean; ghost?: number; tag?: string; fragment?: boolean; locked?: boolean }
export type Motion = { from: number; to: number; piece?: number }
export type BoardProps = {
  id: string; palette: Palette; cells: readonly Cell[]; ru: boolean; three: boolean; flipped: boolean; lowAngle?: boolean
  loadSculptures?: () => Promise<SculptureFactory>
  selected?: number; targets?: readonly number[]; marked?: readonly number[]; accent?: readonly number[]
  link?: { from: number; to: number }; badgeTags?: boolean
  danger?: readonly number[]; motion?: readonly Motion[]; pickTile?: boolean
  onPick(at: number): void; onFail(): void
}
export function Board(props: BoardProps) {
  const { id, cells, ru, flipped, three, onPick, marked, accent, danger, targets, selected } = props
  const [focus, setFocus] = useState<number>()
  const order = Array.from({ length: 64 }, (_, i) => flipped ? i ^ 7 : i ^ 56)
  function label(at: number) {
    const cell = cells[at]
    const info = cell.hidden
      ? (ru ? 'туман' : 'fog') + (cell.ghost ? ', ' + (ru ? 'ранее ' : 'last seen ') + pieceLabel(cell.ghost, ru) : '')
      : pieceLabel(cell.piece ?? 0, ru)
    return [name(at), info, cell.tag, targets?.includes(at) ? ru ? 'цель' : 'destination' : ''].filter(Boolean).join(', ')
  }
  function keyboard(event: KeyboardEvent) {
    const initial = focus ?? order[56]
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowUp') - Number(event.key === 'ArrowDown')
    const direction = flipped ? -1 : 1
    if (dx || dy) {
      event.preventDefault()
      const x = Math.max(0, Math.min(7, file(initial) + dx * direction))
      const y = Math.max(0, Math.min(7, rank(initial) + dy * direction))
      setFocus(y * 8 + x)
    } else if (['Enter', ' '].includes(event.key)) {
      event.preventDefault()
      onPick(initial)
    }
  }
  const flatPoint = (at: number) => [flipped ? 7.5 - file(at) : .5 + file(at), flipped ? .5 + rank(at) : 7.5 - rank(at)]
  const linkPath = props.link ? 'M' + flatPoint(props.link.from).join(' ') + 'L' + flatPoint(props.link.to).join(' ') : ''
  return <div className={'ct-stage' + (three ? ' ct-spatial' : '')} role="group" tabIndex={0}
    aria-label={ru ? 'Шахматная доска' : 'Chessboard'} onKeyDown={keyboard}
    onFocus={event => { if (event.target === event.currentTarget && event.currentTarget.matches(':focus-visible')) setFocus(order[56]) }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(undefined) }}>
    {three
      ? <Suspense fallback={<div className="ct-loading">{ru ? 'Расставляем фигуры…' : 'Setting the pieces…'}</div>}>
        <Spatial {...props} focus={focus} />
      </Suspense>
      : <div className="ct-flat">
        <div className="ct-files">{order.slice(0, 8).map(at => <span key={at}>{name(at)[0]}</span>)}</div>
        <div className="ct-ranks">{order.filter((_, n) => n % 8 === 0).map(at => <span key={at}>{rank(at) + 1}</span>)}</div>
        <div className="ct-grid">
          {order.map(at => {
            const cell = cells[at]
            return <button type="button" className={[
              'ct-cell', (file(at) + rank(at)) % 2 ? 'ct-light' : 'ct-dark', cell.hidden ? 'ct-fog' : '',
              selected === at ? 'ct-selected' : '', focus === at ? 'ct-focus' : '',
              marked?.includes(at) ? 'ct-marked' : '', accent?.includes(at) ? 'ct-accent' : '',
              danger?.includes(at) ? 'ct-danger' : '', cell.fragment ? 'ct-fragment' : '',
              cell.locked ? 'ct-locked' : '',
            ].join(' ')} data-square={name(at)} key={at} tabIndex={-1} aria-label={label(at)}
              onClick={() => { setFocus(undefined); onPick(at) }}>
              {cell.piece ? <img alt="" draggable="false" src={imageUrl(id, cell.piece)} /> : null}
              {cell.ghost ? <img className="ct-ghost" alt="" draggable="false" src={imageUrl(id, cell.ghost)} /> : null}
              {cell.tag ? <span className="ct-tag">{cell.tag}</span> : null}
              {targets?.includes(at) ? <i className={cell.piece ? 'ct-capture' : 'ct-target'} /> : null}
            </button>
          })}
          {props.link && <svg aria-hidden="true" viewBox="0 0 8 8" preserveAspectRatio="none"
            style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
            <path d={linkPath} fill="none" stroke={props.palette.frame} strokeWidth=".085" />
            <path d={linkPath} fill="none" stroke={props.palette.signal} strokeWidth=".045" strokeDasharray=".16 .075" />
          </svg>}
        </div>
      </div>}
    {focus !== undefined && <span className="ct-sr" aria-live="polite">{label(focus)}</span>}
  </div>
}
