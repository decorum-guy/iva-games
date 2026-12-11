import { King, Knight, Pawn, Rook, checked, notation, square } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { search, type Strategy } from '../src/core/engine'
import { apply, create, diagram, full, moves, office, ready, sideways, valid, type State, type Features } from '../src/core/rules'

const holdout = process.env.FMS_HOLDOUT === '1'
const openings = holdout ? [
  'c2c4 c7c5', 'f2f4 f7f5', 'e2e3 e7e6 f1e2 f8e7', 'd2d3 d7d6 c1d2 c8d7',
  'b1a3 b8a6 g1h3 g8h6', 'g2g3 g7g6 f1g2 f8g7 g1f3 g8f6',
  'd2d3 d7d6 c1e3 c8e6 f2f4 f7f5 b1a3 b8a6', 'e2e3 e7e6 f1d3 f8d6 c2c4 c7c5 g1h3 g8h6',
] : [
  '', 'e2e4 e7e5', 'd2d4 d7d5', 'g1f3 g8f6 b1c3 b8c6',
  'e2e3 e7e6 f1d3 f8d6 c2c4 c7c5', 'd2d3 d7d6 c1e3 c8e6 f2f4 f7f5',
  'b2b3 b7b6 c1b2 c8b7', 'g2g3 g7g6 f1g2 f8g7',
]
const pairings: [Strategy, Strategy][] = [
  ['balanced','balanced'], ['director','balanced'], ['classic','director'], ['balanced','classic'],
]
const budget = (sponsor: boolean, nodes = 360, pairs = holdout ? 48 : 56, swap = true, queue = true) =>
  ({ swap, queue, sponsor, nodes, pairs })
export const plan = {
  series: { base: budget(false,360,holdout ? 0 : 40,false,false), swap: budget(false,360,holdout ? 0 : 40,true,false),
    queue: budget(false,360,holdout ? 0 : 40,false,true), standard: budget(false), sponsor: budget(true),
    standardDeep: budget(false,1000), sponsorDeep: budget(true,1000) },
  seed: holdout ? 715813 : 493011, maxDepth: 4, limit: 420, openings, pairings,
}
type Series = keyof typeof plan.series
export function describeStart(series: Series, pair: number) {
  return { series, pair, prefix: openings[pair % openings.length], strategies: pairings[Math.floor(pair / openings.length) % pairings.length] }
}
type Counts = Record<string, number>
function add(row: Counts, key: string, value = 1) {
  if (value) row[key] = (row[key] ?? 0) + value
}
function start(prefix: string, rules: Features) {
  let s = create(undefined, {profile: rules.sponsor ? "sponsor" : "standard"})
  for (const token of prefix.split(' ').filter(Boolean)) {
    const move = moves(s,rules).find(m => notation(m) === token)
    if (!move) throw Error(token)
    s = apply(s, { kind:'move',move }, s.position.turn, rules)
  }
  return s
}
export function playGame(series: Series, pair: number, leg: number) {
  const { prefix, strategies } = describeStart(series,pair)
  const rules = plan.series[series]
  const counts: Counts = {}, depths: Counts = {}
  let s = start(prefix,rules), nodes = 0
  const tape = []
  while (!s.end && s.ply < plan.limit) {
    const index = s.position.turn === 'white' ? leg : 1 - leg
    const seed = plan.seed + pair * 83 + index * 41 + Math.floor(s.ply / 2) * 461
    const {action, diagnostics} = search(s, { maxDepth: plan.maxDepth, maxNodes: rules.nodes, maxTimeMs: 2000, temperature: 30 },
      seed, strategies[index], { now: () => 0 }, rules)
    if (!action) throw Error('missing bot action')
    const choices = moves(s,rules)
    if (choices.some(m => sideways(s.position,m) && s.position.board[m.to])) add(counts,'canSwap')
    if (choices.some(m => sideways(s.position,m) && !s.position.board[m.to])) add(counts,'canStep')
    if (s.queue !== null) {
      add(counts,'queueOpened')
      if (choices.some(m => m.to === s.queue && s.files[m.from] &&
        apply(s,{kind:'move',move:m},s.position.turn,rules).history.at(-1)?.instant)) add(counts,'canInherit')
    }
    const next = apply(s, { kind:'move',move:action }, s.position.turn,rules)
    if (next === s) throw Error('illegal bot move')
    const e = next.history.at(-1)!
    if (e.transfer) {
      add(counts,e.transfer)
      if (e.filed.length) add(counts,e.transfer + 'Filing')
      if (checked(next.position)) add(counts,e.transfer + 'Check')
    }
    for (const at of e.filed) add(counts,'by.' + office(next,at,e.side,rules))
    if (e.issued) add(counts,'permit')
    if (e.instant) add(counts,'inherited')
    add(counts,'filings',e.filed.length)
    add(counts,'signed',e.signed.length)
    add(counts,'blocked',e.blocked.length)
    nodes += diagnostics.nodes
    add(depths,String(diagnostics.depth))
    tape.push({move:action, seed, depth:diagnostics.depth, nodes:diagnostics.nodes})
    s = next
  }
  let replay = start(prefix,rules)
  for (const {move} of tape) replay = apply(replay, {kind:'move',move}, replay.position.turn,rules)
  if (JSON.stringify(s) !== JSON.stringify(replay) || (rules.swap && rules.queue && !valid(s))) throw Error('Replay mismatch')
  for (const name of Object.keys(counts)) counts['games.' + name] = 1
  return { series, pair, leg, prefix, whitePolicy:strategies[leg], blackPolicy:strategies[1-leg], plies:s.ply,
    outcome:s.end?.winner ?? (s.end ? 'draw' : 'limit'), reason:s.end?.reason ?? 'limit', tape, nodes, counts, depths, replayed:true }
}
export function pairedControls() {
  const sq = square
  return (['white','black'] as Side[]).map(side => {
    const flip = side === 'white' ? 0 : 56
    const at = (coord: string) => sq(coord) ^ flip
    const p = diagram({a1:King, h8:-King, e5:Pawn, f5:Knight, f1:Rook, e4:Pawn, h5:-Rook})
    if (flip) p.board = p.board.map((_,i) => -p.board[i^56])
    p.turn = side
    let s = create(p,{ files:{ [at('e5')]:1, [at('e4')]:1 } })
    for (const from of ['e5','h5','e4']) {
      const next = apply(s,{kind:'move',move:{from:at(from),to:at('f5')}},s.position.turn,full)
      if (next === s) throw Error('illegal probe')
      s = next
    }
    if (!s.history[2].instant || ready(s,at('f5'),side)) throw Error('queue mismatch')
    return {side,history:s.history}
  })
}
export function variantReport(games: ReturnType<typeof playGame>[]) {
  return Object.keys(plan.series).map(series => {
    const group = games.filter(g => g.series === series)
    const sorted = group.map(g => g.plies).sort((a,b) => a-b)
    const baseline = games.filter(g => g.series === (series.endsWith('Deep') ? 'standardDeep' :
      series === 'standard' || series === 'sponsor' ? 'standard' : 'base'))
    const changes = group.filter((g,i) => g.tape.map(e => notation(e.move)).join() !== baseline[i].tape.map(e => notation(e.move)).join())
    return {series, median:sorted[Math.floor(sorted.length/2)], changedGames:changes.length,
      changedResult:changes.filter(g => g.outcome !== baseline[g.pair*2+g.leg].outcome).length}
  })
}
