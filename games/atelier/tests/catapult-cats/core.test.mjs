import {test} from 'vitest'
import assert from 'node:assert/strict'
import { init, initLevels, publicView, step } from '../../src/catapult-cats/index.ts'

const restore = state => JSON.parse(JSON.stringify(state))
const edit = (state, a, b) => step(state, { type: 'input', revision: state.revision, inputs: [a, b] })
const toss = (state, left, right) => edit(state, { height: left, ready: true }, { height: right, ready: true })
const study = { cats: [{ x: 1, window: 4 }, { x: 5, window: 7 }], blankets: [3] }
test('study rewards patient approach, including both arcs and contacts', () => {
  const original = initLevels([study])
  const immediate = toss(original, 2, 0)
  assert.deepEqual(immediate.events.filter(event => ['arc', 'blanket', 'window'].includes(event.type)).map(event => event.type),
    ['arc', 'arc', 'blanket', 'window'])
  assert.equal(immediate.state.score, 1)
  const low = toss(original, 1, 0)
  const wins = toss(restore(low.state), 2, 0)
  assert.deepEqual(wins, toss(low.state, 2, 0))
  assert.equal(wins.state.score, 3)
  assert.equal(original.score, 0)
  assert.equal('levels' in publicView(original), false)
})
test('readiness reset, stale timers, wall contact and three throws', () => {
  const start = initLevels([{ cats: [{ x: 1, window: 7 }, { x: 2, window: 6 }], blankets: [] }])
  const ready = edit(start, { ready: true }, null).state
  const changed = edit(ready, null, { height: 2, ready: true }).state
  assert.deepEqual(changed.ready, [false, true])
  const cancelled = edit(changed, null, { ready: false }).state
  const timer = { type: 'timeout', revision: cancelled.revision, window: cancelled.window }
  const launched = step(cancelled, timer)
  assert.equal(launched.state.shots, 1)
  assert.equal(step(launched.state, timer).state, launched.state)
  assert.equal(step(launched.state, { ...timer, revision: launched.state.revision }).status, 'stale')
  assert.ok(launched.events.some(event => event.type === 'wall' && event.column === 1))
  assert.equal(toss(launched.state, 1, 0).state, launched.state)
  const two = toss(launched.state, 1, 1).state
  assert.equal(two.shots, 2)
  const three = toss(two, 1, 1)
  assert.equal(three.state.phase, 'finished')
  assert.equal(three.events.find(event => event.type === 'wave-end').saved, 0)
})
test('full seeded match produces thirty wave settlements', () => {
  let state = init(1)
  assert.deepEqual(state, init(1))
  let waves = 0
  for (let i = 0; i < 90 && state.phase === 'playing'; i++) {
    const result = step(state, { type: 'timeout', revision: state.revision, window: state.window })
    waves += result.events.filter(event => event.type === 'wave-end').length
    state = result.state
  }
  assert.equal(waves, 30)
  assert.equal(state.phase, 'finished')
  assert.equal(state.won, false)
})
