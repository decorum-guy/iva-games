import { Bishop, King, Knight, Pawn, Queen, Rook, notation, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Position, Side } from '@chess-2/engine-sdk/geometry'
import { apply, checked, create, isLight, moves, positionFrom, reach } from '../src/core/rules.ts'
import type { State } from '../src/core/rules.ts'
export { probeQueenFinishes } from './queen-probe.ts'
import { searchTwoFaced } from '../src/core/engine.ts'

export const plan = {
  main: { pairs: 96, nodes: 128 },
  deep: { pairs: 16, nodes: 512 },
  maxDepth: 4, limit: 200, earlyPlies: 16, level: 4,
  seed: 126210, policies: ['balanced', 'activity'] as const,
}
export type Series = 'main' | 'deep'
export const pieces = ['empty', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
type Policy = (typeof plan.policies)[number]
type Counts = Record<string, number>
type Matrix = Record<string, Counts>
const increment = (counts: Counts, key: string, value = 1) => { counts[key] = (counts[key] ?? 0) + value }
const identity = (piece: number, at: number) => pieces[Math.abs(piece)] + '/' + (isLight(at) ? 'light' : 'dark')
function row(matrix: Matrix, key: string): Counts { return matrix[key] ??= {} }

function same(a: Move, b: Move): boolean {
  return a.from === b.from && a.to === b.to && a.promotion === b.promotion
}

// Each opportunity is one turn on which the category had at least one legal
// option. Promotions to different pieces do not inflate the denominator.
function observe(matrix: Matrix, before: State, legal: Move[], chosen: Move, after: State, policy: Policy) {
  const board = before.position.board
  const offered = new Set<string>(), captures = new Set<string>()
  for (const move of legal) {
    const key = identity(board[move.from], move.from)
    offered.add(key)
    if (board[move.to]) captures.add(key)
  }
  for (const key of offered) {
    increment(row(matrix, key), 'opportunities')
    increment(row(matrix, key), policy + 'Opportunities')
  }
  for (const key of captures) {
    increment(row(matrix, key), 'captureOpportunities')
    increment(row(matrix, key), policy + 'CaptureOpportunities')
  }
  const source = row(matrix, identity(board[chosen.from], chosen.from))
  increment(source, 'played')
  increment(source, policy + 'Played')
  if (board[chosen.to]) {
    increment(source, 'captured')
    increment(source, policy + 'Captured')
  }
  const landed = row(matrix, identity(after.position.board[chosen.to], chosen.to))
  if (isLight(chosen.from) !== isLight(chosen.to)) {
    increment(source, 'leftForm')
    increment(landed, 'enteredForm')
    if (checked(after.position)) increment(landed, 'checksOnEntry')
  }
  if (Math.abs(board[chosen.from]) === King && Math.abs(chosen.from - chosen.to) === 2) {
    const rookFrom = (chosen.from & ~7) + (chosen.to > chosen.from ? 7 : 0)
    const rookTo = (chosen.from + chosen.to) / 2
    const rook = row(matrix, identity(Rook, rookTo))
    increment(rook, 'castleArrivals')
    if (isLight(rookFrom) !== isLight(rookTo)) {
      increment(row(matrix, identity(Rook, rookFrom)), 'leftForm')
      increment(rook, 'enteredForm')
    }
  }
  if (checked(after.position)) {
    const king = after.position.board.indexOf(after.position.turn === 'white' ? King : -King)
    if (reach(after.position.board, chosen.to).includes(king)) {
      increment(landed, 'directChecks')
      if (after.end?.reason === 'checkmate') increment(landed, 'directMates')
    }
    if (after.end?.reason === 'checkmate') increment(landed, 'matingMoves')
    increment(landed, 'checkingMoves')
    if (after.ply <= plan.earlyPlies) increment(landed, 'earlyChecks')
  }
  if (chosen.promotion) increment(landed, 'promotions')
}

// Avalanche each player's independent seed and personal turn number before
// passing it to the production RNG. Adjacent pair IDs should explore different openings.
function turnSeed(base: number, turn: number) {
  let bits = (base + Math.imul(turn, 0x9e3779b9)) >>> 0
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b)
  bits = Math.imul(bits ^ (bits >>> 13), 0xc2b2ae35)
  return (bits ^ (bits >>> 16)) >>> 0
}

interface Turn { move: Move, nodes: number, depth: number, reason: string }
export function playGame(series: Series, pair: number, leg: number) {
  const seeds = [plan.seed + pair * 2, plan.seed + pair * 2 + 1]
  function seat(turn: Side) { return Number(turn === 'black') ^ leg }
  let state = create()
  const tape: Turn[] = []
  while (!state.end && state.ply < plan.limit) {
    const index = seat(state.position.turn)
    const result = searchTwoFaced(state, plan.level, {
      seed: turnSeed(seeds[index], Math.floor(state.ply / 2) + 1),
      policy: plan.policies[index], nodeLimit: plan[series].nodes,
      maxDepth: plan.maxDepth, timeLimitMs: Infinity, now: () => 0,
    })
    if (!result.action) throw Error('Bot returned no move before a rules result')
    const { nodes, depth, stopReason: reason } = result.diagnostics
    if (nodes > plan[series].nodes || reason === 'deadline') throw Error('Search exceeded the experiment budget')
    tape.push({ move: result.action, nodes, depth, reason })
    state = apply(state, { kind: 'move', move: result.action })
  }
  // Start afresh. Independently enumerate every legal action and compare the
  // entire result, including the repetition history, against live execution.
  const matrix: Matrix = {}, depths: Counts = {}, promotionOptions: Counts = {}
  let replay = create(), nodes = 0, firstCheck: number | null = null
  for (const turn of tape) {
    const legal = moves(replay)
    if (replay.end || !legal.some(action => same(action, turn.move))) throw Error('Illegal recorded move')
    const next = apply(replay, { kind: 'move', move: turn.move })
    observe(matrix, replay, legal, turn.move, next, plan.policies[seat(replay.position.turn)])
    for (const type of new Set(legal.flatMap(action => action.promotion ? [pieces[action.promotion]] : []))) {
      increment(promotionOptions, type)
    }
    if (firstCheck === null && checked(next.position)) firstCheck = next.ply
    replay = next
    nodes += turn.nodes
    increment(depths, String(turn.depth))
  }
  if (JSON.stringify(replay) !== JSON.stringify(state)) throw Error('Replay diverged')
  const outcome = state.end?.winner ?? (state.end ? 'draw' : 'limit')
  return {
    series, pair, leg, seeds, whitePolicy: plan.policies[leg], plies: tape.length,
    outcome, reason: state.end?.reason ?? 'limit', firstCheck, matrix, promotionOptions,
    depths, nodes, tape, replayed: true,
  }
}

const controls: { id: string, pieces: Record<string, number>, target: string }[] = [
  { id: 'rook-short-diagonal', pieces: { a2: King, d4: Rook, f6: -Queen, h8: -King }, target: 'd4f6' },
  { id: 'bishop-long-ray', pieces: { a1: King, e4: Bishop, b7: -Queen, h8: -King }, target: 'e4b7' },
  { id: 'knight-file', pieces: { a1: King, c3: Knight, c7: -Queen, h7: -King }, target: 'c3c7' },
  { id: 'queen-jump', pieces: { a1: King, d4: Queen, f5: -Rook, h7: -King }, target: 'd4f5' },
  { id: 'straight-pawn', pieces: { g1: King, e3: Pawn, e4: -Queen, h8: -King }, target: 'e3e4' },
]

function rotate(pos: Position): Position {
  return { ...pos, board: [...pos.board].reverse().map(piece => -piece), turn: 'black' }
}

export function pairedControls() {
  const rows = []
  for (const study of controls) {
    const initial = positionFrom(study.pieces)
    for (const mirrored of [false, true]) {
      const state = create(mirrored ? rotate(initial) : initial)
      const map = (address: string) => square(address) ^ (mirrored ? 63 : 0)
      const target = { from: map(study.target.slice(0, 2)), to: map(study.target.slice(2)) }
      if (!moves(state).some(m => same(m, target))) throw Error('Illegal tactical control ' + study.id)
      for (const policy of plan.policies) for (const nodes of [plan.main.nodes, plan.deep.nodes]) {
        const { action, diagnostics } = searchTwoFaced(state, plan.level, {
          policy, seed: plan.seed, timeLimitMs: Infinity, now: () => 0, maxDepth: plan.maxDepth, nodeLimit: nodes,
        })
        if (!action) throw Error('Missing tactical control action')
        rows.push({ study: study.id, mirrored, policy, budget: nodes,
          target: notation(target), actual: notation(action), hit: same(target, action), depth: diagnostics.depth })
      }
    }
  }
  return rows
}
