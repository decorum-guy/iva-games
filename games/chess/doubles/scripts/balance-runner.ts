import { Bishop, King, Knight, Pawn, Queen, Rook, attacked, checked, file, initialPosition, name, notation, opposite, rank, square, play as ordinary } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { apply, create, moves, play, positionFrom, preview, pseudoMoves, startPosition } from '../src/core/rules.ts'
import type { Position, State } from '../src/core/rules.ts'
import { searchDoubles } from '../src/core/engine.ts'

const stakes = ['queen-pawn', 'rook-pawn', 'queen-knight'] as const
const policies = ['balanced', 'activity'] as const
export const plan = {
  series: {
    main: { pairs: 96, nodes: 128, mirrored: false }, deep: { pairs: 16, nodes: 512, mirrored: false },
    mirror: { pairs: 96, nodes: 128, mirrored: true }, deepMirror: { pairs: 16, nodes: 512, mirrored: true },
  }, stakes, policies, level: 4, limit: 200, maxDepth: 4, seed: 126211, drawSeed: 712121,
}
type Series = keyof typeof plan.series
type Counts = Record<string, number>
type Policy = (typeof policies)[number]
const price = [0, 1, 3, 3, 5, 9, 0]
const tick = (counts: Counts, key: string, value = 1) => { counts[key] = (counts[key] ?? 0) + value }
const centre = (at: number) => file(at) >= 2 && file(at) <= 5
const zone = (at: number) => centre(at) ? 'centre' : 'flank'
function turnSeed(seed: number, turn: number) {
  let bits = (seed + Math.imul(turn, 0x9e3779b9)) >>> 0
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b)
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35)
  return (bits ^ (bits >>> 16)) >>> 0
}
function mirrored(pos: Position): Position {
  const castle = ((pos.castle & 3) << 2) | ((pos.castle & 12) >> 2)
  const board = pos.board.map((_, at) => -pos.board[at ^ 56])
  return { ...pos, board, castle, ep: pos.ep < 0 ? -1 : pos.ep ^ 56,
    pairs: pos.pairs.map(pair => ({ id: pair.id, white: pair.black ^ 56, black: pair.white ^ 56 })) }
}

function prepaid(square: number, state: State) {
  return state.position.pairs.find(p => p.white === square || p.black === square)
}

function ordinaryProfits(pos: Position, move: Move, taken: number) {
  // Simple disclosed baseline: a more valuable victim, or an undefended one
  // on the ordinary post-capture board. Compute safety before partner removal.
  const mover = Math.abs(pos.board[move.from])
  return price[Math.abs(taken)] > (mover === King ? Infinity : price[mover])
    || !attacked(ordinary(pos, move).board, move.to, opposite(pos.turn))
}

function observe(state: State, move: Move, legal: Move[], after: State, counts: Counts, policy: Policy,
  initial: Position, first: { any: boolean, stake: boolean }) {
  const pos = state.position, choice = notation(move), chosen = preview(pos, move)
  for (const pair of pos.pairs) {
    const owner = opposite(pos.turn), victim = pair[owner], payment = pair[pos.turn]
    if (Math.abs(pos.board[victim]) !== Pawn || price[Math.abs(pos.board[payment])] < 5) continue
    const initialPair = initial.pairs.find(p => p.id === pair.id)!
    if (Math.abs(initial.board[initialPair[owner]]) !== Pawn || price[Math.abs(initial.board[initialPair[pos.turn]])] < 5) continue
    const group = zone(initialPair[owner])
    const across = owner === 'white' ? rank(victim) >= 4 : rank(victim) <= 3
    if (across) tick(counts, 'insuredPawnAdvancedTurns.' + group)
    if (!legal.some(m => preview(pos, m).victim?.at === victim)) continue
    tick(counts, 'insuredPawnExposed.' + group)
    if (chosen.victim?.at === victim) tick(counts, 'insuredPawnChosen.' + group)
  }
  const profitable = new Set<string>(), poisoned = new Set<string>()
  for (const option of legal) {
    const { victim, twin } = preview(pos, option)
    if (!victim || !twin || !ordinaryProfits(pos, option, victim.piece)) continue
    profitable.add(notation(option))
    if (price[Math.abs(victim.piece)] < price[Math.abs(twin.piece)]) poisoned.add(notation(option))
  }
  for (const [label, choices] of [['ordinaryProfit', profitable], ['poisoned', poisoned]] as const) {
    if (!choices.size) continue
    tick(counts, label + '.turns')
    tick(counts, label + '.' + policy + '.turns')
    if (!choices.has(choice)) {
      tick(counts, label + '.declines')
      tick(counts, label + '.' + policy + '.declines')
    }
  }
  // These moves survive the ordinary king-safety test but fail when a screen
  // falls with its partner. Count a promotion family only once per trajectory.
  const exposed = new Set<string>()
  for (const option of pseudoMoves(pos)) {
    if (!preview(pos, option).twin) continue
    if (!checked(ordinary(pos, option), pos.turn) && checked(play(pos, option), pos.turn)) {
      exposed.add(option.from + '-' + option.to)
    }
  }
  tick(counts, 'selfCheck.options', exposed.size)
  if (exposed.size) tick(counts, 'selfCheck.turns')
  if (!chosen.victim || !chosen.twin) return
  const pair = prepaid(chosen.victim.at, state)!
  const start = initial.pairs.find(p => p.id === pair.id)!
  const actor = pos.turn, victimSide = opposite(actor)
  const ownPrice = price[Math.abs(chosen.twin.piece)], targetPrice = price[Math.abs(chosen.victim.piece)]
  tick(counts, 'linkedCaptures')
  tick(counts, 'paid.' + ownPrice)
  tick(counts, 'paidTotal', ownPrice)
  tick(counts, 'paidNet', targetPrice - ownPrice)
  if (chosen.mutual) tick(counts, 'mutual')
  if (!first.any) { tick(counts, 'first.' + actor); first.any = true }
  if (checked(after.position) && !checked(ordinary(pos, move))) tick(counts, 'discoveredChecks')
  if (Math.abs(chosen.victim.piece) === Pawn) tick(counts, 'victimPawn.' + zone(start[victimSide]))
  const whiteCost = price[Math.abs(initial.board[start.white])], blackCost = price[Math.abs(initial.board[start.black])]
  if (whiteCost === blackCost) return
  if (!first.stake) {
    tick(counts, 'firstStake.' + actor)
    tick(counts, 'firstStake.' + (targetPrice > ownPrice ? 'expensiveVictim' : 'cheapVictim'))
    first.stake = true
  }
  const cheaper: Side = whiteCost < blackCost ? 'white' : 'black'
  if (Math.abs(initial.board[start[cheaper]]) === Pawn) {
    const flank = zone(start[cheaper])
    tick(counts, 'insuredPawnBroken.' + flank)
    tick(counts, 'insuredPawnPly.' + flank, after.ply)
    if (victimSide === cheaper) tick(counts, 'insuredPawnTaken.' + flank)
  }
}

function validateStart(pos: Position, stake: typeof stakes[number]) {
  const board = pos.board, pairs = pos.pairs
  const types = pairs.map(p => [board[p.white], -board[p.black]])
  const heavy = stake === 'rook-pawn' ? Rook : Queen, cheap = stake === 'queen-knight' ? Knight : Pawn
  const equal = types.filter(([w, b]) => price[w] === price[b])
  if (pairs.length !== 6 || new Set(pairs.flatMap(p => [p.white, p.black])).size !== 12
    || equal.length !== 4 || equal.filter(([w]) => w === Pawn).length > 2
    || !types.some(([w, b]) => w === cheap && b === heavy) || !types.some(([w, b]) => w === heavy && b === cheap)) {
    throw Error('Invalid stratified deal')
  }
}

export function describeStart(series: Series, pair: number) {
  const stake = stakes[pair % 3], drawSeed = plan.drawSeed + pair
  const base = startPosition(drawSeed, stake)
  const position = plan.series[series].mirrored ? mirrored(base) : base
  validateStart(position, stake)
  const pairs = position.pairs.map(p => ({id: p.id, white: name(p.white), black: name(p.black)}))
  return { series, pair, stake, drawSeed, pairs }
}

function decide(state: State, series: Series, leg: number, seeds: number[]) {
  const seat = Number(state.position.turn === 'black') ^ leg, batch = plan.series[series]
  const result = searchDoubles(state, plan.level, {
    seed: turnSeed(seeds[seat], Math.floor(state.ply / 2) + 1), policy: policies[seat],
    maxDepth: plan.maxDepth, nodeLimit: batch.nodes, timeLimitMs: Infinity, now: () => 0,
  })
  if (!result.action || result.diagnostics.stopReason === 'deadline' || result.diagnostics.nodes > batch.nodes) {
    throw Error('Invalid search result')
  }
  return { move: result.action, nodes: result.diagnostics.nodes, depth: result.diagnostics.depth }
}

export function playGame(series: Series, pair: number, leg: number) {
  const batch = plan.series[series], stake = stakes[pair % 3], drawSeed = plan.drawSeed + pair
  const original = startPosition(drawSeed, stake)
  const position = batch.mirrored ? mirrored(original) : original
  validateStart(position, stake)
  const seeds = [plan.seed + pair * 2, plan.seed + pair * 2 + 1]
  function seat(turn: Side) { return Number(turn === 'black') ^ leg }
  let state = create(position)
  const tape: { move: Move, nodes: number, depth: number }[] = []
  while (!state.end && state.ply < plan.limit) {
    const turn = decide(state, series, leg, seeds)
    tape.push(turn)
    state = apply(state, { kind: 'move', move: turn.move })
  }
  const counts: Counts = {}, depths: Counts = {}, first = { any: false, stake: false }
  let nodes = 0, replay = create(position)
  for (const { move, depth, nodes: used } of tape) {
    const legal = moves(replay)
    if (replay.end || !legal.some(m => notation(m) === notation(move))) throw Error('Invalid replay')
    const after = apply(replay, { kind: 'move', move })
    observe(replay, move, legal, after, counts, policies[seat(replay.position.turn)], position, first)
    nodes += used
    tick(depths, String(depth))
    replay = after
  }
  if (JSON.stringify(state) !== JSON.stringify(replay)) throw Error('Replay diverged')
  const pairs = position.pairs.map(p => ({ id:p.id, white: name(p.white), black: name(p.black) }))
  const formations: string[] = []
  for (const side of ['white', 'black'] as const) {
    const p = position.pairs.find(p => price[Math.abs(position.board[p[side]])] < price[Math.abs(position.board[p[opposite(side)]])])!
    formations.push(zone(p[side]))
    if (Math.abs(position.board[p[side]]) === Pawn) tick(counts, 'insuredPawnDealt.' + zone(p[side]))
  }
  return { series, pair, leg, drawSeed, stake, pairs, formations: formations.join('/'), seeds,
    whitePolicy: policies[leg], plies: state.ply, outcome: state.end?.winner ?? (state.end ? 'draw' : 'limit'),
    reason: state.end?.reason ?? 'limit', counts, depths, nodes, tape, replayed: true }
}
type Game = ReturnType<typeof playGame>
// Extend only games interrupted by the protocol; leave their primary tally untouched.
export function extendStop(game: Game) {
  const pos: Position = { ...initialPosition(), pairs: game.pairs.map(p => ({id:p.id, white:square(p.white), black:square(p.black)})) }
  let state = create(pos)
  for (const turn of game.tape) state = apply(state, {kind:'move',move:turn.move})
  const tail = []
  while (!state.end && state.ply < 400) {
    const turn = decide(state, game.series, game.leg, game.seeds)
    tail.push(turn)
    state = apply(state, {kind:'move',move:turn.move})
  }
  let replay = create(pos)
  for (const {move} of [...game.tape,...tail]) {
    if (!moves(replay).some(option => notation(option) === notation(move))) throw Error('Illegal extended replay')
    replay = apply(replay, {kind:'move',move})
  }
  if (JSON.stringify(state) !== JSON.stringify(replay)) throw Error('Extended replay diverged')
  return {series:game.series, pair:game.pair, leg:game.leg, plies:state.ply, tail, replayed:true,
    outcome:state.end?.winner ?? (state.end ? 'draw' : 'limit'), reason:state.end?.reason ?? 'limit'}
}

function summarize(games: Game[]) {
  const results: Counts = {}, counts: Counts = {}, formations: Record<string, Counts> = {}
  for (const game of games) {
    tick(results, game.outcome)
    for (const [key, val] of Object.entries(game.counts)) tick(counts, key, val)
    const tally = formations[game.formations] ??= {}
    tick(tally, game.outcome)
  }
  return { games: games.length, deals: new Set(games.map(g => JSON.stringify(g.pairs))).size, results, counts, formations }
}

export function variantReport(games: Game[]) {
  const splits = Object.fromEntries(Object.keys(plan.series).map(series => [series, Object.fromEntries(stakes.map(
    stake => [stake, summarize(games.filter(g => g.series === series && g.stake === stake))]))]))
  const matched = Object.fromEntries(['main','deep','mirror','deepMirror'].map(series => [series, summarize(games.filter(g => g.series === series && g.pair < 16))]))
  const mirrorAgreement: Record<string, Counts> = {}
  for (const [original, reflected] of [['main','mirror'],['deep','deepMirror']]) {
    const totals: Counts = {}, controls = new Map(
      games.filter(g => g.series === reflected).map(g => [g.pair + '/' + g.leg, g]),
    )
    for (const game of games.filter(g => g.series === original)) {
      const match = controls.get(game.pair + '/' + (1 - game.leg))!
      if (game.outcome === 'limit' || match.outcome === 'limit') { tick(totals, 'censored'); continue }
      const transferred = match.outcome === 'draw' ? 'draw' : (match.outcome === 'white' ? 'black' : 'white')
      tick(totals, game.outcome === transferred ? 'same' : 'different')
      tick(totals, 'original.' + game.outcome)
      tick(totals, 'transferred.' + transferred)
    }
    mirrorAgreement[original] = totals
  }
  return { splits, matched, mirrorAgreement }
}

export function pairedControls() {
  const cases = [
    { id: 'flank-insurance', setup: positionFrom({ g1:King, d1:Queen, a4:Pawn, e8:-King, h5:-Queen, c6:-Bishop, a6:-Pawn },
      'black', 0, [['a4','h5'],['d1','a6']]), target: 'c6a4' },
    { id: 'central-insurance', setup: positionFrom({ g1:King, d1:Queen, d4:Pawn, e8:-King, h5:-Queen, b6:-Bishop, a6:-Pawn },
      'black', 0, [['d4','h5'],['d1','a6']]), target: 'b6d4' },
    { id: 'flank-passed-pawn', setup: positionFrom({ e3:King, b7:Pawn, f8:-King, c8:-Bishop, g8:-Queen },
      'black', 0, [['b7','g8']]), target: 'c8b7' },
    { id: 'central-pawn-check', setup: positionFrom({ e5:King, e6:Pawn, f7:-King, d7:-Bishop, a6:-Queen },
      'black', 0, [['e6','a6']]), target: 'a6e6' },
    { id: 'open-rook-mate', setup: positionFrom({ g1:King, e1:Rook, e3:Bishop, c3:Knight, e8:-King,
      d5:-Knight, d7:-Pawn, f7:-Pawn, d8:-Rook, f8:-Rook }, 'white', 0, [['e3','d5']]), target:'c3d5' },
    { id: 'own-king-exposed', setup: positionFrom({ e1:King, e2:Rook, c3:Knight, a8:-King, e8:-Rook, d5:-Pawn },
      'white', 0, [['e2','d5']]), target:'c3d5' },
  ]
  const rows = []
  for (const study of cases) for (const mirror of [false,true]) for (const linked of [true,false]) {
    const pos = mirror ? { ...mirrored(study.setup), turn:opposite(study.setup.turn) } : study.setup
    const state = create(linked ? pos : { ...pos, pairs: [] })
    const target = mirror ? study.target.replace(/[1-8]/g, r => String(9 - Number(r))) : study.target
    const option = moves(state).find(m => notation(m) === target)
    for (const policy of policies) for (const budget of [plan.series.main.nodes,plan.series.deep.nodes]) {
      const result = searchDoubles(state, plan.level, { policy, seed: plan.seed, maxDepth:plan.maxDepth,
        timeLimitMs:Infinity, now:() => 0, nodeLimit:budget })
      if (!result.action) throw Error('Missing tactical action')
      rows.push({ study:study.id, mirror, linked, target, targetLegal:!!option,
        targetMates:option ? apply(state, {kind:'move',move:option}).end?.reason === 'checkmate' : false,
        actual:notation(result.action), pickedTarget:notation(result.action) === target,
        pickedVictim:notation(result.action).slice(2, 4) === target.slice(2, 4), depth:result.diagnostics.depth, policy, budget })
    }
  }
  return rows
}
