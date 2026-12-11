import { Bishop, Knight, Pawn, Rook, file, name, opposite, rank, reach, sign, square } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { Envoy, apply, create, envoySquare, gates, moves, positionKey } from '../src/core/rules'
import type { Position, State } from '../src/core/rules'

export const sides = ['white', 'black'] as const
const kinds = { [Pawn]: 'pawn', [Knight]: 'knight', [Bishop]: 'bishop', [Rook]: 'rook', [Envoy]: 'envoy' }

export type Trace = {
  series: 'deeper' | 'deeperRace'
  pair: number
  leg: number
  prefix: string
  opening: string
  reason: string
  outcome: 'white' | 'black' | 'draw' | 'limit'
  tape: { move: Move }[]
}

export function distance(a: number, b: number) {
  return Math.max(Math.abs(file(a) - file(b)), Math.abs(rank(a) - rank(b)))
}
export function attackers(position: Position, at: number, by: Side) {
  const attackers: number[] = []
  for (const [from, piece] of position.board.entries()) {
    if (piece * sign(by) > 0 && Math.abs(piece) !== Envoy && reach(position.board, from).includes(at)) {
      attackers.push(from)
    }
  }
  return attackers
}
export function describePiece(position: Position, at: number) {
  const piece = position.board[at]
  return (piece > 0 ? 'w' : 'b') + ':' + kinds[Math.abs(piece) as keyof typeof kinds] + ':' + name(at)
}

function next(state: State, move: Move) {
  const advanced = apply(state, { kind: 'move', move }, state.position.turn)
  if (advanced === state) throw Error('Rejected recorded move: ' + name(move.from) + name(move.to))
  return advanced
}

export function opening(prefix: string) {
  let state = create()
  for (const move of prefix.split(' ').filter(Boolean)) {
    state = next(state, { from: square(move.slice(0, 2)), to: square(move.slice(2, 4)) })
  }
  return state
}

export function frames(trace: Trace) {
  const positions = [opening(trace.prefix)]
  for (const { move } of trace.tape) positions.push(next(positions.at(-1)!, move))
  return positions
}
function exitInfo(state: State, side: Side) {
  const at = envoySquare(state.position, side)
  return gates[side].includes(at) ? { at, threats: attackers(state.position, at, opposite(side)) } : null
}

function quietFinish(trace: Trace) {
  const positions = frames(trace)
  const finish = positions.at(-1)!
  if (finish.end?.reason !== 'quiet' || finish.position.quiet !== 100) throw Error('Wrong quiet sample')
  const quiet = positions.slice(-101)
  const counts = {
    coveredAtLeastOne: 0, coveredBoth: 0, coveredAtOwnTurn: 0, coveredBySingleAtOwnTurn: 0,
    coveredByDistantSingleAtOwnTurn: 0, bothExitsSealedAtOwnTurn: 0, envoyMoves: 0, jumps: 0,
  }
  const coverByPiece: Record<string, number> = {}
  let longestWait = 0
  let streak = 0
  const repeats = new Map<string, number>()
  let mostBoardRepeats = 0
  let exactMax = 0
  let sample: { ply: number; pieces: string[]; gates: string[]; moves: string[] } | null = null
  for (const [index, before] of quiet.slice(0, -1).entries()) {
    const { position } = before
    const [white, black] = sides.map(side => exitInfo(before, side))
    const covered = [white, black].filter(info => info && info.threats.length > 0).length
    if (covered) { counts.coveredAtLeastOne++; streak++; longestWait = Math.max(longestWait, streak) }
    else streak = 0
    if (covered === 2) counts.coveredBoth++
    const turn = position.turn
    const onTurn = turn === 'white' ? white : black
    if (onTurn?.threats.length) {
      counts.coveredAtOwnTurn++
      if (onTurn.threats.length === 1) {
        counts.coveredBySingleAtOwnTurn++
        const at = onTurn.threats[0]
        if (distance(at, onTurn.at) > 2) counts.coveredByDistantSingleAtOwnTurn++
        const kind = describePiece(position, at).split(':')[1]
        coverByPiece[kind] = (coverByPiece[kind] ?? 0) + 1
      }
    }
    if (gates[turn].every(at => (position.board[at] !== 0 && position.board[at] !== sign(turn) * Envoy)
        || attackers(position, at, opposite(turn)).length)) counts.bothExitsSealedAtOwnTurn++
    const fullKey = positionKey(before)
    const boardKey = fullKey.split('/').slice(0, 3).join('/')
    const repeatsHere = (repeats.get(boardKey) ?? 0) + 1
    repeats.set(boardKey, repeatsHere)
    mostBoardRepeats = Math.max(mostBoardRepeats, repeatsHere)
    exactMax = Math.max(exactMax, before.repetition[fullKey] ?? 0)
    const entry = quiet[index + 1].history.at(-1)!
    if (Math.abs(entry.piece) === Envoy) counts.envoyMoves++
    if (entry.pass) counts.jumps++
    if (covered === 2 && !sample) {
      sample = {
        ply: before.ply,
        pieces: position.board.flatMap((piece, at) => piece ? [describePiece(position, at)] : []),
        gates: [white!, black!].map(info => name(info.at) + ' checked by ' + info.threats.map(at => describePiece(position, at)).join(' ')),
        moves: quiet.slice(index + 1, index + 9).map(after => {
          const { from, to } = after.history.at(-1)!.move
          return name(from) + name(to)
        }),
      }
    }
  }
  return {
    id: [trace.series, trace.pair, trace.leg].join('-'), finish: finish.ply, counts, coverByPiece, longestWait,
    mostBoardRepeats, exactMax, passes: finish.passes, sample,
  }
}

export function diagnose(traces: Trace[]) {
  const draws = traces.filter(trace => trace.reason === 'quiet')
  const reports = draws.map(quietFinish)
  const counts: Record<string, number> = {}
  const coverByPiece: Record<string, number> = {}
  const add = (target: Record<string, number>, source: Record<string, number>) => {
    for (const [key, count] of Object.entries(source)) target[key] = (target[key] ?? 0) + count
  }
  for (const report of reports) {
    add(counts, report.counts)
    add(coverByPiece, report.coverByPiece)
  }
  return {
    games: traces.length, quietDraws: reports.length, quietPlies: 100 * reports.length,
    counts, coverByPiece,
    drawsWithAParkedEnvoyEveryPly: reports.filter(report => report.longestWait === 100).length,
    drawsWithSameBoardAtLeast3Times: reports.filter(report => report.mostBoardRepeats >= 3).length,
    reports,
  }
}

/** Fixed card of genuinely stalled positions. Sample equally across short and long opening tapes. */
export function stalledPositions(traces: Trace[], perSeries: number) {
  return (['deeper', 'deeperRace'] as const).flatMap(series => {
    const quiet = traces.filter(trace => trace.series === series && trace.reason === 'quiet')
    const oldest = [...quiet].sort((a, b) => a.pair - b.pair || a.leg - b.leg)
    const choose = oldest.filter(trace => {
      const probe = frames(trace).at(-61)!
      return sides.some(side => exitInfo(probe, side)?.threats.length) &&
        moves(probe).some(move => Math.abs(probe.position.board[move.from]) === Envoy)
    })
    return Array.from({ length: Math.min(perSeries, choose.length) }, (_, index) => {
      const trace = choose[Math.floor(index * choose.length / perSeries)]
      return { id: [trace.series, trace.pair, trace.leg].join('-'), trace, state: frames(trace).at(-61)! }
    })
  })
}
