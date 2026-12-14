import { describe, expect, it } from 'vitest'
import { advance, createMatch, view } from '../src/core/play'
import { readPostcard, share } from '../src/core/share'

function sample(n = 4) {
  const m = createMatch(Array.from({length:n}, (_,i) => ({name:'Secret name ' + i})),78,0)
  advance(m,3_000_000)
  return view(m,0,3_000_000).film
}

describe('one public walk', () => {
  it.each([2,3,4])('opens all 24 walks for %d seats, without identities or private choices', (n) => {
    const film = sample(n)
    expect(film).toHaveLength(24)
    for (const trip of film) {
      const file = JSON.stringify(share(trip))
      expect(file).not.toMatch(/Secret|playerId|matchId|seatIndex|seed|token|draft|roomId|covered|timedOut|lastSeen/)
      const parsed = readPostcard(file)!
      expect(parsed).toBeDefined()
      expect(share(parsed)).toEqual(share(trip))
    }
  })
  it('rejects invalid plots, steps, totals, hidden data and oversized input', () => {
    const file = share(sample()[0])
    expect(readPostcard('{' )).toBeUndefined()
    expect(readPostcard(' '.repeat(40000))).toBeUndefined()
    for (const change of [
      {version:'another-game'}, {seed:0}, {result:{}}, {path:[0,0,0]}, {offers:[{tile:12,owner:3,tip:5}]},
      {city:{ ...file.city,hotels:Array(12).fill(file.city.hotels[0]) }},
      {city:{ ...file.city,festivals:[0,2,4] }}, {city:{...file.city,trail:[12,12]}},
      {result:{...file.result,net:[500,0,0,0]}},
    ]) expect(readPostcard(JSON.stringify({...file,...change}))).toBeUndefined()
  })
})
