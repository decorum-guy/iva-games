import { branches, cells, includes, neighbours } from '../core/board'
import { freePlot, guide, head, type Offer, type Order } from '../core/city'
import { type Intent, type View } from '../core/play'
import { direction } from './input'

export type Note = 'neighbour' | 'trace' | 'reach' | 'hotel' | 'own' | 'plot' | 'full' | 'spare' | 'select' | 'three'
export type Desk = {
  cursor?: number
  aiming?: boolean
  hotel?: number
  reserve?: 'spare' | 'fallback'
  tip?: number
  privatePath?: number[]
  savedPath?: number[]
  kept?: number[]
  note?: Note
}
export type Gesture =
  | { kind: 'tile' | 'drag'; tile: number }
  | { kind: 'arrow'; key: string }
  | { kind: 'tip'; tip: number }
  | { kind:'floor' | 'spare' | 'fallback' | 'back' | 'pass' | 'commit' | 'compare' | 'use' | 'study' | 'point' }

type Edit = { desk: Desk; move?: Intent }
export function context(v: View, d: Desk) {
  const { city, phase, me } = v
  const driver = guide(city) === me
  const privateRoute = !!d.privatePath && !driver && (phase === 'bid' || phase === 'route')
  const night = phase === 'night'
  const drawing = privateRoute || (driver && (phase === 'bid' || phase === 'route'))
  const active = !v.ready[me]
  const bid = !driver && !privateRoute && phase === 'bid' && active
  const ping = !driver && !privateRoute && phase === 'route' && v.pings[me] === null
  const path = privateRoute ? d.privatePath! : v.path
  const ways = branches(city.trail, path)
  const tip = v.offer?.tip ?? d.tip ?? 2
  const mine = city.hotels.filter((h) => h.owner === me)
  const selected = mine.find((h) => h.id === (d.hotel ?? v.order?.hotel))
  const offers: Offer[] = phase === 'bid' && v.offer ? [{...v.offer,owner:me}] : v.offers
  let targets: number[] = []
  if (drawing) targets = ways.next
  else if (bid || ping) targets = cells.filter((t) => includes(ways.targets,t))
  else if (night && active) {
    if (d.reserve === 'fallback') targets = mine.filter((h) => h.floors === 1).map((h) => h.tile)
    else if (!selected) targets = mine.map((h) => h.tile)
    else targets = cells.filter((t) => freePlot(city,t) && !(d.reserve && v.order?.kind === 'move' && t === v.order.to))
  }
  // Passing a forbidden plot with the keyboard must not lock the offer
  // on the previous plot. Keep the last valid edit for the server timer.
  const offTarget = bid && d.cursor !== undefined && d.cursor !== v.offer?.tile
  return { night, driver, active, selected, drawing, privateRoute, bid, ping, path, offers, targets, tip, ways, offTarget }
}

/** Keyboard, tap and drag all run the same editor. The study path is
 * private to this UI, only the actual guide can write a route. */
export function edit(v: View, state: Desk, gesture: Gesture): Edit | null {
  const { city, phase, me } = v
  if (phase === 'show' || phase === 'end') return null
  const { kind } = gesture
  const d = { ...state, note: undefined }
  const { driver, night, selected, active, drawing, privateRoute, bid, ping, path, targets, tip, offTarget } = context(v,d)
  const note = (message: Note): Edit => ({ desk:{ ...d, note:message } })
  const order = (value: Order | null, lock = false): Edit => ({
    desk:{ ...d, reserve:undefined, aiming:false }, move:{ kind:'night', value, lock },
  })
  const route = (value: number[], desk: Desk = d, lock = false): Edit => privateRoute
    ? { desk:{ ...desk, privatePath:value } }
    : { desk, move:{ kind:'route', value, lock } }
  const leaveStudy = ():Edit => ({
    desk:{ ...d, privatePath:undefined, savedPath:path, cursor:undefined, aiming:false },
  })
  if (kind === 'study' && !driver && !night) {
    if (privateRoute) return leaveStudy()
    return { desk:{ ...d, cursor:undefined, aiming:false, privatePath:d.savedPath ?? [] } }
  }
  // Prices change the actual booth draft. Both rehearsal paths stay
  // on this device and can be compared again after moving the booth.
  if (kind === 'tip' && (bid || privateRoute && phase === 'bid' && active && v.offer)) {
    const { tip } = gesture
    const desk = { ...d, tip }
    return v.offer ? { desk, move:{ kind:'bid',value:{ ...v.offer,tip },lock:false } } : { desk }
  }
  if (drawing) {
    if (kind === 'back') return path.length ? route(path.slice(0,-1)) : null
    if (kind === 'compare' && path.length === 3) return route([], { ...d, kept:path })
    if (kind === 'use' && d.kept) return route(d.kept, { ...d, kept:path.length === 3 ? path : undefined })
    if (kind === 'commit') {
      if (privateRoute) return leaveStudy()
      if (phase !== 'route') return null
      return path.length === 3 ? route(path,d,true) : note('three')
    }
    const last = path.at(-1) ?? head(city)
    const tile = 'tile' in gesture ? gesture.tile : kind === 'arrow' ? direction(last,gesture.key) : null
    if (tile === null) return null
    if (targets.includes(tile)) return route([...path,tile])
    if (kind === 'drag') return null
    if (kind === 'tile') {
      if (tile === head(city)) return route([])
      if (path.includes(tile)) return route(path.slice(0,path.indexOf(tile)))
    }
    if (path.length === 3) return note('full')
    if (!neighbours[last].includes(tile)) return note('neighbour')
    return note('trace')
  }
  if (!night && !bid && !ping || night && !active) return null
  if (kind === 'back') {
    if (ping) return { desk:{...d,cursor:undefined} }
    if (bid) return { desk:{ ...d,cursor:undefined,tip }, move:{ kind:'bid',value:null,lock:false } }
    if (d.reserve) return { desk:{...d,reserve:undefined,aiming:false} }
    if (v.order?.kind === 'move') {
      const { spare, fallback, ...main } = v.order
      if (fallback !== undefined) return order({ ...main, ...(spare !== undefined ? {spare} : {}) })
      if (spare !== undefined) return order(main)
    }
    return { desk:{ hotel:v.order?.hotel }, move:{ kind:'night',value:null,lock:false } }
  }
  if (kind === 'pass') {
    if (bid) return { desk:d, move:{ kind:'bid', value:null,lock:true } }
    if (night) return order(null,true)
    return null
  }
  if (night) {
    if (kind === 'floor') return selected?.floors === 1 ? order({kind:'floor',hotel:selected.id}) : note('hotel')
    if (kind === 'spare' || kind === 'fallback') {
      if (v.order?.kind !== 'move') return null
      return { desk:{ ...d, reserve:d.reserve === kind ? undefined : kind, aiming:false } }
    }
  }
  const at = d.cursor ?? selected?.tile ?? v.offer?.tile ?? head(city)
  if (kind === 'commit') {
    if (ping) return targets.includes(at) ? {desk:d, move:{ kind:'ping',tile:at }} : note('select')
    if (offTarget) return note('reach')
    if (bid) return v.offer ? {desk:d, move:{kind:'bid', value:v.offer,lock:true}} : note('select')
    if (night && v.order && !d.aiming && !d.reserve) return order(v.order,true)
    if (!d.aiming && !selected) return note('own')
    if (!d.aiming) return note(d.reserve === 'fallback' ? 'hotel' : 'plot')
  }
  const tile = kind === 'arrow' ? direction(at,gesture.key) :
    kind === 'tile' ? gesture.tile : kind === 'commit' || kind === 'point' ? at : null
  if (tile === null) return null
  d.cursor = tile
  if (kind === 'arrow' && (night || ping || !targets.includes(tile))) return { desk:{...d,aiming:true} }
  // An invalid destination must not turn a second Enter into an
  // unintended confirmation of the older night order.
  d.aiming = night
  if (ping || bid) {
    if (!targets.includes(tile)) return note('reach')
    return ping ? { desk:d } : { desk:d, move:{ kind:'bid',value:{tile,tip},lock:false } }
  }
  const own = city.hotels.find((h) => h.tile === tile && h.owner === me)
  const move = v.order?.kind === 'move' ? v.order : undefined
  if (d.reserve === 'fallback' && move) {
    if (!own || own.floors !== 1) return note('hotel')
    return order({ ...move,fallback:own.id })
  }
  if (d.reserve === 'spare' && move) {
    if (!targets.includes(tile)) return note('spare')
    return order({ ...move,spare:tile })
  }
  if (own) {
    if (selected === own && own.floors === 1) return order({ kind:'floor', hotel:own.id })
    return {
      desk:{ cursor:tile,hotel:own.id },
      ...(v.order ? { move:{ kind:'night', value:null,lock:false } as const } : {}),
    }
  }
  if (!selected) return note('own')
  if (!freePlot(city,tile)) return note('plot')
  if (move?.hotel === selected.id) {
    return order({ ...move, to:tile, ...(move.spare === tile ? { spare:move.to } : {}) })
  }
  return order({ kind:'move', hotel:selected.id, to:tile })
}

export function asKey(e: KeyboardEvent): Gesture | null {
  if (e.key.startsWith('Arrow')) return { kind:'arrow',key:e.key }
  if (e.repeat) return null
  if (/^[1234]$/.test(e.key)) return { kind:'tip',tip:Number(e.key) }
  switch (e.code) {
    case 'Enter': case 'NumpadEnter': return { kind:'commit' }
    case 'Backspace': return { kind:'back' }
    case 'Space': return { kind:'point' }
    case 'KeyF': return { kind:'floor' }
    case 'KeyC': return { kind:'compare' }
    case 'KeyR': return { kind:'use' }
    case 'KeyP': return { kind:'study' }
  }
  return null
}
