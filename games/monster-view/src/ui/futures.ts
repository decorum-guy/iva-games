import { branches, departures, includes } from '../core/board'
import { build, forecast, settle, walks, type City, type Offer, type Order } from '../core/city'

export type Branch = 'main' | 'spare' | 'fallback'
export type Study = {
  current: City
  path: number[]
  models: { branch: Branch; city: City; at?: number; extraFloor?: boolean }[]
  night: boolean
  prior: number[]
}

// The two players can test the very same path against different prices.
// The denominator is all legal paths, not a probability or a bot's preference.
export function traffic(city: City, tile: number) {
  const { routes } = departures(city.trail)
  return { count:routes.length, through:routes.filter((r) => includes(r.feet,tile)).length }
}

// Only the player's own order enters these copies. In the alternate views
// we assume the primary address was taken. Keep every other hotel in place.
export function morning(city: City, me: number, order: Order): Study {
  const model = (branch: Branch, selection: Order) => {
    const { next } = build(city, city.cash.map((_,i) => i === me ? selection : null))
    const at = next.hotels.find((h) => h.id === selection.hotel)!.tile
    return { branch, city:next, at,extraFloor:selection.kind === 'floor' }
  }
  const models = [model('main',order)]
  if (order.kind === 'move') {
    if (order.spare !== undefined) models.push(model('spare',{kind:'move',hotel:order.hotel,to:order.spare}))
    if (order.fallback !== undefined) models.push(model('fallback',{kind:'floor',hotel:order.fallback}))
  }
  return { current:city, night:true, path:[], prior:[], models }
}

// A speculative hand-off uses the exact same trailing-footprint rule.
// Unknown future offers and moves by other owners are deliberately absent.
export function following(city: City, path: number[], offers: Offer[]): Study | undefined {
  if (path.length !== 3 || city.turn + 1 >= walks || !branches(city.trail,path).count) return
  const { next,net } = settle(city,path,offers)
  return { current:next, night:false, path, prior:net, models:[{branch:'main',city:next}] }
}

export function preview(study: Study, index: number, path: number[]) {
  const { current, night, prior, models } = study
  const after = forecast(models[index].city,path,[]).net
  const before = night ? forecast(current,path,[]).net : prior
  return { before, after, combined:after.map((v,i) => v+before[i]) }
}
