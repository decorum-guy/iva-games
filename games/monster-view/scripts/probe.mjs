import './run.mjs'
import assert from 'node:assert/strict'
const { cells, coordinate, departures, branches, rotate, neighbours, distance } = await import('../src/core/board.ts')
const { start, score, site, guide, forecast, build, leaders, freePlot } = await import('../src/core/city.ts')
const { steer } = await import('../src/core/bots.ts')

const same = assert.deepEqual
let exits = 0, states = 0, relaxed = 0
function enumerate(trail, prefix = []) {
  if (prefix.length === 3) return [prefix]
  const seen = [...trail, ...prefix].slice(-5)
  return neighbours[seen.at(-1)].filter((t) => !seen.includes(t)).flatMap((t) => enumerate(trail, [...prefix, t]))
}
function check(trail) {
  const snapshot = trail.slice()
  const actual = departures(trail)
  let want = enumerate(trail)
  while (want.length === 0) {
    trail = trail.slice(1)
    relaxed++
    want = enumerate(trail)
  }
  same(actual.trail, trail)
  same(actual.routes.map((a) => a.steps), want)
  const { next, preview } = branches(trail, [])
  same(next, [...new Set(want.map((s) => s[0]))])
  same(preview, want[0])
  states++
  exits += want.length
  if (snapshot.length < 5) {
    for (const t of neighbours[snapshot.at(-1)]) if (!snapshot.includes(t)) check([...snapshot, t])
  }
}
for (const t of cells) check([t])
console.log({ states, exits, relaxed })
for (const n of [2, 3, 4]) {
  const totals = Array(n).fill(0)
  for (let k = 0; k < 500; k++) {
    const s = start(n, k)
    same(s.hotels.length, 3 * n)
    same(new Set(s.hotels.map((h) => h.tile)).size, n * 3)
    same(new Set(s.festivals).size, 6)
    totals[guide(s)]++
    for (let i = 0; i < n; i++) same(s.guides.filter((g) => g === i).length, 24 / n)
    for (let j = 1; j < 24; j++) if (j % 4) assert.notEqual(s.guides[j], s.guides[j - 1])
    if (n === 4) same(s.guides.slice(16, 20).reverse(), s.guides.slice(20))
  }
  console.log('First guide', n, totals)
}

const fork = (d = 0, swap = false, floors = 2) => ({
  ...start(2, 42), guides: [0], festivals: [rotate(0, d)],
  hotels: [{ id: 0, owner: Number(swap), tile: rotate(14, d), floors: 1 },
    { id: 1, owner: Number(!swap), tile: rotate(8, d), floors }],
})
const promenade = [13, 18, 17], roof = [13, 8, 7]
const bid = (tile, tip) => [{ owner: 1, tile, tip }]
for (let d = 0; d < 4; d++) for (const swap of [true, false]) {
  const s = fork(d, swap)
  const go = (path, tile = 13, tip = 2) => forecast(s, path.map((t) => rotate(t, d)), bid(rotate(tile, d), tip))
  same(go(promenade).net, swap ? [6, 5] : [4, 7])
  same(go(roof).net, swap ? [2, 5] : [4, 3])
  same(go(roof, 18, 4).net, swap ? [0, 2] : [2, 0])
  same(go(promenade, 18, 4).net, swap ? [8, 3] : [6, 5])
  same(go(roof).items[1].reason, 'fold')
  same(go(roof).items[1].step, 1)
  same(go(promenade).items[1].step, 0)
  for (const r of departures(s.trail).routes) {
    for (let tip = 1; tip <= 4; tip++) {
      const booth = rotate(13, d)
      // Independent, direct distance oracle. Checks every bitset path.
      const net = [r.steps.includes(site(s)) ? 3 : 0, 0]
      for (const h of s.hotels) if (Math.min(...r.steps.map((t) => distance(t, h.tile))) === 1) net[h.owner] += 2 * h.floors
      if (r.steps.includes(booth)) { net[0] += tip; net[1] += 5 - tip }
      same(score(s, r, bid(booth, tip)), net)
      same(forecast(s, r.steps, bid(booth, tip)).net, net)
    }
  }
}

function show(s, r, offers) {
  const symbol = (i) => {
    const h = s.hotels.find((h) => h.tile === i)
    const step = r.indexOf(i)
    const b = offers.find((b) => b.tile === i)
    return (i === 12 ? 'P' : h ? (h.owner ? 'B' : 'A') + h.floors : b ? '$' + b.tip : i === site(s) ? '*' : '.') +
      (step === -1 ? ' ' : '[' + (step + 1) + ']')
  }
  console.log('    A      B      C      D      E')
  for (let row = 0; row < 5; row++) console.log(row + 1, cells.slice(5 * row, 5 * row + 5).map((t) => symbol(t).padEnd(6)).join(' '))
  const f = forecast(s, r, offers)
  console.log(r.map(coordinate).join(' → '), f.net, f.items.map((a) => coordinate(a.tile) + ' ' + a.reason + ' ' + a.amount).join(' / '))
}
for (const path of [promenade, roof]) show(fork(), path, bid(13, 2))
for (const tip of [1, 4]) {
  const s = fork(0, false, 1)
  const booths = bid(18, tip)
  const chosen = steer(s, booths, 'normal', () => 0, [13])
  same(chosen.includes(18), tip === 4)
  show(s, chosen, booths)
}
same(leaders([4, 4, 3, 4]), [0, 1, 3])
const town = start(4, 112)
const [a, b, c] = cells.filter((t) => freePlot(town, t))
town.priority = [0, 1, 2, 3]
town.hotels[0].floors = 2
const built = build(town, [
  { kind: 'move', hotel: 0, to: a },
  { kind: 'move', hotel: 3, to: a, spare: b, fallback: 4 },
  { kind: 'move', hotel: 6, to: a, spare: b, fallback: 6 },
  { kind: 'move', hotel: 9, to: a, spare: b },
])
same(built.changes.map((o) => o.kind), ['move', 'spare', 'fallback', 'blocked'])
same(built.next.hotels[0].floors, 2)
same(built.next.hotels[6].floors, 2)
same(built.next.hotels[4].floors, 1)
same(built.next.priority, [1, 2, 3, 0])
same(built.next.cash, town.cash)
assert.throws(() => build(town, [{ kind: 'move', hotel: 0, to: c }, { kind: 'move', hotel: 3, to: town.hotels[0].tile }]))
console.log('All simple-board probes passed.')
