import './run.mjs'
import assert from 'node:assert/strict'
const { createMatch, act, advance, view, legal, active, windows, awayAfter, revision, decisive } = await import('../src/core/play.ts')
const { guide, seats, settle, start, forecast } = await import('../src/core/city.ts')
const { departures } = await import('../src/core/board.ts')

const blank = (n) => createMatch(seats(n).map((i) => ({ name: 'P' + i })), 2429, 0)
const equal = assert.deepEqual
const city = blank(4), g = guide(city.city), others = seats(4).filter((i) => i !== g)
const [a, b, d] = others
const before = structuredClone(view(city, g, 0))
const bid = (tile, tip = 2, lock = false) => ({ kind: 'bid', value: { tile, tip }, lock })
const route = (value, lock = false) => ({ kind: 'route', value, lock })
const play = (m, i, move, t) => { advance(m, t); assert(act(m, i, move, t)) }

play(city, a, bid(13), 0)
play(city, b, bid(13, 4), 0)
equal(view(city, g, 0), before)
assert(!legal(city, g, bid(1)))
assert(!legal(city, a, route([13])))
for (const move of [bid(12), bid(0), bid(13, 0), bid(13, 5), bid(13, 2.5), { ...bid(13), who: g },
  { ...bid(13), value: { owner: g, tile: 13, tip: 1 } }, { ...bid(13), lock: 1 }]) assert(!legal(city, a, move))
for (const v of [[12], [13, 12], [12, 12, 12], [13, 8, 3, 4], [13, 4], [-1], [1.2], ['13']]) {
  assert(!legal(city, g, route(v)))
}
const outside = structuredClone(view(city, d, 0))
play(city, g, route([13]), 0)
equal(view(city, d, 0), outside)
play(city, a, { kind: 'bid', value: null, lock: false }, 0)
equal(view(city, a, 0).offer, null)
play(city, a, bid(13, 2, true), 1)
assert(!legal(city, a, bid(13, 4)))
const rev = revision(city, d)
play(city, b, bid(13, 4, true), 10)
equal(revision(city, d), rev)
play(city, d, bid(13, 1, true), 12)
equal(city.phase, 'route')
equal(view(city, b, 13).offers.length, 3)
equal(view(city, b, 13).path, [13])
equal(city.city.trail, [12])
play(city, g, route([]), 18)
play(city, a, { kind: 'ping', tile: 18 }, 20)
assert(!legal(city, a, { kind: 'ping', tile: 13 }))
play(city, g, route([13, 8, 7], true), 24)
equal(city.phase, 'show')
assert(!legal(city, g, route([7])))
const expected = settle(city.city, [13, 8, 7], city.trips[0].offers).next
const ledger = forecast(city.city, [13, 8, 7], city.trips[0].offers)
equal(ledger.items.filter((s) => s.source === 'tip').reduce((s, l) => s + l.amount, 0), 7)
for (let t = 25; t < 24 + windows.show; t += 41) {
  advance(city, t)
  equal(city.city.cash, [0, 0, 0, 0])
}
advance(city, city.until)
equal(city.city, expected)
equal(city.lastSeen[g], 24)
const absent = blank(2)
advance(absent, awayAfter - 1)
equal(view(absent, 0, awayAfter - 1).substitutes, [false, false])
advance(absent, awayAfter + 2000)
equal(absent.phase, 'route')
equal(view(absent, 0, awayAfter + 2000).substitutes, [true, true])
const driver = guide(absent.city)
absent.lastSeen[driver] = awayAfter + 2000
advance(absent, awayAfter + 3500)
equal(absent.phase, 'route')
play(absent, driver, route([13, 18, 17], true), awayAfter + 3501)
equal(absent.phase, 'show')

for (const n of [2, 3, 4]) {
  const full = blank(n)
  while (full.phase !== 'end') {
    // All humans are present but never answer. Heartbeats alone never lock a choice.
    while (full.since < full.until - 5000 && full.lastSeen[0] + 5000 < full.until) {
      const t = full.lastSeen[0] + 5000
      advance(full, t)
      full.lastSeen.fill(t)
    }
    const last = full.until
    advance(full, last)
    full.lastSeen.fill(last)
  }
  equal(full.since, 24 * (34_000 + 42_000 + windows.show) + 5 * 48_000)
  assert(full.since < 2_400_000)
  equal(full.trips.length, 24)
  equal(full.nights.length, 5)
  assert(full.trips.every((trip) => trip.timedOut.length === n && trip.offers.length === 0))
  const jump = blank(n), slow = blank(n)
  advance(jump, 3_600_000)
  for (let t = 0; t <= 3_600_000; t += 173) advance(slow, t)
  equal(jump, slow)
  equal(jump.phase, 'end')
  equal(jump.trips.length, 24)
  assert(jump.trips.every((t) => t.covered.length === n))
  const film = view(jump, 0, 3_600_000).film
  const scene = decisive(film)
  assert(film[scene])
  equal(view(jump, 0, 3_600_000).history.length, 24)
  const rushed = blank(n)
  let t = 0
  while (rushed.phase !== 'end') {
    if (rushed.phase === 'show') {
      t = rushed.until
      advance(rushed, t)
      rushed.lastSeen.fill(t)
      continue
    }
    const i = seats(n).find((i) => active(rushed, i) && !rushed.ready[i])
    assert(i !== undefined)
    if (rushed.phase === 'night') {
      const h = rushed.city.hotels.find((h) => h.owner === i && h.floors === 1)
      const action = { kind: 'night', value: h ? { kind: 'floor', hotel: h.id } : null, lock: true }
      const invalid = { ...action, value: { kind: 'move', hotel: i * 3, to: 12 } }
      assert(!legal(rushed, i, invalid))
      play(rushed, i, action, ++t)
    } else if (rushed.phase === 'bid') {
      play(rushed, i, bid(departures(rushed.city.trail).routes[0].steps[0], 1, true), ++t)
    } else {
      play(rushed, i, route(departures(rushed.city.trail).routes[0].steps, true), ++t)
    }
  }
  equal(rushed.trips.length, 24)
  equal(rushed.city.hotels.filter((h) => h.floors === 2).length, n * 3)
  const initial = start(n, rushed.seed)
  for (const trip of rushed.trips) equal(trip.city.guides, initial.guides)
  play(rushed, 1, { kind: 'again', value: 'same' }, t + 1)
  assert(!legal(rushed, 0, { kind: 'again', value: 'new' }))
  const same = createMatch(rushed.people, 1, 0, rushed.map, rushed.city.guides[0])
  equal(same.city.festivals, initial.festivals)
  equal(same.city.hotels, initial.hotels)
  assert.notEqual(guide(same.city), guide(initial))
  console.log({ n, idleMS: full.since, immediateMS: rushed.since, absentMS: jump.since, decisive: scene + 1 })
}
console.log('Public/private, lock, absence, simultaneous booth, schedule and time checks passed.')
