import {test} from 'vitest'
import assert from 'node:assert/strict'
import { bot, init, initLesson, lessonView, publicView, step, stepLesson } from '../../src/moon-heist/index.ts'

const reload = state => JSON.parse(JSON.stringify(state))
const play = (lesson, type, input) => stepLesson(lesson, { type, revision: lesson.revision, input })
const beat = (lesson, input) => play(lesson, 'beat', input)
const goldPay = result => result.events.find(event => event.type === 'pay' && event.star === 59)

test('capture needs three pulls and both rival positions teach their own successful branch', () => {
  const initial = initLesson()
  let result = beat(initial)
  assert.equal(result.state.phase, 'playing')
  assert.deepEqual(result.events.map(event => event.type), ['attach'])
  assert.equal(lessonView(result.state).hint, 'moon.lesson.wait')
  assert.equal(play(result.state, 'next').state, result.state)
  for (const distance of [2, 1, 0]) {
    assert.deepEqual(result.state, reload(result.state))
    result = beat(reload(result.state))
    assert.equal(result.events.find(event => event.type === 'pull').distance, distance)
    assert.equal(result.state.phase, distance === 0 ? 'passed' : 'playing')
  }
  assert.deepEqual(goldPay(result).awards, [{ mouse: 1, sixths: 18 }])

  let lesson = play(result.state, 'next').state
  for (const [stage, successfulTurn, crossing] of [[2, true, { x: 7, y: 5 }], [3, false, { x: 5, y: 7 }]]) {
    const view = lessonView(lesson)
    assert.equal(view.stage, stage)
    assert.equal(view.hint, 'moon.lesson.watch-rival')
    assert.equal('layout' in view.board, false)
    const wrong = beat(lesson, { turn: !successfulTurn })
    assert.equal(wrong.state.phase, 'retry')
    assert.equal(goldPay(wrong).reason, 'intercept')
    assert.deepEqual(goldPay(wrong).at, crossing)
    const reset = play(wrong.state, 'retry').state
    assert.deepEqual(lessonView(reset).board, view.board)
    result = beat(reset, { turn: successfulTurn })
    assert.equal(result.state.phase, 'playing')
    result = beat(beat(result.state).state)
    assert.equal(result.state.phase, 'passed')
    assert.equal(goldPay(result).reason, 'delivery')
    lesson = play(result.state, 'next').state
  }
  assert.equal(lesson.phase, 'finished')
})

test('moon bot heads toward a reachable hook and takes a visible interception', () => {
  const state = init(9, 2, 1)
  state.mice[0].at = { x: 4, y: 5 }
  state.stars = [{ id: 1, points: 3, hook: { x: 8, y: 5 }, at: { x: 8, y: 5 }, status: 'hook' }]
  const action = bot(publicView(state), 1)
  assert.equal(action.move, 'right')
  const moved = step(state, { type: 'beat', revision: 0, inputs: [action] })
  const hooked = step(moved.state, { type: 'beat', revision: 1, inputs: [bot(publicView(moved.state), 1)] })
  assert.equal(hooked.events[0].type, 'attach')
  hooked.state.mice[1].at = { x: 7, y: 4 }
  const intercept = bot(publicView(hooked.state), 2)
  assert.deepEqual(intercept, { move: 'down', turn: false })
  const stolen = step(hooked.state, { type: 'beat', revision: 2, inputs: [null, intercept] })
  assert.deepEqual(stolen.events.find(event => event.type === 'pay').awards, [{ mouse: 2, sixths: 18 }])
})
