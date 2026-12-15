import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { contacts } from '../art/motion'
import { createStage, type Snapshot } from '../art/stage'
import type { Layout, ScreenPoint } from '../art/camera'
import { cells, coordinate, x, y } from '../core/board'
import { head, site } from '../core/city'
import { paint, ink } from '../art/kit'

/** Move the same pair of canvases between the postcard, the table and
 * the lesson. A switch of scene or StrictMode remount can reuse compiled
 * programs, models, the environment and WebGL backing store. */
class Surface {
  canvas = document.createElement('canvas')
  effects = document.createElement('canvas')
  world: ReturnType<typeof createStage> | null = null
  mounted = false
  constructor() {
    this.canvas.className = 'mv-scene'
    this.effects.className = 'mv-effects'
  }
  release(lost: boolean) {
    this.mounted = false
    const dispose = () => {
      if (!this.mounted) {
        this.world?.dispose()
        this.world = null
      }
    }
    if (lost) dispose()
    else queueMicrotask(dispose)
  }
}
const Venue = createContext<Surface | null>(null)
export function Harbour({ children }: { children: ReactNode }) {
  const [surface] = useState(() => new Surface())
  return <Venue.Provider value={surface}>{children}</Venue.Provider>
}

type Props = Snapshot & {
  targets: number[]
  focus?: number
  names: string[]
  tags?: { tile: number; text: string; owner: number; ping?: boolean }[]
  onTile: (tile: number) => void
  onStroke?: (tile: number) => void
  ru: boolean
}

const line = (pts: ScreenPoint[]) => pts.map(({ x, y }) => x + ',' + y).join(' ')
function flatMap(box: DOMRect): Layout {
  const size = Math.min(box.height, box.width) / 5.65
  const p = (t: number, u: number, v: number) => ({
    x: box.x + box.width / 2 + size * (x(t) - 2 + u), y: box.y + box.height / 2 + size * (y(t) - 2 + v),
  })
  return {
    tiles: cells.map((tile) => ({
      tile, width: size, centre: p(tile, 0, 0),
      corners: [p(tile, -0.5, -0.5), p(tile, 0.5, -0.5), p(tile, 0.5, 0.5), p(tile, -0.5, 0.5)],
    })),
    labels: Array.from({ length: 10 }, (_, i) => i < 5 ? p(i, 0, -0.7) : p((i - 5) * 5, -0.7, 0)),
  }
}

export function Map({ onTile, onStroke, targets, focus, names, ru, tags, ...snapshot }: Props) {
  const track = useRef<{ id: number; tile: number; x: number; y: number; moved: boolean } | null>(null)
  const [hover, over] = useState<number>()
  const parent = useContext(Venue)
  const [surface] = useState(() => parent ?? new Surface())
  const display = useRef<HTMLDivElement>(null)
  const safe = useRef<HTMLDivElement>(null)
  const stage = useRef<ReturnType<typeof createStage> | null>(null)
  const latest = useRef(snapshot)
  const [map, setMap] = useState<Layout | null>(null)
  const [flat, setFlat] = useState(false)
  const [generation, restart] = useState(0)
  const { city, path, offers, time } = snapshot
  const acting = time >= 0
  useLayoutEffect(() => { track.current = null; over(undefined) },[acting,city.turn,snapshot.night])
  const paintKey = JSON.stringify([city.turn,city.hotels,city.trail,site(city),offers,time,snapshot.lens,snapshot.lookout,snapshot.reduced,snapshot.night,acting && path])
  useLayoutEffect(() => { surface.canvas.hidden = flat; surface.effects.hidden = !acting || flat },[flat,acting,surface])
  useLayoutEffect(() => {
    latest.current = snapshot
    const world = stage.current
    if (world) {
      const current = world.draw(snapshot)
      if (current && !acting) setMap(current)
    }
  },[paintKey])
  useLayoutEffect(() => {
    const node = surface.canvas, rect = safe.current!
    display.current!.replaceChildren(node,surface.effects)
    surface.mounted = true
    let world: typeof stage.current = null
    let sizeKey = '', lost = false
    const size = () => {
      const r = rect.getBoundingClientRect()
      if (r.width === 0 || !node.clientWidth) return
      const key = [r.left,r.top,r.width,r.height,node.clientWidth,node.clientHeight,devicePixelRatio,lost].join()
      if (sizeKey === key) return
      sizeKey = key
      if (world && !lost) {
        world.resize({ w: node.clientWidth, h: node.clientHeight, box: r })
        setMap(world.draw(latest.current))
      } else {
        setFlat(true)
        setMap(flatMap(r))
      }
    }
    const onLoss = (e: Event) => { e.preventDefault(); lost = true; stage.current = null; size() }
    const restored = () => restart((g) => g + 1)
    try {
      world = surface.world ??= createStage(node, surface.effects)
      stage.current = world
      setFlat(false)
    } catch (e) {
      console.warn('Monster View: WebGL unavailable', e)
    }
    size()
    // ResizeObserver already runs before paint. Deferring it to the next
    // animation frame shows a stale projection behind the new hit layer.
    const observer = new ResizeObserver(() => flushSync(size))
    observer.observe(node)
    observer.observe(rect)
    node.addEventListener('webglcontextlost', onLoss)
    node.addEventListener('webglcontextrestored', restored)
    return () => {
      node.removeEventListener('webglcontextlost', onLoss)
      node.removeEventListener('webglcontextrestored', restored)
      observer.disconnect()
      surface.release(lost)
      stage.current = null
    }
  }, [generation,surface])

  const poster = snapshot.lens === 'poster'
  const small = map ? map.tiles[12].width < 67 : false
  const origin = map?.tiles[head(city)]
  const lift = city.hotels.find((h) => h.tile === head(city))?.floors
  const guard = origin && !snapshot.lookout && !flat && !acting ? {
    x:origin.centre.x, y:origin.centre.y - (0.885 + (lift === 2 ? 0.514 : lift ? 0.308 : 0)) * origin.width,
    rx:origin.width * 0.785, ry:origin.width * 0.665,
  } : null
  const steps = acting ? path.slice(0, contacts.filter((t) => t <= time).length) : path
  const t = (a: string, b: string) => ru ? a : b
  return <>
    <div ref={display} style={{display:'contents'}} aria-hidden/>
    <div className="mv-safe" ref={safe} />
    {map && (!acting || flat) && !poster && <svg className="mv-map" role="group" aria-label={t('Кварталы', 'City blocks')}
      onPointerLeave={() => over(undefined)}
      onPointerMove={(e) => {
        if (acting) return
        const touch = track.current
        const target = document.elementFromPoint(e.clientX,e.clientY)
        const tile = Number(target?.getAttribute('data-index') ?? -1)
        if (e.pointerType === 'mouse') over(tile < 0 ? undefined : tile)
        if (!onStroke || !touch || touch.id !== e.pointerId || tile < 0 || touch.tile === tile) return
        if (!touch.moved) {
          if (Math.hypot(e.clientX-touch.x,e.clientY-touch.y) < 11) return
          touch.moved = true
          onStroke(touch.tile)
        }
        touch.tile = tile
        onStroke(tile)
      }}
      onPointerUp={(e) => {
        const touch = track.current
        if (touch?.id === e.pointerId) {
          if (touch.moved) e.preventDefault()
          touch.id = -1
        }
      }}
      onPointerCancel={() => { track.current = null }}>
      {guard && <defs>
        <clipPath id="mv-keep-face" clipPathUnits="userSpaceOnUse">
          <path clipRule="evenodd" d={'M0 0 H20000 V20000 H0Z M' + (guard.x-guard.rx) + ' ' + guard.y +
            ' a' + guard.rx + ' ' + guard.ry + ' 0 1 1 ' + (2*guard.rx) + ' 0 a' + guard.rx + ' ' + guard.ry + ' 0 1 1 ' + (-2*guard.rx) + ' 0z'}/>
        </clipPath>
      </defs>}
      {map.tiles.map(({ tile, corners, centre, width }) => {
        const active = targets.includes(tile), here = focus === tile
        const inspect = hover === tile || here
        const title = coordinate(tile)
        const h = city.hotels.find((h) => h.tile === tile)
        const desc = [title, h && (names[h.owner] + ' +' + 2 * h.floors),
          h && steps.includes(tile) && t('Под лапой · 0', 'Squashed · 0'), site(city) === tile && t('Фестиваль', 'Festival'),
          head(city) === tile && t('Плюш', 'Plush')].filter(Boolean).join(' · ')
        const contour = corners.map((p) => ({ x: centre.x + (p.x - centre.x) * 0.87, y: centre.y + (p.y - centre.y) * 0.87 }))
        return <g key={tile}>
          {flat && <g>
            <polygon points={line(corners)} fill="#ffe5ae" stroke="#c8845c" strokeWidth="2"/>
            {h && <rect x={centre.x - width * 0.31} y={centre.y - width * 0.24} width={width * 0.62} height={width * 0.48} rx="6" fill={paint[h.owner]}/>}
            <text x={centre.x} y={centre.y + 5} fill={h ? '#fff' : '#18314b'}>{tile === (steps.at(-1) ?? head(city)) && acting || !acting && tile === head(city) ? '🐾' : h ? '+' + h.floors * 2 : title}</text>
            {tile === site(city) && <text x={centre.x} y={centre.y - width * 0.27} fill="#953e17">★3</text>}
          </g>}
          {(active || inspect) && <>
            {[true,false].map((outer) =>
              <polygon key={+outer} clipPath={inspect || !guard ? undefined : 'url(#mv-keep-face)'} points={line(contour)} pathLength="100" strokeDasharray={inspect ? undefined : targets.length > 6 ? '4 17 4 0' : '7 11 7 0'}
                fill={inspect && outer ? '#fffa9639' : 'none'} stroke={outer ? '#223c4d' : inspect ? '#fff38e' : '#fffde9'}
                strokeOpacity={inspect || targets.length < 6 ? 1 : 0.77} strokeLinejoin="round" strokeWidth={outer ? inspect ? 6 : small ? 3.2 : 4 : inspect ? 3 : 2}/>
            )}
          </>}
          {city.trail.slice(0, -1).includes(tile) && !active && <text clipPath={guard ? 'url(#mv-keep-face)' : undefined} className="mv-trace" x={centre.x} y={centre.y}>×</text>}
          <polygon className="mv-hit" points={line(corners)} role="button" aria-label={desc} data-tile={title}
            data-index={tile} aria-disabled={!active}
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary || acting) return
              track.current = { id:e.pointerId, tile, x:e.clientX, y:e.clientY, moved:false }
            }}
            onClick={(e) => {
              const press = track.current
              track.current = null
              if (!acting && (!e.detail || (press && !press.moved && press.tile === tile))) onTile(tile)
            }}><title>{desc}</title></polygon>
        </g>
      })}
      <g pointerEvents="none">
        {map.labels.map((p, i) => <text key={i} x={p.x} y={p.y + 4} className="mv-coord">{'ABCDE12345'[i]}</text>)}
        {snapshot.lookout && !acting && <g transform={'translate(' + map.tiles[head(city)].centre.x + ',' + map.tiles[head(city)].centre.y + ')'}>
          <circle r={small ? 14 : 19} fill="#ffb57d" stroke="#fff9d8" strokeWidth="2"/>
          <path d="M-8,6 C-8,2 -4,-3 0,-3 C4,-3 8,2 8,6 Q7,10 1,8 Q-6,10 -8,6Z" fill="#723024"/>
          <g fill="#723024"><circle cx="-8" cy="-4" r="2.8"/><circle cy="-8" r="3.3"/><circle cx="8" cy="-4" r="2.8"/></g>
        </g>}
        {steps.length > 0 && <>
          {[true, false].map((outer) =>
            <polyline key={+outer} points={line([head(city), ...steps].map((t) => map.tiles[t].centre))}
              fill="none" stroke={outer ? '#7a3124' : '#ffbd31'} strokeWidth={outer ? 8 : 5} strokeLinecap="round" strokeLinejoin="round"/>)}
          {steps.map((t, i) => {
            const p = map.tiles[t].centre
            return <g key={i} transform={'translate(' + p.x + ',' + p.y + ')'}>
              <circle r={small ? 10 : 14} fill="#ffcc52" stroke="#502f27" strokeWidth="2"/>
              <text y="5" fill="#402a21">{i + 1}</text>
            </g>
          })}
        </>}
        {city.hotels.map((h) => {
          const { centre, width } = map.tiles[h.tile]
          let x = centre.x - width * 0.24, y = centre.y + width * 0.12
          if (guard && h.tile !== head(city)) {
            const dx = (x - guard.x) / guard.rx, dy = (y - guard.y) / guard.ry
            const length = Math.hypot(dx,dy)
            if (length < 1.05) {
              x = guard.x + dx / (length || 1) * (guard.rx + 6)
              y = guard.y + dy / (length || 1) * (guard.ry + 5)
            }
          }
          const crushed = steps.includes(h.tile)
          if (crushed) {
            x = centre.x - (small ? 13 : 20)
            y = centre.y + (small ? 14 : 16)
          }
          return <g key={h.id} data-flattened={crushed} transform={'translate(' + x + ',' + y + ') scale(' + (small ? 0.9 : 1) + ')'}>
            <rect x="-12" y="-9" width="24" height="18" rx="8" fill={ink[h.owner]} stroke={crushed ? '#ffb4a1' : '#fff9dd'} strokeWidth={crushed ? 2 : 1.5}/>
            <text fill="white" fontSize="12" y="4">{crushed ? '×0' : '+' + 2 * h.floors}</text>
          </g>
        })}
        {offers.map((b) => {
          const { centre, width } = map.tiles[b.tile]
          const together = offers.filter((o) => o.tile === b.tile)
          const offset = together.indexOf(b) - (together.length - 1) / 2
          return <g key={b.owner} transform={'translate(' + (centre.x + offset * 21) + ',' + (centre.y - 0.34 * width) + ')'}>
            <circle r={small ? 10 : 11} fill={ink[b.owner]} stroke="#fff4cc" strokeWidth="2"/>
            <text fill="white" fontSize={small ? 13 : 15} y="5">{b.tip}</text>
          </g>
        })}
        {focus !== undefined && !tags?.some((b) => b.tile === focus) && <text x={map.tiles[focus].centre.x + (offers.some(b=>b.tile === focus) ? 17 : 0)} y={map.tiles[focus].centre.y + (offers.some(b=>b.tile === focus) ? 8 : small ? -13 : -17)} className="mv-coord">{coordinate(focus)}</text>}
        {hover !== undefined && !acting && hover !== focus && !tags?.some((b) => b.tile === hover) &&
          <text x={map.tiles[hover].centre.x + (offers.some(b=>b.tile === hover) ? 19 : 0)} y={map.tiles[hover].centre.y + (offers.some(b=>b.tile === hover) ? 9 : small ? -13 : -17)} className="mv-coord">{coordinate(hover)}</text>}
        {tags?.map((tag, i) => {
          const { tile, owner, text } = tag
          if (tag.ping) {
            const { centre, width } = map.tiles[tile]
            const group = tags.filter((b) => b.tile === tile && b.ping)
            const offset = (group.indexOf(tag) - (group.length - 1) / 2) * (small ? 15 : 19)
            const dy = offers.some((b) => b.tile === tile) ? 0.34 * width + (small ? 22 : 25) : (small ? 23 : 29)
            return <g key={i} data-ping={owner} transform={'translate(' + (centre.x+offset) + ',' + (centre.y-dy) + ') scale(' + (small ? 0.8 : 1) + ')'}>
              <path d="M-9,-1 A9,9 0 1,1 9,-1 Q9,4 0,13 Q-9,4 -9,-1" fill={ink[owner]} stroke="#fff7cf" strokeWidth={2}/>
              <text y="4" fill="white" fontSize="13">!</text>
            </g>
          }
          const { centre } = map.tiles[tile]
          return <text key={i} className="mv-coord" x={centre.x} y={centre.y - 14} fill={paint[owner]}>{text}</text>
        })}
      </g>
    </svg>}
  </>
}
