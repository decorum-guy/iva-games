import { describe, expect, it } from 'vitest'
import { branches, cells, departures, distance, neighbours, rotate } from '../src/core/board'
import { build, forecast, freePlot, guide, leaders, score, seats, start, venues, type City } from '../src/core/city'
import { act, advance, createMatch, legal, revision, view, windows } from '../src/core/play'
import { steer } from '../src/core/bots'

const party = (n: number) => createMatch(seats(n).map((i) => ({ name: 'P' + i })), 2429, 0)
function fork(d = 0, swap = false, floors: 1 | 2 = 2): City {
  return {
    ...start(2, 0), guides: [0], festivals: [rotate(0, d)],
    hotels: [
      { id: 0, owner: Number(swap), tile: rotate(14, d), floors: 1 },
      { id: 1, owner: Number(!swap), tile: rotate(8, d), floors },
    ],
  }
}

describe('Three-step walks', () => {
  it('enumerates all continuations even after a reset, including paths around a cul-de-sac', () => {
    let checked = 0, dropped = 0
    function walk(trail: number[], prefix: number[] = []): number[][] {
      if (prefix.length === 3) return [prefix]
      const seen = [...trail, ...prefix].slice(-5)
      return neighbours[seen.at(-1)!].filter((t) => !seen.includes(t)).flatMap((t) => walk(trail, [...prefix, t]))
    }
    function check(history: number[]) {
      const actual = departures(history)
      let trail = history.slice(), paths = walk(trail)
      while (!paths.length) { trail = trail.slice(1); paths = walk(trail); dropped++ }
      expect(actual.trail).toEqual(trail)
      expect(actual.routes.map((a) => a.steps)).toEqual(paths)
      expect(branches(history, []).next).toEqual([...new Set(paths.map((s) => s[0]))])
      checked++
      if (history.length < 5) for (const t of neighbours[history.at(-1)!]) if (!history.includes(t)) check([...history, t])
    }
    cells.forEach((i) => check([i]))
    expect([checked, dropped]).toEqual([1721, 24])
  })

  it('pays D3, retroactively folds D2 and swaps the owners on a rotated map', () => {
    for (let d = 0; d < 4; d++) for (const swap of [true, false]) {
      const c = fork(d, swap)
      const bid = [{ owner: 1, tile: rotate(13, d), tip: 2 }]
      const go = (path: number[]) => forecast(c, path.map((t) => rotate(t, d)), bid)
      expect(go([13, 18, 17]).net).toEqual(swap ? [6, 5] : [4, 7])
      const over = go([13, 8, 7])
      expect(over.net).toEqual(swap ? [2, 5] : [4, 3])
      expect(over.items[1]).toMatchObject({ reason: 'fold', step: 1, amount: 0 })
      for (const r of departures(c.trail).routes) {
        const net = [r.steps.includes(c.festivals[0]) ? 3 : 0, 0]
        for (const h of c.hotels) if (Math.min(...r.steps.map((t) => distance(t, h.tile))) === 1) net[h.owner] += 2 * h.floors
        if (r.steps.includes(bid[0].tile)) { net[0] += 2; net[1] += 3 }
        expect(score(c, r, bid)).toEqual(net)
      }
    }
  })

  it('can change a real decision when only the split changes', () => {
    for (const tip of [1, 4]) {
      const s = fork(0, false, 1)
      const offers = [{ tile: 18, owner: 1, tip }]
      const path = steer(s, offers, 'normal', () => 0, [13])
      expect(path.includes(18)).toBe(tip === 4)
      expect(forecast(s, path, offers).net).toEqual(tip === 4 ? [6, 3] : [2, 0])
    }
  })

  it('keeps each hotel intact on a miss, pays co-located booths and the festival independently', () => {
    const s = { ...fork(), festivals: [8], cash: [0, 0, 0, 0] }
    const result = forecast(s, [13, 8, 7], [1, 2, 3].map((owner) => ({ owner, tile: 8, tip: owner })))
    expect(result.net).toEqual([11, 4, 3, 2])
    expect(result.items[1]).toMatchObject({ reason: 'fold', amount: 0 })
    expect(result.items.filter((a) => a.tile === 8).every((a) => a.step === 1)).toBe(true)
    expect(s.hotels[1].floors).toBe(2)
    expect(leaders([10, 10, 9, 10])).toEqual([0, 1, 3])
  })
})

describe('Six days and five nights', () => {
  it.each([2, 3, 4])('gives each of %i seats the same number of walks', (n) => {
    const starts = new Set<number>()
    for (let k = 0; k < 150; k++) {
      const c = start(n, k)
      starts.add(guide(c))
      expect(new Set(c.hotels.map((h) => h.tile)).size).toBe(n * 3)
      expect(new Set(c.festivals).size).toBe(6)
      expect(c.festivals.every((t) => venues.includes(t))).toBe(true)
      for (const i of seats(n)) expect(c.guides.filter((g) => g === i)).toHaveLength(24 / n)
      expect(c.guides.every((g, j) => !(j % 4) || g !== c.guides[j - 1])).toBe(true)
      if (n === 4) expect(c.guides.slice(16, 20).reverse()).toEqual(c.guides.slice(20))
    }
    expect(starts.size).toBe(n)
  })

  it('resolves primary, spare and floor in priority order, keeping old plots occupied', () => {
    const c = start(4, 112)
    const [a, b, d] = cells.filter((t) => freePlot(c, t))
    c.priority = [0, 1, 2, 3]
    c.hotels[0].floors = 2
    const result = build(c, [
      { kind: 'move', hotel: 0, to: a },
      { kind: 'move', hotel: 3, to: a, spare: b, fallback: 4 },
      { kind: 'move', hotel: 6, to: a, spare: b, fallback: 6 },
      { kind: 'move', hotel: 9, to: a, spare: b },
    ])
    expect(result.changes.map((o) => o.kind)).toEqual(['move', 'spare', 'fallback', 'blocked'])
    expect(result.next.hotels[0].floors).toBe(2)
    expect(result.next.hotels[6].floors).toBe(2)
    expect(result.next.hotels[4].floors).toBe(1)
    expect(result.next.priority).toEqual([1, 2, 3, 0])
    expect(result.next.cash).toEqual(c.cash)
    expect(() => build(c, [{ kind: 'move', hotel: 0, to: d }, { kind: 'move', hotel: 3, to: c.hotels[0].tile }])).toThrow()
  })

  it('keeps sealed offers, order and sketch edits private, including per-seat revisions', () => {
    const m = party(4), g = guide(m.city), [a, b, d] = seats(4).filter((i) => i !== g)
    const before = structuredClone(view(m, g, 0))
    const bid = { kind: 'bid', value: { tile: 13, tip: 4 }, lock: false }
    expect(act(m, a, bid, 0)).toBe(true)
    expect(view(m, g, 0)).toEqual(before)
    const rev = revision(m, b)
    const guest = structuredClone(view(m, b, 0))
    expect(act(m, g, { kind: 'route', value: [13], lock: false }, 0)).toBe(true)
    expect(view(m, b, 0)).toEqual(guest)
    expect(act(m, a, { ...bid, lock: true }, 0)).toBe(true)
    expect(legal(m, a, bid)).toBe(false)
    expect(revision(m, b)).toBe(rev)
    for (const i of [b, d]) expect(act(m, i, { ...bid, lock: true }, 4)).toBe(true)
    expect(m.phase).toBe('route')
    expect(view(m, b, 4).offers).toHaveLength(3)
    expect(view(m, b, 4).path).toEqual([13])
    expect(m.city.trail).toEqual([12])
    expect(act(m, b, { kind: 'ping', tile: 8 }, 4)).toBe(true)
    expect(act(m, b, { kind: 'ping', tile: 7 }, 6)).toBe(false)
    expect(act(m, g, { kind: 'route', value: [13, 8, 7], lock: true }, 9)).toBe(true)
    expect(legal(m, g, { kind: 'route', value: [7], lock: false })).toBe(false)
    advance(m, m.until)
    expect(m.city.turn).toBe(1)
    expect(m.trips).toHaveLength(1)
    m.phase = 'night'
    const opponent = structuredClone(view(m, b, 10000))
    expect(act(m, a, { kind: 'night', value: { kind: 'floor', hotel: a * 3 }, lock: false }, 10000)).toBe(true)
    expect(view(m, b, 10000)).toEqual(opponent)
  })

  it.each([2, 3, 4])('terminates for %i inactive humans even after a long sleep', (n) => {
    const sleepy = party(n), slow = party(n), idle = party(n)
    advance(sleepy, 3_600_000)
    for (let t = 0; t <= 900_000; t += 273) advance(slow, t)
    expect(sleepy).toEqual(slow)
    expect(sleepy.trips).toHaveLength(24)
    expect(sleepy.phase).toBe('end')
    for (let t = 0; t <= 2_400_000; t += 1000) { advance(idle, t); idle.lastSeen.fill(t) }
    expect(idle.since).toBe(24 * (34_000 + 42_000 + windows.show) + 5 * 48_000)
    expect(idle.phase).toBe('end')
    expect(idle.nights).toHaveLength(5)
    expect(idle.trips.every((trip) => trip.timedOut.length === n && trip.offers.length === 0)).toBe(true)
  })
})
