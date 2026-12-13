import { adjacent, orders } from './data'
import { sum } from '../table'
import {
  assets,
  licensee,
  licenseFee,
  orderPrice,
  quotation,
  trips,
  value,
  type Move,
  type Rail,
  type RailView,
} from './rules'

// A rail is bidirectional. The order of its endpoints is fixed in the
// ballot, but a train can start at the second end or continue past it.
function crosses(path: number[], a: number, b: number) {
  return path.some((stop, k) => k > 0 && stop === b && path[k - 1] === a)
}
function tripForTrack(options: Move[], m: Move, star: number) {
  const [a, b] = m.path
  const prize = options.find((t) => t.key === star)
  if (prize && (crosses(prize.path, a, b) || crosses(prize.path, b, a))) return prize
  const back = m.link && options.find((t) => t.key === a)
  if (back && crosses(back.path, b, a)) return back
  return options.find((t) => t.key === b)
}

// Quotes use the public map. Another player's investment can change the route,
// so a quoted fare never includes a shared prize or a prediction of rival moves.
export function project(d: Rail, i: number, move: Move) {
  const after = quotation(d, i, move)
  const worth = value(after, i) - value(d, i)
  const trip = move.kind === 'lay' ? tripForTrack(trips(after, i), move, d.today.city) : undefined
  const reverse = !!trip && crosses(trip.path, move.path[1], move.path[0])
  const royalty = trip && licensee(d, trip) === i ? licenseFee : 0
  return {
    cash: move.net,
    worth,
    asset: worth - move.net,
    trip,
    reverse,
    royalty,
    payout: trip ? trip.net + royalty : 0,
  }
}

// A worked example, not a prediction of simultaneous moves. Include only
// the quoted trip on today's public map, the crate and our own fixed income.
export function planExample(d: Rail, i: number, m: Move) {
  const after = quotation(d, i, m)
  const { stations } = after
  const rent = stations.filter((owner) => owner === i).length - 1
  const possible = trips(after, i)
  const target = m.kind === 'lay' ? tripForTrack(possible, m, d.today.city)?.key : m.path.at(-1)
  const options = possible
    .filter((t) => t.kind === 'travel')
    .map((t) => {
      const license = licensee(after, t) === i ? licenseFee : 0
      return { city: t.key, fare: t.net, license, rent, gain: t.net + license + rent + 1 }
    })
  const route = options.find((t) => t.city === target) ?? options.sort((a, b) => b.gain - a.gain)[0]
  if (!route) return
  const invested = value(after, i)
  return { ...route, invested, worth: invested + route.gain }
}

export function unlock(d: Rail, i: number, good: number, round: number) {
  if (round === 6 || round >= 24) return
  const { stock, charter } = d.companies[i]
  return orders
    .flatMap(({ need, name }, k) => {
      if (need[good] !== stock[good] + 1 || need.some((n, j) => j !== good && stock[j] < n)) return []
      const price = orderPrice(d.next, charter, k)
      return [{ name, key: k, price, worth: price - sum(need) }]
    })
    .sort((a, b) => b.worth - a.worth)[0]
}

// Count only journeys a player could actually select on this map. A
// locomotive can also lower a toll without opening another destination.
export function routeChange(d: Rail, i: number, m: Move) {
  const before = trips(d, i).filter((t) => t.kind === 'travel')
  const after = trips(quotation(d, i, m), i).filter((t) => t.kind === 'travel')
  const prior = new Map(before.map((t) => [t.key, t.net]))
  const gained = after.filter((t) => !prior.has(t.key)).length
  // A station is departure-only. Starting closer can lower a familiar
  // fare even without losing the destination or paying a higher toll.
  const [reduced] = after
    .flatMap((t) => {
      const old = prior.get(t.key)
      if (old === undefined || old <= t.net) return []
      const bonus = licensee(d, t) === i ? licenseFee : 0
      return [{ city: t.key, old: old + bonus, net: t.net + bonus }]
    })
    .sort((a, b) => b.old - b.net - (a.old - a.net) || b.old - a.old)
  return {
    reduced,
    before: before.length,
    after: after.length,
    gained,
    lost: before.length + gained - after.length,
    improved: after.filter((t) => t.net > (prior.get(t.key) ?? Infinity)).length,
  }
}

// The star is a route shortcut across tabs. Start with a track the train
// can use tonight, but keep the longer extensions in the cycle. Never
// change the server's command indices or silently add a priority bid.
export function goldRoute(d: RailView, i: number, options: Move[], cursor?: Move) {
  const stop = d.today.city
  if (d.stage === 1) return options.find((m) => m.kind === 'travel' && m.key === stop)
  if (d.stage !== 0 || d.stations[stop] === i) return
  const lines = options.filter((m) => m.kind === 'lay' && !m.premium)
  const direct = lines.filter((m) => m.path[1] === stop)
  // Without an existing rail at the destination, a non-adjacent build
  // cannot open it. Avoid surveying the network on every normal opening.
  const seek = adjacent[stop].some(({ k }) => d.owner[k] >= 0) && !trips(d, i).some((t) => t.key === stop)
  const live: Move[] = [],
    later: Move[] = []
  for (const m of direct) {
    if (project(d, i, m).trip?.key === stop) live.push(m)
    else later.push(m)
  }
  if (seek)
    for (const m of lines) {
      if (m.path[1] !== stop && project(d, i, m).trip?.key === stop) live.push(m)
    }
  const ranked = live.concat(later)
  if (!ranked.length) return
  return ranked[(ranked.findIndex((m) => m === cursor) + 1) % ranked.length]
}

// Show a pair of legal alternatives without changing the order of the server ballots.
export function compareTrips(d: RailView, i: number, round: number, list: Move[]) {
  const trips = list.filter((m) => m.kind === 'travel').sort((a, b) => b.net - a.net)
  const high = trips[0]
  if (!high) return []
  const other = trips.find(
    (m) =>
      m.net < high.net && m.tab !== high.tab && unlock(d, i, m.tab, round) && !unlock(d, i, high.tab, round),
  )
  return other ? [high, other] : []
}

export function compareInvestments(d: RailView, i: number, list: Move[]) {
  const liquid = list.find((m) => m.kind === 'order') ?? list.find((m) => m.kind === 'bank')
  if (!liquid) return []
  const choices = list
    .filter((m) => m.kind === 'lay' && !m.premium)
    .map((move) => ({ move, ...project(d, i, move) }))
  const line = choices.filter(({ trip }) => trip).sort((a, b) => b.worth + b.payout - (a.worth + a.payout))[0]
  return line ? [liquid, line.move] : []
}

export function balance(d: Rail, i: number) {
  const c = d.companies[i],
    receipt = d.receipts?.[i],
    opening = d.openingCash?.[i]
  const totals = assets(d, i)
  if (opening === undefined || !receipt) return { totals }
  return {
    totals,
    flow: {
      opening,
      market: receipt.balance - receipt.cash - opening,
      investment: receipt.cash,
      arrivals: c.cash - receipt.balance,
    },
  }
}
