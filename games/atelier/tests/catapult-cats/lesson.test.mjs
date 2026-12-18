import {test} from 'vitest'
import assert from 'node:assert/strict'
import { bot, init, initLesson, lessonView, publicView, step, stepLesson } from '../../src/catapult-cats/index.ts'

const play = (lesson, command) => stepLesson(lesson, { revision: lesson.revision, ...command })
const input = (lesson, left, right) => play(lesson, { type: 'input', inputs: [left, right] })
const shot = (lesson, left, right) => input(lesson, { height: left, ready: true }, { height: right, ready: true })
const reload = state => JSON.parse(JSON.stringify(state))

test('lesson requires real rescue, records a blanket mistake, and retries', () => {
  const match = init(44)
  const snapshot = reload(match)
  let lesson = initLesson()
  assert.equal(lessonView(lesson).hint, 'cats.lesson.first-window')
  assert.equal('levels' in lessonView(lesson).board, false)
  const staged = input(lesson, { ready: true }, null)
  assert.equal(staged.state.phase, 'playing')
  assert.deepEqual(staged.events.map(event => event.type), ['setup'])
  assert.equal(play(staged.state, { type: 'next' }).state, staged.state)
  assert.equal(play(staged.state, { type: 'retry', revision: 0 }).status, 'stale')

  const first = input(reload(staged.state), null, { ready: true })
  assert.equal(first.state.phase, 'passed')
  assert.deepEqual(first.events.find(event => event.type === 'window'), { type: 'window', cat: 1, column: 4 })
  lesson = play(first.state, { type: 'next' }).state
  const mistake = shot(lesson, 2, 1)
  assert.equal(mistake.state.phase, 'retry')
  assert.deepEqual(mistake.events.find(event => event.type === 'blanket'), { type: 'blanket', cat: 1, column: 4 })
  lesson = play(mistake.state, { type: 'retry' }).state
  assert.equal(lessonView(lesson).board.shots, 0)
  const skipped = shot(lesson, 2, 0)
  assert.equal(skipped.state.phase, 'passed')
  assert.equal(skipped.events.find(event => event.type === 'window').column, 5)

  const low = shot(lesson, 1, 0)
  assert.equal(low.state.phase, 'playing')
  assert.equal(low.events.find(event => event.type === 'return').column, 4)
  const rescued = shot(low.state, 2, 1)
  assert.equal(rescued.state.phase, 'passed')
  assert.equal(rescued.events.find(event => event.type === 'window').column, 5)
  const two = play(rescued.state, { type: 'next' }).state
  for (const [firstPair, secondPair, order] of [
    [[2, 1], [1, 2], [1, 2]],
    [[1, 2], [2, 1], [2, 1]],
  ]) {
    const a = shot(two, ...firstPair)
    assert.equal(a.state.phase, 'playing')
    const approach = shot(a.state, ...secondPair)
    assert.equal(approach.state.phase, 'playing')
    const b = shot(approach.state, ...secondPair)
    assert.equal(b.state.phase, 'passed')
    assert.deepEqual([...a.events, ...b.events].filter(event => event.type === 'window').map(event => event.cat), order)
    assert.equal(b.events.find(event => event.type === 'wave-end').points, 3)
    assert.equal(play(b.state, { type: 'next' }).state.phase, 'finished')
  }
  assert.deepEqual(match, snapshot)
})

test('joint bot wins all seeded waves, and an edge bot leaves its partner input alone', () => {
  let state = init(44)
  const oneEdge = bot(publicView(state), 'left')
  assert.equal(oneEdge.inputs[1], null)
  assert.equal(step(state, oneEdge).status, 'applied')

  let commands = 0
  while (state.phase === 'playing' && commands < 90) {
    const command = bot(publicView(state))
    assert.deepEqual(command, bot(publicView(reload(state))))
    const result = step(state, command)
    assert.equal(result.status, 'applied')
    state = result.state
    commands++
  }
  assert.equal(state.phase, 'finished')
  assert.equal(state.score, 90)
  assert.equal(state.won, true)
  assert.equal(bot(publicView(state)), null)
})
