import { describe, expect, it } from 'vitest'
import { commandKey, isInCheck, legalCommands, RULES_VERSION, transition, validateState } from '../../src/core'
import { accepts, actionsFor, comparison, lastPosition, quickFrame, quickScene, readQuick } from '../../src/tutorial/quickCourse'
import { ABILITY_PRACTICE, BASIC_LESSON_COUNT, QUICK_LESSONS, abilityExercise } from '../../src/tutorial/quickTeaching'

describe('short native tutorial positions', () => {
  it('offers one legal action for each ordinary piece, with the actual capture reward', () => {
    const basics = QUICK_LESSONS.slice(0, BASIC_LESSON_COUNT)
    expect(basics.map(step => step.state.pieces.find(piece => piece.id === step.expected.pieceId)?.type))
      .toEqual(['pawn', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'])
    for (const step of basics) {
      expect(step.state.rulesVersion).toBe(RULES_VERSION)
      expect(legalCommands(step.state).map(commandKey)).toContain(commandKey(step.expected))
      const result = transition(step.state, step.expected)
      expect(validateState(result.state)).toBe(true)
      expect(result.state.pieces.find(piece => piece.id === step.expected.pieceId)?.square).toBe(step.expected.to)
    }
    const capture = basics.find(step => step.id === 'rook')!
    const result = transition(capture.state, capture.expected)
    expect(capture.state.energy.white).toBe(0)
    expect(result.state.energy.white).toBe(2)
    expect(result.events.find(event => event.type === 'energy')).toMatchObject({ captureEarned: 2 })
  })

  it('spends one bank for the impulse and leaves no form', () => {
    const step = QUICK_LESSONS.find(step => step.id === 'impulse')!, before = structuredClone(step.state)
    const result = transition(step.state, step.expected)
    expect(step.state).toEqual(before)
    expect(step.state.energy.white).toBe(3)
    expect(result.state.energy.white).toBe(0)
    expect(result.state.forms.white).toBeNull()
    expect(result.state.pieces.find(piece => piece.id === 'bn')?.square).toBe('c7')
  })

  it('plays three own turns in the same position: activation counts, replies do not, another piece expires it', () => {
    const [activation, free, expiry] = QUICK_LESSONS.slice(-3)
    let state = activation.state
    expect(state.energy.white).toBe(6)
    state = transition(state, activation.expected).state
    expect(state.energy.white).toBe(0)
    expect(state.forms.white).toEqual({ pieceId: 'wr', remainingTurns: 2 })
    state = transition(state, activation.reply!).state
    expect(state.forms.white?.remainingTurns).toBe(2)
    expect(state).toEqual(free.state)
    state = transition(state, free.expected).state
    expect(state.energy.white).toBe(0)
    expect(state.forms.white).toEqual({ pieceId: 'wr', remainingTurns: 1 })
    state = transition(state, free.reply!).state
    expect(state.forms.white?.remainingTurns).toBe(1)
    expect(state).toEqual(expiry.state)
    expect(expiry.expected.pieceId).not.toBe(state.forms.white?.pieceId)
    state = transition(state, expiry.expected).state
    expect(state.forms.white).toBeNull()
    expect(state.turnSerial).toBe(5)
    expect(state.pieces.find(piece => piece.id === 'wr')?.square).toBe('c6')
    expect(state.pieces.find(piece => piece.id === 'wp')?.square).toBe('a3')
  })

  it('models the charged bishop check and the legal second blocker', () => {
    const step = QUICK_LESSONS.find(item => item.id === 'battery-check')!
    expect(isInCheck(step.state)).toBe(true)
    expect(isInCheck({ ...step.state, energy: { white: 0, black: 2 } })).toBe(false)
    expect(isInCheck({ ...step.state, energy: { white: 0, black: 0 }, forms: {
      white: null, black: { pieceId: 'bb', remainingTurns: 2 },
    } })).toBe(true)
    const { state } = transition(step.state, step.expected)
    expect(isInCheck(state, 'white')).toBe(false)
    expect(state.energy.black).toBe(3)
  })

  it('lets the player try an illegal board-edge Ram and then play a valid chain', () => {
    const edge = QUICK_LESSONS.find(item => item.id === 'ram-edge')!
    expect(legalCommands(edge.state).map(commandKey)).not.toContain(commandKey(edge.expected))
    expect(() => transition(edge.state, edge.expected)).toThrow('illegalMovement')
    expect(edge.state.energy.white).toBe(3)
    const chain = QUICK_LESSONS.find(item => item.id === 'ram-chain')!
    const { events, state } = transition(chain.state, chain.expected)
    expect(events.filter(event => event.type === 'move' && event.forced)).toHaveLength(2)
    expect(state.energy.white).toBe(0)
  })

  it('keeps all six optional abilities legal as Impulse, activation, and a free form action', () => {
    expect(ABILITY_PRACTICE).toHaveLength(6)
    for (const [index] of ABILITY_PRACTICE.entries()) {
      for (const mode of ['impulse', 'activate', 'form'] as const) {
        const step = abilityExercise(index, mode)
        expect(step.state.rulesVersion).toBe(RULES_VERSION)
        expect(legalCommands(step.state).map(commandKey)).toContain(commandKey(step.expected))
        const { state } = transition(step.state, step.expected)
        expect(validateState(state)).toBe(true)
        expect(state.forms.white?.remainingTurns ?? 0).toBe(mode === 'form' ? 1 : mode === 'activate' ? 2 : 0)
      }
    }
  })
})

describe('the energy course uses the live threat and timing rules', () => {
  it('distinguishes capture, a single Ram and a three-turn form', () => {
    const deal = (id: 'impulse' | 'activate' | 'ram-edge') => {
      const index = QUICK_LESSONS.findIndex(step => step.id === id)
      const frame = quickFrame('quick', index)
      const step = QUICK_LESSONS[index]
      const other = { ...frame, action: comparison(step)! }
      expect(readQuick(other)).toEqual(other)
      expect(quickScene(other).status).toBe('alternative')
      return quickScene(other).state
    }
    expect(deal('impulse').energy.white).toBe(5)
    expect(deal('ram-edge').energy.white).toBe(6)
    expect(deal('activate')).toMatchObject({ energy: { white: 3 }, forms: { white: null } })
  })

  it('keeps the answer and each side of the response as separate restorable decisions', () => {
    for (const [index, step] of QUICK_LESSONS.entries()) {
      const frame = quickFrame('quick', index)
      const played = { ...frame, action: step.expected }
      expect(readQuick(played)).toEqual(played)
      const before = quickScene(played)
      if (!step.reply) {
        expect(before.status).toBe('review')
        expect(readQuick({ ...played, reply: true })).toBeNull()
        continue
      }
      expect(before.status).toBe('opponent')
      const next = { ...played, reply: true }
      expect(readQuick(next)).toEqual(next)
      const after = quickScene(next)
      expect(after.status).toBe('review')
      expect(after.state).toEqual(QUICK_LESSONS[index + 1].state)
      expect(before.state.forms.white).toEqual(after.state.forms.white)
    }
  })

  it('accepts both Raid landings and three Covered retreats in all three modes', () => {
    for (const [i, fixture] of ABILITY_PRACTICE.entries()) {
      for (const mode of ['impulse', 'activate', 'form'] as const) {
        const f = quickFrame('abilities', i, mode)
        const { state, step } = quickScene(f)
        const legal = actionsFor(state).filter(a => accepts(f, step, a))
        expect(legal).toHaveLength(fixture.id === 'raid' ? 2 : fixture.id === 'cover' ? 3 : 1)
        for (const action of legal) {
          expect(readQuick({ ...f, action })).not.toBeNull()
          const { state: after, status } = quickScene({ ...f, action })
          expect(status).toBe('complete')
          expect(after.energy.white).toBe(fixture.id === 'rotation' ? 2 : ['raid', 'battery'].includes(fixture.id) ? 3 : 0)
          expect(after.forms.white?.remainingTurns ?? 0).toBe(mode === 'activate' ? 2 : mode === 'form' ? 1 : 0)
        }
      }
    }
  })

  it('proves a single mate among eighteen, a real defence to the obvious check and the effect of one missing point', () => {
    const f = quickFrame('challenge', 0)
    const moves = actionsFor(lastPosition())
    expect(moves).toHaveLength(18)
    const wins = moves.filter(action => quickScene({ ...f, action }).won)
    expect(wins).toEqual([{ type: 'move', mode: 'normal', pieceId: 'wr', to: 'a4' }])
    const check = { ...f, action: moves.find(a => a.to === 'c4')! }
    expect(quickScene(check).response).toMatchObject({ pieceId: 'bn', to: 'b2' })
    expect(quickScene({ ...check, reply: true }).status).toBe('retry')
    expect(quickScene({ ...f, action: wins[0] }).state.energy.white).toBe(5)
    const empty = quickScene({ ...f, action: wins[0], weak: true })
    expect(isInCheck(empty.state)).toBe(false)
    expect(empty.state.energy.white).toBe(2)
    expect(readQuick({ ...f, action: { type: 'resign' } })).toBeNull()
    expect(readQuick({ ...f, index: 1 })).toBeNull()
  })
})
