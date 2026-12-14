// node games/monster-view/scripts/balance.mjs 1000 normal first,random,skip,greedy,one,plan,pact
// One worker. Each row uses the same seeds and the same rotated test seats.
import './run.mjs'
import assert from 'node:assert/strict'
const { cells, departures, includes, reachable } = await import('../src/core/board.ts')
const { build, freePlot, guide, leaders, openCity, random, score, seats, settle, start, walks } = await import('../src/core/city.ts')
const { asOffers, pick, renovate, sell, steer } = await import('../src/core/bots.ts')

const [size = '500', level = 'normal', names = 'plan,first,random,skip,greedy,one,popular,pact', counts = '2,3,4', offset = '0'] = process.argv.slice(2)
const trials = Number(size)
const sample = (a, r) => a[Math.floor(r() * a.length)]
const proportion = (x, total = trials) => +(100 * x / total).toFixed(2)
const avg = (x, total = trials) => +(x / total).toFixed(3)
const key = (arr) => arr.join(',')
const max = (arr) => Math.max(...arr)
const gap = (arr, i) => arr[i] - (arr.reduce((a, b) => a + b) - arr[i]) / (arr.length - 1)
const share = (arr, i) => leaders(arr).includes(i) ? 1 / leaders(arr).length : 0

function simulate(n, style) {
  const people = seats(n), zeros = () => people.map(() => 0)
  const position = zeros(), host = zeros(), margin = zeros(), schedule = Array(6).fill(0)
  let wins = 0, surplus = 0, pair = 0, change = 0, swing = 0, reversal = 0, switched = 0
  let deals = 0, accepted = 0, offered = 0, detour = 0, netDetour = 0, tight = 0, repeated = 0, folds = 0
  let noBid = 0, sameDay = 0, choices = 0, changedLast = 0, orderConflicts = 0, visits = 0
  const splits = [0, 0, 0, 0], byCell = cells.map(() => 0), possible = cells.map(() => 0)
  const firsts = [0, 0], firstWins = [0, 0]
  for (let k = 0; k < trials; k++) {
    const seed = (0x4af91 + Math.imul(k + Number(offset), 19777)) >>> 0
    let city = start(n, seed)
    const player = k % n, partner = (player + 1 + Math.floor(k / n) % (n - 1)) % n
    const first = city.guides[0]
    const firstPriority = Number(first === city.priority[0])
    const ring = city.guides.slice(0, n)
    const logs = new Set(), daily = new Set()
    const stream = (turn, who, channel) =>
      random(seed ^ Math.imul(0x20bc3df, 1 + turn * 20 + who * 4 + channel))
    let midway, previous = [], summary = zeros()
    for (let j = 0; j < walks; j++) {
      if (j === 12) midway = leaders(city.cash)
      if (j && j % 4 === 0) {
        const orders = people.map((i) => {
          const r = stream(j, i, 0)
          if (i === player && ['first', 'idle'].includes(style)) return null
          if (i === player && style === 'random') {
            const h = sample(city.hotels.filter((a) => a.owner === player), r)
            if (h.floors === 1 && r() < 0.5) return { kind: 'floor', hotel: h.id }
            return { kind: 'move', hotel: h.id, to: sample(cells.filter((t) => freePlot(city, t)), r) }
          }
          return renovate(openCity(city), i, level, r)
        })
        const built = build(city, orders)
        orderConflicts += built.changes.filter((c) => ['spare', 'fallback', 'blocked'].includes(c.kind)).length
        city = built.next
        assert.equal(new Set(city.hotels.map((h) => h.tile)).size, n * 3)
      }
      const c = openCity(city), g = guide(c), { routes } = departures(c.trail)
      const targets = cells.filter((t) => includes(reachable(routes), t))
      const before = steer(c, [], level, stream(j, g, 2))
      const bids = asOffers(people.map((i) => {
        if (g === i) return null
        const r = stream(j, i, 1)
        if (style === 'feed' && [player, partner].includes(i) && [player, partner].includes(g)) {
          // No knowledge of the route. One player is willing to lose for the other.
          const tile = pick(targets, (t) => routes.filter((a) => includes(a.feet, t)).length)
          return { tile, tip: g === player ? 4 : 1 }
        }
        if (style === 'pact' && [player, partner].includes(i) && [player, partner].includes(g)) {
          // The pair signals a square on a route paying the two most in total.
          const cooperative = joint(c, routes, [], player, partner)
          return { tile: cooperative.steps[0], tip: g === player ? 4 : 1 }
        }
        if (i === player) {
          if (['skip', 'idle'].includes(style)) return null
          if (style === 'first') return { tile: targets[0], tip: 1 }
          if (style === 'random') return { tile: sample(targets, r), tip: 1 + Math.floor(r() * 4) }
          if (style === 'greedy' || style === 'popular') {
            const tile = pick(targets, (t) => routes.filter((a) => includes(a.feet, t)).length)
            return { tile, tip: 1 }
          }
          if (style === 'one') return { tile: sell(c, i, level, r)?.tile ?? targets[0], tip: 1 }
          if (style.startsWith('camp')) {
            const tile = Number(style.slice(4))
            return targets.includes(tile) ? { tile, tip: 1 } : null
          }
        }
        return sell(c, i, level, r)
      }))
      let steps = steer(c, bids, level, stream(j, g, 2))
      if (g === player) {
        if (style === 'first' || style === 'idle') steps = routes[0].steps
        if (style === 'random') steps = sample(routes, stream(j, g, 3)).steps
        if (style === 'greedy') steps = pick(routes, (r) => score(c, r, bids)[player]).steps
      }
      if (style === 'feed' && [player, partner].includes(g)) {
        const booth = bids.find((b) => b.owner === (g === partner ? player : partner))
        if (booth) steps = pick(routes.filter((a) => includes(a.feet, booth.tile)), (r) => score(c, r, bids)[g]).steps
      }
      if (style === 'pact' && [player, partner].includes(g)) steps = joint(c, routes, bids, player, partner).steps
      if (routes.length === 1) tight++
      const r = routes.find((s) => key(s.steps) === key(steps))
      assert(r)
      choices += routes.length
      if (key(steps) !== key(before)) {
        detour++
        if (key(score(c, r, bids)) !== key(score(c, routes.find((a) => a.steps === before), bids))) netDetour++
      }
      noBid += n - 1 - bids.length
      offered += bids.length
      for (const t of targets) possible[t]++
      for (const t of steps) byCell[t]++
      for (const b of bids) {
        splits[b.tip - 1]++
        if (includes(r.feet, b.tile)) accepted++
      }
      deals += Number(bids.some((b) => includes(r.feet, b.tile)))
      if (logs.has(key(steps))) repeated++
      logs.add(key(steps))
      if (j % 4 === 0) daily.clear()
      if (daily.has(key(steps))) sameDay++
      daily.add(key(steps))
      const paid = settle(city, steps, bids)
      folds += paid.items.filter((a) => a.reason === 'fold').length
      if (j === walks - 1) {
        const ending = key(leaders(paid.next.cash))
        changedLast += Number(ending !== key(leaders(city.cash)))
        swing += Number(routes.some((r) => {
          const alt = score(c, r, bids)
          return key(leaders(city.cash.map((v, i) => v + alt[i]))) !== ending
        }))
        reversal += Number(!leaders(city.cash).some((i) => leaders(paid.next.cash).includes(i)))
      }
      city = paid.next
      if (previous.length && key(previous) !== key(leaders(city.cash))) switched++
      previous = leaders(city.cash)
      if (j % 4 === 3) {
        schedule[Math.floor(j / 4)] += gap(city.cash, first) - gap(summary, first)
        summary = city.cash
      }
      visits++
    }
    wins += share(city.cash, player)
    pair += share(city.cash, player) + share(city.cash, partner)
    surplus += gap(city.cash, player)
    change += Number(leaders(city.cash).some((i) => !midway.includes(i)))
    firsts[firstPriority]++
    firstWins[firstPriority] += share(city.cash, first)
    for (const i of people) {
      host[i] += share(city.cash, i)
      position[ring.indexOf(i)] += share(city.cash, i)
      margin[ring.indexOf(i)] += gap(city.cash, i)
    }
  }
  const freq = byCell.map((v, j) => proportion(v, possible[j] || 1))
  const percent = (v) => proportion(v)
  return {
    n, style, trials, level, win: percent(wins), margin: avg(surplus), pair: percent(pair),
    byGuide: position.map(percent), bySeat: host.map(percent), byGuideGap: margin.map((v) => avg(v)),
    firstByPriority: firstWins.map((v, i) => proportion(v, firsts[i] || 1)),
    firstDailyGap: schedule.map((v) => avg(v)), reroute: proportion(detour, visits),
    paidReroute: proportion(netDetour, visits), deals: proportion(deals, visits),
    accepted: proportion(accepted, offered || 1), skip: proportion(noBid, visits * (n - 1)),
    tips: splits.map((v) => proportion(v, offered || 1)), repeated: proportion(repeated, visits),
    sameDay, avgOptions: avg(choices, visits), forced: proportion(tight, visits),
    highest: { tile: freq.indexOf(max(freq)), conditional: max(freq), all: proportion(max(byCell), visits) },
    changes: avg(switched), recovery: percent(change), lastChange: percent(changedLast),
    lastFlip: percent(reversal), lastCanChange: percent(swing), folds: avg(folds), conflicts: avg(orderConflicts),
  }
}

function joint(c, routes, bids, a, b) {
  return pick(routes, (r) => {
    const v = score(c, r, bids)
    return 1.15 * v[a] + v[b] - v.reduce((sum, s, j) => sum + (j === a || j === b ? 0 : s), 0) / (v.length - 2)
  })
}
for (const n of counts.split(',').map(Number)) for (const style of names.split(',')) {
  if (n === 2 && (style === 'pact' || style === 'feed')) continue
  console.log(JSON.stringify(simulate(n, style)))
}
