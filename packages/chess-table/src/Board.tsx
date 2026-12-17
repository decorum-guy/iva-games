import { pawnScale } from './pawn-scale'
import { chessArtUrl } from './art-url'
import { layerMarkerUrl, layerMarkerWidth, type LayerMarker } from './layer-marker'
import { lazy, Suspense, useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { file, name, rank } from '@chess-2/engine-sdk/geometry'
import type { BoardArt, Palette, SculptureFactory } from './theme'

const Spatial = lazy(() => import('./Board3D'))
const kinds = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const namesRu = ['', 'пешка', 'конь', 'слон', 'ладья', 'ферзь', 'король']
export const pieceLabel = (piece: number, ru: boolean) => piece
  ? (ru ? (piece > 0 ? 'Белые, ' : 'Чёрные, ') + namesRu[Math.abs(piece)]
    : (piece > 0 ? 'White ' : 'Black ') + kinds[Math.abs(piece)])
  : ru ? 'пусто' : 'empty'
export function imageUrl(theme: string | Pick<BoardProps, 'id' | 'palette'> & {flipped?: boolean}, piece: number, shadow = false) {
  const id = typeof theme === 'string' ? theme : theme.id
  const reverse = typeof theme !== 'string' && theme.flipped && theme.palette.sculptedPortraits
  const layer = shadow && typeof theme !== 'string' && theme.palette.shadowMaterials ? '-shadow' : ''
  const basename = (piece > 0 ? 'w-' : 'b-') + kinds[Math.abs(piece)] + layer + (reverse ? '-reverse' : '')
  const photographed = typeof theme !== 'string' && (theme.palette.sculptures || theme.palette.sculptedPortraits)
  return chessArtUrl('/assets/' + id + '/' + (photographed ? 'sculpted-v1/' + basename + '.webp' : basename + '.svg'))
}
export type Cell = { piece?: number; portrait?: string; shadowPiece?:number; description?:string; hidden?: boolean; ghost?: number; tag?: string; tagLabel?: string; tagStyle?: 'score' | 'price'; fragment?: boolean; locked?: boolean; captureTarget?: boolean; layerMarker?: LayerMarker }
export type Motion = {
  from: number; to: number; piece?: number; wrap?: number
  /** Optional transverse displacement in board units for pieces passing each other on a rank. */
  offsetZ?: (progress: number) => number
}
export type BoardProps = {
  id: string; palette: Palette; cells: readonly Cell[]; ru: boolean; three: boolean; flipped: boolean; lowAngle?: boolean
  loadSculptures?: () => Promise<SculptureFactory>
  art?: BoardArt; openRank?: number | null
  drawFrame?: (ctx: CanvasRenderingContext2D, tile: number, edge: number) => void
  /** Draw on top of the frame in tile units, centered on the square and facing the viewer. */
  drawBadge?: (ctx: CanvasRenderingContext2D, tag: string) => void
  /** Face the viewer instead of painting a small instruction into the tilted board. */
  badgeIcon?: (tag: string) => HTMLCanvasElement
  lesson?: boolean
  /** Use outlines when a square’s original colour determines the piece’s moves. */
  frameHighlights?: boolean
  selected?: number; targets?: readonly number[]; marked?: readonly number[]; accent?: readonly number[]
  links?: readonly (readonly [number, number])[]
  link?: { from: number; to: number }; badgeTags?: boolean
  danger?: readonly number[]; motion?: readonly Motion[]; pickTile?: boolean
  onInspect?(at: number | undefined, pin?: boolean): void
  /** A stationary long press inspects a square without playing the pending move. */
  onInspectHold?(): void
  onPick(at: number): void; onFail(): void
}
function markerStyle(marker: LayerMarker, lesson?: boolean) {
  const size = layerMarkerWidth(marker)
  return {
    width: lesson ? `clamp(${size}%, ${size / 2}px, ${size * 1.6}%)` : size + '%',
    aspectRatio: size + ' / 24',
    backgroundImage: 'url("' + layerMarkerUrl(marker) + '")',
  }
}

export function Board(props: BoardProps) {
  const { cells, ru, flipped, three, onPick, targets } = props
  const stage = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState<number>()
  const touch = useRef<{ id: number; time: number; x: number; y: number; lastX: number; lastY: number } | undefined>(undefined)
  const held = useRef(false)
  const order = Array.from({ length: 64 }, (_, i) => flipped ? i ^ 7 : i ^ 56)
  function label(at: number) {
    const cell = cells[at]
    const info = cell.hidden
      ? (ru ? 'туман' : 'fog') + (cell.ghost ? ', ' + (ru ? 'ранее ' : 'last seen ') + pieceLabel(cell.ghost, ru) : '')
      : pieceLabel(cell.piece ?? 0, ru)
    return [name(at), cell.description ?? info, cell.tagLabel ?? cell.tag, targets?.includes(at) ? ru ? 'цель' : 'destination' : ''].filter(Boolean).join(', ')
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
      const next = y * 8 + x
      setFocus(next)
      props.onInspect?.(next)
    } else if (['Enter', ' '].includes(event.key)) {
      event.preventDefault()
      onPick(initial)
    }
  }
  function pointerPick(at: number) {
    if (held.current) return
    onPick(at)
  }
  const flat = <FlatBoard {...props} order={order} focus={focus} label={label} onPick={at => {
    if (three) stage.current?.focus({ preventScroll: true })
    setFocus(undefined)
    pointerPick(at)
  }} />
  return <div ref={stage} className={'ct-stage' + (three ? ' ct-spatial' : '')} role="group" tabIndex={0}
    aria-label={ru ? 'Шахматная доска' : 'Chessboard'} onKeyDown={keyboard}
    onFocus={event => {
      if (event.target === event.currentTarget && event.currentTarget.matches(':focus-visible')) {
        setFocus(order[56])
        props.onInspect?.(order[56])
      }
    }}
    onPointerDownCapture={event => {
      if (props.lesson) setFocus(undefined)
      if (!props.onInspect) return
      held.current = false
      touch.current = event.pointerType === 'touch' ? {
        id: event.pointerId, time: event.timeStamp, x: event.clientX, y: event.clientY,
        lastX: event.clientX, lastY: event.clientY,
      } : undefined
    }}
    onPointerMoveCapture={props.onInspect && (event => {
      const start = touch.current
      if (start?.id === event.pointerId) {
        start.lastX = event.clientX
        start.lastY = event.clientY
      }
    })}
    onPointerUpCapture={props.onInspect && (event => {
      const start = touch.current
      if (start?.id === event.pointerId) {
        const missingPoint = event.clientX === 0 && event.clientY === 0
        const x = missingPoint ? start.lastX : event.clientX
        const y = missingPoint ? start.lastY : event.clientY
        const moved = Math.hypot(x - start.x, y - start.y) > 12
        held.current = event.timeStamp - start.time >= 450 || moved
        if (held.current && !moved) props.onInspectHold?.()
      }
      touch.current = undefined
    })}
    onPointerCancelCapture={props.onInspect && (() => { touch.current = undefined; held.current = true })}
    onContextMenu={props.onInspect && (event => { if (touch.current) event.preventDefault() })}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(undefined) }}>
    {three
      ? <Suspense fallback={flat}>
        <Spatial {...props} focus={focus} onPick={pointerPick}/>
      </Suspense>
      : flat}
    {focus !== undefined && <span className="ct-sr" aria-live="polite">{label(focus)}</span>}
  </div>
}

function FlatBoard(props: BoardProps & { order: number[]; focus?: number; label(at: number): string }) {
  const { cells, order, flipped, focus, selected, marked, accent, danger, targets, label, onPick } = props
  const linkMask = useId()
  const flatPoint = (at: number) => [flipped ? 7.5 - file(at) : .5 + file(at), flipped ? .5 + rank(at) : 7.5 - rank(at)]
  const linkPath = props.link ? 'M' + flatPoint(props.link.from).join(' ') + 'L' + flatPoint(props.link.to).join(' ') : ''
  return <div className="ct-flat">
    <div className="ct-files">{order.slice(0, 8).map(at => <span key={at}>{name(at)[0]}</span>)}</div>
    <div className="ct-ranks">{order.filter((_, n) => n % 8 === 0).map(at => <span key={at}>{rank(at) + 1}</span>)}</div>
    <div className={props.frameHighlights ? 'ct-grid ct-frame-highlights' : 'ct-grid'}
      data-study-tags={props.lesson ? props.badgeTags && !props.frameHighlights ? 'badges' : 'marks' : undefined}>
      {props.links?.length ? <svg className="ct-links" viewBox="0 0 8 8" aria-hidden="true">
        <defs>
          <mask id={linkMask} x="0" y="0" width="8" height="8" maskUnits="userSpaceOnUse">
            <rect width="8" height="8" fill="white" />
            <g style={{filter: 'brightness(0)'}}>
              {order.map((at, i) => cells[at].piece ? <image key={at}
                href={cells[at].portrait ?? imageUrl(props, cells[at].piece!)}
                x={i % 8 + .01} y={Math.floor(i / 8) + .01} width=".98" height=".98" /> : null)}
            </g>
          </mask>
        </defs>
        <g mask={'url(#' + linkMask + ')'}>{props.links.map(([a,b]) => {
          const i=order.indexOf(a), j=order.indexOf(b)
          const x=i%8+.5, y=Math.floor(i/8)+.5
          const dx=j%8+.5-x, dy=Math.floor(j/8)+.5-y, unit=Math.hypot(dx,dy)
          if(!unit)return null
          const points={x1:x+.30*dx/unit,y1:y+.30*dy/unit,x2:x+dx-.30*dx/unit,y2:y+dy-.30*dy/unit}
          return <g key={a+'-'+b}><line {...points} stroke="#282637" strokeWidth=".095"/><line {...points} stroke="var(--ct-signal)" strokeWidth=".052"/></g>
        })}</g>
      </svg> : null}
      {order.map(at => {
        const cell = cells[at]
        const portraitStyle = (piece: number) => Math.abs(piece) === 1 ? { scale: pawnScale(props.id, '2d') } : undefined
        // Closing the goal dialog can send pointerenter to a piece under a
        // stationary cursor. Only deliberate movement should open its card.
        const inspect = props.onInspect && ((event: PointerEvent<HTMLButtonElement>) => {
          if (event.pointerType === 'touch' || event.buttons) return
          if (!props.lesson || event.movementX || event.movementY) props.onInspect?.(at)
        })
        return <button type="button" className={[
          'ct-cell', (file(at) + rank(at)) % 2 ? 'ct-light' : 'ct-dark', cell.hidden ? 'ct-fog' : '',
          selected === at ? 'ct-selected' : '', focus === at ? 'ct-focus' : '',
          marked?.includes(at) ? 'ct-marked' : '', accent?.includes(at) ? 'ct-accent' : '',
          danger?.includes(at) ? 'ct-danger' : '', cell.fragment ? 'ct-fragment' : '',
          cell.locked ? 'ct-locked' : '', cell.shadowPiece && cell.piece ? 'ct-layer-pair' : '',
        ].join(' ')} data-square={name(at)} key={at} tabIndex={-1} aria-label={label(at)}
          onPointerEnter={props.lesson ? undefined : inspect}
          onPointerMove={props.lesson ? inspect : undefined}
          onPointerDown={props.onInspect && (event => { if (event.pointerType === 'touch') props.onInspect?.(at, true) })}
          onFocus={props.onInspect && (() => props.onInspect?.(at))}
          onClick={() => onPick(at)}>
          {cell.piece ? <img style={portraitStyle(cell.piece)} alt="" draggable="false" src={cell.portrait ?? imageUrl(props, cell.piece)} /> : null}
          {cell.shadowPiece ? <img style={portraitStyle(cell.shadowPiece)} className="ct-shadow-piece" alt="" draggable="false" src={imageUrl(props, cell.shadowPiece, true)} /> : null}
          {cell.ghost ? <img style={portraitStyle(cell.ghost)} className="ct-ghost" alt="" draggable="false" src={imageUrl(props, cell.ghost)} /> : null}
          {cell.layerMarker ? <span className="ct-layer-marker" aria-hidden="true" style={markerStyle(cell.layerMarker, props.lesson)} /> : cell.tag ? <span className={cell.tagStyle ? 'ct-tag ct-' + cell.tagStyle : 'ct-tag'} data-edge={cell.tag === '‹' ? 'left' : cell.tag === '›' ? 'right' : undefined}>{cell.tag}</span> : null}
          {targets?.includes(at) ? <i className={
            (cell.captureTarget ?? Boolean(cell.piece || cell.shadowPiece)) ? 'ct-capture'
            : cell.piece || cell.shadowPiece ? 'ct-target ct-layer-pass' : 'ct-target'
          } /> : null}
        </button>
      })}
      {props.link && <svg aria-hidden="true" viewBox="0 0 8 8" preserveAspectRatio="none"
        style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
        <path d={linkPath} fill="none" stroke={props.palette.frame} strokeWidth=".085" />
        <path d={linkPath} fill="none" stroke={props.palette.signal} strokeWidth=".045" strokeDasharray=".16 .075" />
      </svg>}
    </div>
  </div>
}
