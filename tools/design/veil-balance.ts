/** Projection-only, paired design experiment. Run with node --experimental-strip-types. */
import {
  initialPosition,
  King,
  Pawn,
  reach,
  pseudo,
  play,
  rank,
  file,
  sign,
  opposite,
} from '@chess-2/echo/position'
import type { Position, Side, Move } from '@chess-2/echo/position'
import { seeded } from '@chess-2/echo/engine'
const sides = ['white', 'black'] as const
const values = [0, 1, 3, 3.2, 5, 9, 100]
type Rules = { free: boolean; recharge: number; start: number }
type Intel = {
  memory: number[]
  time: number[]
  lastScan: number
  charge: number
  progress: number
  scout: number
  ep: number
}
const region = (c: number) =>
  Array.from({ length: 64 }, (_, i) => i).filter(
    (i) => Math.max(Math.abs(file(i) - file(c)), Math.abs(rank(i) - rank(c))) <= 1,
  )
const regions = Array.from({ length: 64 }, (_, i) => region(i))
function visibility(pos: Position, side: Side, scout: number) {
  const result = new Set<number>(scout < 0 ? [] : regions[scout])
  pos.board.forEach((v, i) => {
    if (v * sign(side) > 0) {
      result.add(i)
      for (const q of reach(pos.board, i)) result.add(q)
    }
  })
  return result
}
function observe(p: Position, side: Side, info: Intel, turn: number) {
  const seen = visibility(p, side, info.scout)
  for (const i of seen) {
    info.memory[i] = p.board[i]
    info.time[i] = turn
  }
  return seen
}
function map(p: Position, info: Intel, seen: Set<number>): Position {
  return {
    ...p,
    board: p.board.map((v, i) => (seen.has(i) ? v : 0)),
    castle: p.castle & (p.turn === 'white' ? 3 : 12),
    ep: info.ep,
    quiet: 0,
  }
}
function selectMove(
  view: Position,
  info: Intel,
  seen: Set<number>,
  rng: () => number,
  ply: number,
): Move | null {
  const c = sign(view.turn)
  const orient = (s: number) => (c > 0 ? s : s ^ 56)
  const key = (m: Move) => orient(m.from) * 1024 + orient(m.to) * 8 + (m.promotion ?? 0)
  const choices = pseudo(view, false).sort((a, b) => key(a) - key(b))
  let best = -Infinity,
    choice: Move | null = null
  for (const move of choices) {
    const k = Math.abs(view.board[move.from]),
      victim = Math.abs(view.board[move.to])
    const gain = values[victim] * 12 + (move.promotion ? 45 : 0)
    const advancement = (rank(move.to) - rank(move.from)) * c
    const destination = play(view, move),
      pressure = reach(destination.board, move.to)
    let score =
      gain +
      advancement * 0.8 +
      (7 - Math.abs(3.5 - file(move.to)) - Math.abs(3.5 - rank(move.to))) * 0.8 +
      rng() * 6
    const remembered = info.memory.findIndex((v) => v === -c * King)
    if (remembered >= 0)
      score +=
        Math.max(
          0,
          7 -
            Math.max(Math.abs(file(move.to) - file(remembered)), Math.abs(rank(move.to) - rank(remembered))),
        ) * 0.65
    score +=
      pressure.reduce((sum, i) => sum + (seen.has(i) ? 0 : Math.min(1, (ply - info.time[i]) / 6)), 0) * 0.45
    if (k === King) score -= 4
    if (pressure.some((i) => destination.board[i] === -c * King)) score += 8
    if (score > best) {
      best = score
      choice = move
    }
  }
  return choice
}
function scoutTarget(info: Intel, seen: Set<number>, side: Side, ply: number, rng: () => number) {
  const c = sign(side)
  let best = 0,
    target = -1
  for (let j = 0; j < 64; j++) {
    const i = c > 0 ? j : j ^ 56
    const value =
      regions[i].reduce(
        (sum, s) =>
          sum +
          (seen.has(s)
            ? 0
            : Math.min(1, (ply - info.time[s]) / 5) *
              (1 + (info.memory[s] * c < 0 ? Math.min(4, values[Math.abs(info.memory[s])]) : 0))),
        0,
      ) +
      rng() * 0.4
    if (value > best) {
      best = value
      target = i
    }
  }
  return best >= 6 ? target : -1
}
function trial(rules: Rules, seed: number, flip: number) {
  let p = initialPosition()
  const intel = {} as Record<Side, Intel>
  const rng = [seeded(seed * 311 + 19), seeded(seed * 113 + 51)]
  for (const side of sides)
    intel[side] = {
      memory: p.board.slice(),
      time: Array(64).fill(0),
      lastScan: -20,
      charge: rules.start,
      progress: 0,
      scout: -1,
      ep: -1,
    }
  let scans = 0,
    changed = 0,
    winner: Side | 'draw' = 'draw',
    turns = 0
  for (let ply = 0; ply < 240; ply++) {
    turns++
    const side = p.turn,
      enemy = opposite(side),
      me = intel[side],
      other = intel[enemy],
      seat = (side === 'white' ? 0 : 1) ^ flip,
      rand = rng[seat]
    const before = observe(p, enemy, other, ply),
      visible = observe(p, side, me, ply)
    const decisionSeed = Math.floor(rand() * 0xffffffff)
    let v = map(p, me, visible),
      move = selectMove(v, me, visible, seeded(decisionSeed), ply)
    const clearKing = move && Math.abs(v.board[move.to]) === King
    const center =
      me.charge > 0 && !clearKing && ply > 3 && ply - me.lastScan >= (seat ? 6 : 8)
        ? scoutTarget(me, visible, side, ply, rand)
        : -1
    let didMove = false,
      actualDouble = false,
      source = -1,
      landing = -1
    if (center >= 0) {
      me.scout = center
      me.lastScan = ply
      me.charge--
      scans++
      const expanded = observe(p, side, me, ply)
      v = map(p, me, expanded)
      if (rules.free) {
        const newMove = selectMove(v, me, expanded, seeded(decisionSeed), ply)
        if (newMove && move && (newMove.from !== move.from || newMove.to !== move.to)) changed++
        move = newMove
      } else move = null
    } else if (!move && me.charge === 0) {
      break
    }
    if (move) {
      const kind = Math.abs(p.board[move.from]),
        original = move.from
      let target = move.to
      if (kind === Pawn && file(original) === file(target)) {
        if (p.board[original + 8 * sign(side)]) target = original
        if (target !== original && p.board[target]) target -= 8 * sign(side)
      }
      if (target !== original) {
        didMove = true
        source = original
        landing = target
        actualDouble = kind === Pawn && Math.abs(target - original) === 16
        if (Math.abs(p.board[target]) === King) {
          winner = side
          break
        }
        p = play(p, {
          ...move,
          to: target,
          promotion: rank(target) === 0 || rank(target) === 7 ? move.promotion : undefined,
        })
      }
    }
    if (!didMove) p = { ...p, turn: enemy, ep: -1 }
    if (center < 0 && didMove && rules.recharge && me.charge < 2 && ++me.progress >= rules.recharge) {
      me.progress = 0
      me.charge++
    }
    observe(p, side, me, ply + 1)
    const after = observe(p, enemy, other, ply + 1)
    other.ep = actualDouble && before.has(source) && after.has(landing) ? p.ep : -1
    other.scout = -1
    me.ep = -1
  }
  return { winner, turns, scans, changed }
}
const pairs = Number(process.argv[2] ?? 48)
for (const [profile, rules] of Object.entries({
  original: { free: false, recharge: 0, start: 2 },
  renewTurn: { free: false, recharge: 4, start: 2 },
  recon4: { free: true, recharge: 4, start: 2 },
  recon6: { free: true, recharge: 6, start: 2 },
})) {
  const total = { white: 0, black: 0, draw: 0, scans: 0, changed: 0, turns: 0 }
  for (let i = 1; i <= pairs; i++)
    for (let f = 0; f < 2; f++) {
      const game = trial(rules, i, f)
      total[game.winner]++
      total.scans += game.scans
      total.turns += game.turns
      total.changed += game.changed
    }
  console.log(JSON.stringify({ profile, pairs, ...total }))
}
