import { rotate } from './board'
import { start, type Booth, type City, type Offer } from './city'
import { act, createMatch, type Match } from './play'

// Both ledgers use the same two hotels. Keep this distinct from the separate
// one-storey counterexample used to test a price-sensitive steering policy.
export const promenade = [13, 18, 17] // D3, D4, C4
export const shortcut = [13, 8, 7] // D3, D2, C2
export const original: Booth = { tile: 13, tip: 2 }
export const corner: Booth = { tile: 18, tip: 4 }

export function postcard(angle = 0): City {
  return {
    ...start(2, 0), guides: [0, 1, 0, 1], festivals: [rotate(0, angle)],
    hotels: [
      { id: 0, owner: 0, tile: rotate(14, angle), floors: 1 },
      { id: 3, owner: 1, tile: rotate(8, angle), floors: 2 },
    ],
  }
}

export function postcardOffer(b: Booth, angle = 0): Offer {
  return { owner: 1, tile: rotate(b.tile, angle), tip: b.tip }
}

export function practice(names: string[], angle = 0, b?: Booth): Match {
  const match = createMatch(names.map((name) => ({ name })), 71, 0)
  match.city = postcard(angle)
  if (b) act(match, 1, { kind: 'bid', value: { tile: rotate(b.tile, angle), tip: b.tip }, lock: true }, 0)
  return match
}
