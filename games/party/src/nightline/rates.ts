import { orders } from './data'
import { orderPrice, type RailView } from './rules'

// Public prices include all modifiers, even a fair ending tomorrow.
// On night seven choosing a perk replaces the order action.
export function rates(d: RailView, i: number, round: number, total: number, perk = d.companies[i].charter) {
  const c = d.companies[i]
  return orders.map((o, key) => ({
    ...o,
    ready: o.need.every((n, g) => n <= c.stock[g]),
    tonight: round === 7 ? undefined : orderPrice(d.today, c.charter, key),
    next: round === 6 || round >= total ? undefined : orderPrice(d.next, round === 7 ? perk : c.charter, key),
  }))
}
