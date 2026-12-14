import { cells, departures, distance, follow, fountain, includes, neighbours, reachable, type Road } from './board'
import { freePlot, guide, score, seats, site, type City, type Offer, type Order, type Booth } from './city'

export type Difficulty = 'easy' | 'normal' | 'hard'
type Roll = () => number
export function pick<T>(choices: T[], value: (choice: T) => number) {
  let best = choices[0]
  let high = -Infinity
  for (const candidate of choices) {
    const v = value(candidate)
    if (v > high) {
      best = candidate
      high = v
    }
  }
  return best
}

// Count guide turns still to come. Otherwise the first of three to guide
// twice appears to lead the pack, and both bots target that seat all season.
// This estimate is never a payment and never enters a forecast.
export function weights(city: City, i: number, strength: Difficulty) {
  const scale = strength === 'hard' ? 0.068 : 0.04
  const remaining = city.cash.map(() => 0)
  for (let t = city.turn; t < city.guides.length; t++) remaining[city.guides[t]]++
  const w = city.cash.map((c, j) => i === j ? 0 : Math.exp(scale * (c + 9 * remaining[j])))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((v, j) => i === j ? 1 : strength === 'easy' ? 0 : -v / sum)
}
export const valueOf = (net: number[], w: number[]) => net.reduce((sum, v, j) => sum + v * w[j], 0)

// Only revealed offers enter the guide's decision. No joint bids are sampled
// from other players' drafts. A guide can also price where it leaves Plush.
export function steer(city: City, bids: Offer[], strength: Difficulty, roll: Roll, prefix: number[] = []) {
  const i = guide(city)
  const w = weights(city, i, strength)
  const routes = departures(city.trail).routes.filter((r) => prefix.every((t, k) => r.steps[k] === t))
  const ahead = strength !== 'easy' && city.turn % 4 !== 3 && city.guides[city.turn + 1] !== undefined
  const next = { ...city, turn: city.turn + 1 }
  const other = ahead ? weights(next, guide(next), strength) : []
  return pick(routes, (r) => {
    const net = score(city, r, bids)
    let v = valueOf(net, w)
    if (ahead) {
      const after = departures(follow(city.trail, r.steps)).routes.map((s) => score(next, s, []))
      const answer = pick(after, (a) => valueOf(a, other))
      v += valueOf(answer, w) * (strength === 'hard' ? 0.42 : 0.08)
    }
    if (city.turn === 23 && strength !== 'easy') {
      const final = city.cash.map((v, j) => v + net[j])
      const leaders = final.filter((cash) => cash === Math.max(...final))
      if (leaders[0] === final[i]) v += 80 / leaders.length
    }
    return v + roll() * (strength === 'easy' ? 2.8 : strength === 'normal' ? 1.05 : 0.18)
  }).steps
}

// Model the guide's alternatives WITHOUT any concealed information. Evaluate
// each square and split by how much it could change the guide's next choice.
export function sell(city: City, i: number, strength: Difficulty, roll: Roll): Booth | null {
  const routes = departures(city.trail).routes
  const available = reachable(routes)
  const targets = cells.filter((t) => includes(available, t))
  if (strength === 'easy') {
    const tile = pick(targets, (t) => routes.filter((r) => includes(r.feet, t)).length + roll() * 4)
    return { tile, tip: 1 + Math.floor(roll() * 3) }
  }
  const g = guide(city)
  const owner = weights(city, i, strength)
  const driver = weights(city, g, strength)
  const clarity = strength === 'normal' ? 1.12 : 1.25
  const chances = routes.map((r) => {
    const net = score(city, r, [])
    return { r, weight: Math.exp(clarity * valueOf(net, driver)), margin: valueOf(net, owner) }
  })
  let sum = 0, expected = 0
  const byCell = new Float64Array(25), byValue = new Float64Array(25)
  for (const { r, weight, margin } of chances) {
    sum += weight
    expected += weight * margin
    for (const t of r.steps) {
      byCell[t] += weight
      byValue[t] += weight * margin
    }
  }
  let bid: Booth | null = null, best = expected / sum
  for (let tip = 1; tip <= 4; tip++) {
    const benefit = 5 - tip + owner[g] * tip
    const boost = Math.exp(clarity * (tip + driver[i] * (5 - tip)))
    for (const tile of targets) {
      const chance = byCell[tile]
      const total = expected + byValue[tile] * (boost - 1) + benefit * chance * boost
      const value = total / (sum + chance * (boost - 1)) + roll() * (strength === 'normal' ? 0.055 : 0.012)
      if (value > best) {
        best = value
        bid = { tile, tip }
      }
    }
  }
  return bid
}

// Building has one public priority queue. Plan one primary, one alternate
// address for that SAME hotel, and at most one one-storey fallback.
export function renovate(city: City, owner: number, strength: Difficulty, roll: Roll): Order | null {
  const park = site(city)
  const plots = cells.filter((t) => freePlot(city, t))
  const mine = city.hotels.filter((h) => h.owner === owner)
  const choices: { order: Order; value: number }[] = []
  const future = strength === 'hard' ? departures([fountain]).routes : []
  function desirability(t: number) {
    const nearPark = distance(t, park) === 1
    let value = neighbours[t].length / 4 + (nearPark ? 0.82 : 0) + (distance(t, fountain) <= 2 ? 0.25 : 0)
    if (future.length) {
      const promising = (r: Road) => includes(r.sides, t) &&
        mine.some((h) => h.tile !== t && includes(r.sides, h.tile))
      value += future.filter(promising).length / future.length
      if (t === park) value -= 0.4
    }
    return value
  }
  const noise = strength === 'easy' ? 1.8 : 0.09
  const worth = cells.map(desirability)
  for (const h of mine) {
    if (h.floors === 1) choices.push({ order: { kind: 'floor', hotel: h.id }, value: worth[h.tile] + roll() * noise })
    for (const to of plots) choices.push({
      order: { kind: 'move', hotel: h.id, to },
      value: (worth[to] - worth[h.tile]) * h.floors + roll() * noise,
    })
  }
  choices.sort((a, b) => b.value - a.value)
  if (!choices.length || choices[0].value < 0.15) return null
  const best = choices[0].order
  if (best.kind === 'move') {
    const spare = choices.find(({ order: a, value: v }) =>
      a.kind === 'move' && a.hotel === best.hotel && a.to !== best.to && v > 0.05)?.order
    if (spare?.kind === 'move') best.spare = spare.to
    const fallback = choices.find(({ order: a }) => a.kind === 'floor')?.order
    if (fallback) best.fallback = fallback.hotel
  }
  return best
}

export function asOffers(picks: (Booth | null)[]): Offer[] {
  return seats(picks.length).flatMap((owner) => {
    const bid = picks[owner]
    return bid ? [{ ...bid, owner }] : []
  })
}
