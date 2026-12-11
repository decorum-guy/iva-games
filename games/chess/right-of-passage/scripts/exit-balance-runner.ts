import { notation, opposite, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { State } from '../src/core/rules'
import { create, Envoy, moves, positionFrom } from '../src/core/rules'
import type { Strategy } from '../src/core/engine'
import { describeStart, plan } from './balance-runner'
import { frames, opening, stalledPositions } from './exit-balance-diagnosis'
import type { Trace } from './exit-balance-diagnosis'
import { asTrial, choices, evaluateChoice, playTrial, sameChoice, verifyTransition } from './exit-balance-variants'
import type { Choice, Profile } from './exit-balance-variants'
export { diagnose } from './exit-balance-diagnosis'
export { profiles } from './exit-balance-variants'

type CandidateJob = {
  profile: Profile
  id: string
  sample: 'opening' | 'stalled' | 'fresh'
  series: Trace['series']
  pair: number
  leg: number
  prefix: string
  seed: number
  nodes: number
  controls: readonly [Strategy, Strategy]
  start?: State
}
type ResultTurn = { choice: Choice; depth: number }

export function jobs(traces: Trace[], profiles: readonly Profile[]): CandidateJob[] {
  const ordinary: CandidateJob[] = traces.flatMap(trace => {
    const { series, pair, leg, prefix } = trace
    const { strategies } = describeStart(series, pair)
    return profiles.filter(profile => profile !== 'current').map(profile => ({
      profile, id: [series, pair, leg].join('-'), series, pair, leg, prefix, sample: 'opening',
      seed: plan.seed + pair * 53, nodes: plan.series[series].nodes,
      controls: [strategies[leg], strategies[1 - leg]] as const,
    }))
  })
  const rescued: CandidateJob[] = stalledPositions(traces, 4).flatMap(({ id, trace, state }, index) => {
    // The rank reflection swaps armies and the mover. One half-turn of calendar
    // phase changes as well, so both jobs still obey White's and Black's refill timing.
    const reflected = create({
      ...state.position,
      board: state.position.board.map((_, at) => -state.position.board[at ^ 56]),
      turn: opposite(state.position.turn), ep: state.position.ep < 0 ? -1 : state.position.ep ^ 56,
    }, { ply: state.ply + 1, passes: { white: state.passes.black, black: state.passes.white } })
    return [state, reflected].flatMap((start, leg) => profiles.map(profile => ({
      profile, id: id + '-' + leg, series: trace.series, pair: index, leg, prefix: '', sample: 'stalled',
      seed: 89111 + index * 487, nodes: 1536, controls: ['balanced', 'balanced'] as const, start,
    })))
  })
  return [...rescued, ...ordinary]
}

export function confirmationJobs(profiles: readonly Profile[]): CandidateJob[] {
  const starts = [
    '',
    'b2b4 b7b5 a2a4 a7a5',
    'e2e3 e7e6 f1d3 f8d6',
    'b2b3 b7b6 c1b2 c8b7 g1f3 g8f6',
    'f2f4 f7f5 e1f2 e8f7 f2g3 f7g6',
    'c2c4 c7c5 e1d1 e8d8 d1c2 d8c7',
    'e2e3 c7c5 e1e2 b8c6 e2f3 e7e6',
    'c2c4 e7e6 b1c3 e8e7 e2e3 e7f6',
  ]
  const policies = [
    ['balanced', 'balanced'], ['race', 'balanced'], ['guard', 'balanced'], ['race', 'guard'],
  ] as const satisfies readonly (readonly [Strategy, Strategy])[]
  return Array.from({ length: 16 }, (_, pair) => {
    const prefix = starts[pair % starts.length]
    const players = policies[(pair + 2 * Math.floor(pair / starts.length)) % policies.length]
    return [0, 1].flatMap(leg => profiles.map((profile): CandidateJob => ({
      profile, id: 'fresh-' + pair + '-' + leg, series: pair % starts.length < 4 ? 'deeper' : 'deeperRace',
      pair, leg, prefix, sample: 'fresh', seed: 466369 + pair * 1847, nodes: 1536,
      controls: [players[leg], players[1 - leg]] as const,
    })))
  }).flat()
}

export function play(job: CandidateJob) {
  const { profile, sample, controls, nodes, leg } = job
  const initial = asTrial(job.start ?? opening(job.prefix), profile, sample === 'stalled')
  const limit = sample === 'stalled' ? initial.ply + 160 : plan.continuationLimit
  let state = initial
  const tape: ResultTurn[] = []
  while (!state.end && state.ply < limit) {
    const side = state.position.turn === 'white' ? 0 : 1
    const seed = job.seed + 17 * (side === 0 ? leg : 1 - leg) + Math.floor(state.ply / 2) * 461
    const result = evaluateChoice(state, profile, controls[side], nodes, seed)
    if (!result.action) throw Error('No action in live position at ' + state.ply)
    tape.push({ choice: result.action, depth: result.diagnostics.depth })
    state = playTrial(state, result.action, profile)
  }

  let replay = initial
  let permitMoves = 0, jumps = 0, refills = 0
  const depths: Record<string, number> = {}
  for (const { choice, depth } of tape) {
    if (!choices(replay, profile).some(option => sameChoice(choice, option))) throw Error('Rejected recorded action ' + notation(choice))
    const after = playTrial(replay, choice, profile)
    verifyTransition(replay, after, choice)
    if (choice.priorityEntry) permitMoves++
    const last = after.history.at(-1)!
    jumps += +last.pass
    refills += +last.refill
    depths[depth] = (depths[depth] ?? 0) + 1
    replay = after
  }
  if (JSON.stringify(replay) !== JSON.stringify(state)) throw Error('Replay diverged')
  if (sample === 'opening' && profile === 'reserve' && state.ply <= 40 && state.victory === 'reserve') throw Error('Reserve opened early')
  return {
    profile, id: job.id, pair: job.pair, leg, sample, series: job.series, controls, nodes,
    startPly: initial.ply, plies: state.ply, length: state.ply - initial.ply,
    outcome: state.end?.winner ?? (state.end ? 'draw' : 'limit'),
    reason: state.end?.reason ?? 'limit', victory: state.victory, jumps, permitMoves, refills, depths, tape,
  }
}

export function controls() {
  const move = (from: string, to: string) => ({ from: square(from), to: square(to) })
  const position = positionFrom({ g7: Envoy, h6: -Rook, a8: -Envoy, a7: -Pawn })
  const mature = create(position, { ply: 20, passes: { white: 2, black: 2 } })
  let permit = asTrial(mature, 'permit')
  const enter = { ...move('g7', 'g8'), priorityEntry: true as const }
  if (!choices(permit, 'permit').some(choice => sameChoice(choice, enter))) throw Error('Eligible paid arrival was absent')
  const prior = permit
  permit = playTrial(permit, enter, 'permit')
  verifyTransition(prior, permit, enter)
  if (permit.end) throw Error('Arrival skipped defender reply')
  const covered = playTrial(permit, move('h6', 'h8'), 'permit')
  if (covered.end?.winner !== 'white' || covered.victory !== 'permit') throw Error('One attacker should not stop paid arrival')
  const two = create(positionFrom({ g7: Envoy, h6: -Rook, a8: -Envoy, d8: -Rook }), { ply: 20, passes: { white: 2, black: 2 } })
  const stopped = playTrial(playTrial(asTrial(two, 'permit'), enter, 'permit'), move('h6', 'h8'), 'permit')
  if (stopped.end) throw Error('Two attackers must retain the gate')
  const empty = asTrial(create(position), 'permit')
  if (choices(empty, 'permit').some(choice => sameChoice(choice, enter))) throw Error('The initial pass must not afford priority entry')

  const distant = create(positionFrom({ b7: Envoy, b4: -Rook, h7: -Pawn, e8: -Envoy }))
  const b8 = move('b7', 'b8')
  const h6 = move('h7', 'h6')
  const local = playTrial(playTrial(asTrial(distant, 'nearby'), b8, 'nearby'), h6, 'nearby')
  const standard = playTrial(playTrial(asTrial(distant, 'current'), b8, 'current'), h6, 'current')
  if (local.end?.winner !== 'white' || standard.end) throw Error('Distance did not limit exit control')
  if (!moves(asTrial(distant, 'nearby')).some(candidate => notation(candidate) === 'b7b8')) throw Error('Walk changed')

  const backupPosition = positionFrom({ d6: Envoy, h7: -Pawn, e8: -Envoy })
  const old = asTrial(create(backupPosition, { ply: 38 }), 'reserve')
  const opened = asTrial(create(backupPosition, { ply: 40 }), 'reserve')
  const d7 = move('d6', 'd7')
  const early = playTrial(playTrial(old, d7, 'reserve'), h6, 'reserve')
  const late = playTrial(playTrial(opened, d7, 'reserve'), h6, 'reserve')
  if (early.end || late.end?.winner !== 'white' || late.victory !== 'reserve') throw Error('Reserve activation changed')

  const beforeRefill = create(positionFrom({ d4: Envoy, h8: -Envoy, e7: Pawn, h7: -Pawn }, 'black'), { ply: 19 })
  for (const profile of ['current', 'engine', 'permit', 'nearby', 'reserve'] as const) {
    const prior = asTrial(beforeRefill, profile)
    const ten = move('h7', 'h6')
    verifyTransition(prior, playTrial(prior, ten, profile), ten)
  }

  return { oneAttacker: covered.victory, twoAttackers: 'stopped', openAt: 40, refillAt: 20 }
}

export function checkBaseline(traces: Trace[]) {
  for (const trace of traces) {
    const end = frames(trace).at(-1)!
    if ((end.end?.reason ?? 'limit') !== trace.reason || (end.end?.winner ?? (end.end ? 'draw' : 'limit')) !== trace.outcome) {
      throw Error('Previously recorded trial no longer reproduces')
    }
    const start = opening(trace.prefix)
    if (!trace.tape.length) continue
    const game = describeStart(trace.series, trace.pair)
    const step = evaluateChoice(asTrial(start, 'current'), 'current', game.strategies[trace.leg],
      plan.series[trace.series].nodes, plan.seed + trace.pair * 53 + 17 * trace.leg + Math.floor(start.ply / 2) * 461)
    if (!step.action || !sameChoice(step.action, trace.tape[0].move)) throw Error('Baseline engine changed after extraction')
  }
}
