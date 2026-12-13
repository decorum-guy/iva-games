import { sum } from '../table'
import { orders } from './data'
import { cupSplit, measure, quotation, starReward, starShare, trips, type Move, type RailView } from './rules'

// Use only the shared position. Other sealed investments and destinations
// cannot be assumed, even if a friend already pressed Enter.
export function cupForecast(d: RailView, i: number, m?: Move) {
  const changes = d.stage === 0 && m
  const score = d.companies.map((_, j) => measure(d, j, d.season))
  const before = cupSplit(score)
  const mine = score[i]
  if (changes) score[i] = measure(quotation(d, i, changes), i, d.season)
  if (d.season === 0 && m?.kind === 'travel' && !d.companies[i].visited.includes(m.key)) score[i]++
  const after = cupSplit(score)
  return {
    mine,
    projected: score[i],
    leader: before.top,
    share: before.medals.includes(i) ? before.prize : 0,
    next: after.medals.includes(i) ? after.prize : 0,
    leaders: after.medals.length,
  }
}

// Contrast the best immediate sale with an investment which can actually
// change this night's trophy. No assumed revenue from future passengers.
export function seasonAlternative(d: RailView, i: number, options: Move[], choice: Move) {
  if (d.stage !== 0 || !d.season) return
  const ordersDue = options.filter((m) => m.kind === 'order')
  if (!ordersDue.length) return
  const benefit = (m: Move) => m.net - sum(orders[m.key].need)
  const sale = ordersDue.sort((a, b) => benefit(b) - benefit(a))[0]
  const improve =
    d.season === 3
      ? (options.find((m) => m.kind === 'fast') ?? options.find((m) => m.kind === 'station'))
      : options.filter((m) => m.kind === 'lay' && !m.premium).sort((a, b) => b.net - a.net)[0]
  if (!improve) return
  const a = cupForecast(d, i, sale),
    b = cupForecast(d, i, improve)
  if (a.next === b.next) return
  if (choice.kind === 'order') return improve
  if (choice.kind === improve.kind || (d.season === 3 && choice.kind === 'station')) return sale
}

// At dispatch, investments are public. Count every company that can still
// arrive, including those with a sealed ballot. Only a sole route is certain.
export function starFare(d: RailView, m: Move) {
  if (d.stage !== 1 || m.kind !== 'travel' || m.key !== d.today.city) return
  const possible = contenders(d).length
  if (!possible) return
  const share = starShare(possible)
  return { possible, share, low: m.net + share, high: m.net + starReward }
}

export function contenders(d: RailView) {
  if (d.stage !== 1) return []
  return d.companies.flatMap((_, j) => (trips(d, j).some((m) => m.key === d.today.city) ? [j] : []))
}
