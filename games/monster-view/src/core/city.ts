import { departures, follow, fountain, includes, mask, neighbours, onBoard, road, rotate, type Road } from './board'

export const version = 'monster-view@1'
export const venues = [0, 2, 4, 9, 20, 22, 24, 15, 7, 17, 11, 13]
export const walks = 24
export type Hotel = { id: number; owner: number; tile: number; floors: 1 | 2 }
export type Booth = { tile: number; tip: number }
export type Offer = Booth & { owner: number }
export type City = {
  cash: number[]
  hotels: Hotel[]
  trail: number[]
  turn: number
  guides: number[]
  festivals: number[]
  priority: number[]
}
export type Order = { kind: 'floor'; hotel: number } |
  { kind: 'move'; hotel: number; to: number; spare?: number; fallback?: number }
export type Change = {
  owner: number
  kind: 'floor' | 'move' | 'spare' | 'fallback' | 'blocked' | 'pass'
  hotel?: number
  from?: number
  to?: number
}
export const seats = (n: number) => Array.from({ length: n }, (_, i) => i)
export const day = (city: City) => Math.min(5, Math.floor(city.turn / 4))
export const guide = (city: City) => city.guides[Math.min(walks - 1, city.turn)]
export const site = (city: City) => city.festivals[day(city)]
export const head = (city: City) => city.trail[city.trail.length - 1]
export function leaders(cash: number[]) {
  const high = Math.max(...cash)
  return seats(cash.length).filter((i) => cash[i] === high)
}

// Independent streams: a change to the guide ring must not change night priority.
export function random(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x9e3779b9) >>> 0
    let a = Math.imul(s ^ (s >>> 16), 0x21f0aaad)
    a = Math.imul(a ^ (a >>> 15), 0x735a2d97)
    return ((a ^ (a >>> 15)) >>> 0) / 4294967296
  }
}
export function shuffled<T>(array: T[], roll: () => number) {
  const a = array.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(roll() * (i + 1))
    const old = a[i]
    a[i] = a[j]
    a[j] = old
  }
  return a
}
export const shifted = (array: number[], n: number) =>
  array.map((_, i) => array[(i + n) % array.length])

export function schedule(n: number, seed: number) {
  const roll = random(seed ^ 0xb071ec)
  const ring = shuffled(seats(n), roll)
  const order: number[] = []
  for (let d = 0; d < 6; d++) {
    if (n === 4 && d === 5) order.push(...order.slice(-4).reverse())
    else {
      const first = n === 4 && d === 4 ? Math.floor(roll() * 4) : d
      for (let step = 0; step < 4; step++) order.push(ring[(step + first) % n])
    }
  }
  return order
}

export function start(n: number, seed: number): City {
  if (!Number.isInteger(n) || n < 2 || n > 4) throw new RangeError('Party size')
  const roll = random(seed ^ 0xf1a5)
  const angle = Math.floor(roll() * 4)
  const plots = shuffled(seats(n), roll)
  const hotels = plots.flatMap((owner, i) => [6, 2, 15].map((tile, j): Hotel => ({
    id: owner * 3 + j, owner, tile: rotate(tile, angle + (n === 2 ? 2 * i : i)), floors: 1,
  }))).sort((a, b) => a.id - b.id)
  const route = shuffled(venues, random(seed ^ 0x510c3af))
  // Duel opening: each starter gets the same distance to a festival
  // on step one or three. Mirror the first venue in the fountain, then
  // draw the remaining four without replacement. No in-game corrections.
  const first = route.find((t) => t % 2 === 1)!
  const opening = n === 2 ? [first, 24 - first] : []
  return {
    cash: Array(n).fill(0), turn: 0, trail: [fountain], hotels,
    guides: schedule(n, seed),
    priority: shuffled(seats(n), random(seed ^ 0x7d35671)),
    festivals: [...opening, ...route.filter((t) => !opening.includes(t))].slice(0, 6),
  }
}

export function openCity(city: City): City {
  return { ...city, festivals: city.festivals.slice(0, day(city) + 2) }
}

// One scoring function for the guide, advisers, previews, playback and server.
// All timing here is in footsteps. A later direct hit cancels every earlier view.
export type LedgerItem = {
  source: 'hotel' | 'booth' | 'tip' | 'festival'
  tile: number
  owner: number
  payee: number
  amount: number
  step: number
  reason: 'view' | 'fold' | 'far' | 'visited' | 'miss'
  floors?: number
}
export type Ledger = { net: number[]; items: LedgerItem[] }
export function score(city: City, r: Road, bids: Offer[], items?: LedgerItem[]): number[] {
  const driver = guide(city)
  const net: number[] = Array(city.cash.length).fill(0)
  for (const { owner, tile, floors } of city.hotels) {
    const amount = includes(r.sides, tile) ? 2 * floors : 0
    net[owner] += amount
    if (items) {
      const hit = r.steps.indexOf(tile)
      items.push({
        source: 'hotel', tile, floors, owner, payee: owner, amount,
        step: hit >= 0 ? hit : r.steps.findIndex((t) => neighbours[t].includes(tile)),
        reason: amount ? 'view' : hit >= 0 ? 'fold' : 'far',
      })
    }
  }
  for (const { tile, tip, owner } of bids) {
    const there = includes(r.feet, tile)
    if (there) {
      net[driver] += tip
      net[owner] += 5 - tip
    }
    if (items) {
      const step = r.steps.indexOf(tile)
      const reason = there ? 'visited' : 'miss'
      items.push({ source: 'booth', tile, owner, payee: owner, amount: there ? 5 - tip : 0, step, reason })
      items.push({ source: 'tip', tile, owner, payee: driver, amount: there ? tip : 0, step, reason })
    }
  }
  const tile = site(city)
  if (onBoard(tile)) {
    const amount = includes(r.feet, tile) ? 3 : 0
    net[driver] += amount
    if (items) items.push({
      source: 'festival', tile, owner: driver, payee: driver, amount, step: r.steps.indexOf(tile),
      reason: amount ? 'visited' : 'miss',
    })
  }
  return net
}
export function forecast(city: City, steps: number[], bids: Offer[]): Ledger {
  const items: LedgerItem[] = []
  return { net: score(city, road(steps), bids, items), items }
}
export function settle(city: City, steps: number[], bids: Offer[]) {
  const { net, items } = forecast(city, steps, bids)
  const turn = city.turn + 1
  const trail = turn % 4 === 0 && turn < walks ? [fountain] : departures(follow(city.trail, steps)).trail
  const cash = city.cash.map((v, i) => v + net[i])
  return { net, items, next: { ...city, turn, trail, cash } }
}

export const freePlot = (city: City, t: number) =>
  onBoard(t) && t !== fountain && !city.hotels.some((h) => h.tile === t)

export function allowed(city: City, i: number, order: Order) {
  const mine = city.hotels.find((h) => h.id === order.hotel && h.owner === i)
  if (!mine) return false
  if (order.kind === 'floor') return mine.floors === 1
  return order.kind === 'move' && freePlot(city, order.to) &&
    (order.spare === undefined || (freePlot(city, order.spare) && order.spare !== order.to)) &&
    (order.fallback === undefined ||
      city.hotels.some((h) => h.owner === i && h.floors === 1 && h.id === order.fallback))
}

export function build(city: City, orders: (Order | null)[]) {
  const hotels = city.hotels.map((h) => ({ ...h }))
  let occupied = mask(hotels.map((h) => h.tile))
  const changes = city.priority.map((owner): Change => {
    const order = orders[owner]
    if (!order) return { owner, kind: 'pass' }
    if (!allowed(city, owner, order)) throw new RangeError('Invalid building order')
    const hotel = hotels.find((h) => h.id === order.hotel)!
    const from = hotel.tile
    if (order.kind === 'floor') {
      hotel.floors = 2
      return { owner, kind: 'floor', hotel: hotel.id, from, to: from }
    }
    for (const to of [order.to, order.spare]) {
      if (to === undefined || includes(occupied, to)) continue
      hotel.tile = to
      occupied |= 1 << to // The original plot stays reserved until morning.
      return { owner, kind: to === order.to ? 'move' : 'spare', hotel: hotel.id, from, to }
    }
    if (order.fallback !== undefined) {
      const h = hotels.find((a) => a.id === order.fallback)!
      h.floors = 2
      return { owner, kind: 'fallback', hotel: h.id, from: h.tile, to: h.tile }
    }
    return { owner, kind: 'blocked', hotel: hotel.id, from }
  })
  return { changes, next: { ...city, hotels, priority: shifted(city.priority, 1) } }
}
