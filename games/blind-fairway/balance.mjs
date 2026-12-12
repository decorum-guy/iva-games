// Offline test policies, never imported by either app.
import { create, choose, cards, legal, strength, rush } from './src/rules.ts'
import assert from 'node:assert/strict'
export function random(seed) {
  return (n) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed * n) / 4294967296)
  }
}
export function move(v, style = 0) {
  const { seat: i, sides, hand, phase } = v,
    p = sides[i],
    foe = sides[1 - i]
  if (phase === 'draft') return { kind: 'draft', pick: style }
  if (phase === 'choice') return { kind: hand.length <= (style === 2 ? 3 : 2) && p.left ? 'draw' : 'salt' }
  let best = 0,
    result = { kind: 'end' }
  hand.forEach((id, index) => {
    const c = cards[id]
    for (let lane = 0; lane < 4; lane++)
      for (let victim = -1; victim < 4; victim++) {
        const a = { kind: 'play', index, lane, victim }
        if (!legal(hand, p.row, p.salt, a)) continue
        const u = p.row[victim],
          v = foe.row[lane],
          b = strength(foe.row, lane),
          power = u && strength(p.row, victim) >= 3
        const atk = c.atk + (power ? 2 : 0) + (id === 7 && b >= 3 ? 2 : 0)
        const hp = c.hp + (u && !power ? 2 : 0)
        const guard = v ? b * (style === 1 ? 0.4 : 1.6) + (atk >= v.hp ? 3 : 0) - (hp <= b ? 3 : 0) : 0
        const fast = !v && rush({ id, echo: u }) ? atk * (style === 1 ? 4 : 1) : 0
        const cost = u
          ? (u.hp + strength(p.row, victim)) * (style === 2 ? 0.55 : 1.2) - (u.id === 0 ? 2 : 0)
          : 0
        const score = guard + fast + hp * 0.65 + atk + (id === 4 && p.hp < 11 ? 3 : 0) - cost
        if (score > best) {
          best = score
          result = a
        }
      }
  })
  return result
}
if (import.meta.main) {
  const { view } = await import('./src/rules.ts')
  for (const [a, b] of [
    [0, 0],
    [0, 1],
    [1, 2],
    [2, 0],
    [1, 1],
    [2, 2],
  ]) {
    let wins = 0,
      draws = 0,
      firstWins = 0,
      fights = 0,
      turns = 0,
      offers = 0
    for (let seed = 1; seed <= 250; seed++)
      for (let first = 0; first <= 1; first++) {
        const rand = random(seed * 877),
          s = create(['a', 'b'], rand)
        s.first = s.active = first
        s.players[first].salt = 2
        s.players[1 - first].salt = 3
        s.players[first].hp = 11
        s.players[1 - first].hp = 12
        for (let t = 0; !s.end; t++) {
          assert(t < 400)
          const i = s.phase === 'draft' ? Number(!s.players[0].offer.length) : s.active
          const action = move(view(s, i, ''), [a, b][i])
          if (action.kind === 'end') turns++
          if (action.victim >= 0) offers++
          assert(choose(s, i, action, rand))
          const last = s.log.at(-1)
          if (action.kind === 'end' && last.type === 'win') {
            fights++
            firstWins += last.side === s.first ? 1 : last.side < 0 ? 0.5 : 0
          }
        }
        wins += s.end.winner === 0
        draws += s.end.winner < 0
      }
    console.log({
      a,
      b,
      wins,
      draws,
      firstPct: Math.round((firstWins * 1000) / fights) / 10,
      turns: turns / 500,
      offers: offers / 500,
    })
  }
}
