import {test} from 'vitest'
import assert from 'node:assert/strict'
import { init, publicView, step } from '../../src/moon-heist/index.ts'

const restore = state => JSON.parse(JSON.stringify(state))
const beat = (state, inputs) => step(state, { type: 'beat', revision: state.revision, inputs })
function branch(at) {
  const state = init(21, 2, 1)
  state.beat = 12
  state.mice[0].at = { x: 5, y: 5 }
  state.mice[1].at = at
  const hook = { x: 8, y: 5 }
  state.stars[0] = { id: 1, at: hook, hook, points: 3, status: 'thread', owner: 1, distance: 3 }
  return state
}
test('opposite intercepts on beat 13, with coordinates, final delivery and replay', () => {
  for (const [at, move, interception, safe] of [
    [{ x: 7, y: 4 }, 'down', false, [{ x: 5, y: 7 }, { x: 5, y: 6 }]],
    [{ x: 4, y: 7 }, 'right', true, [{ x: 7, y: 5 }, { x: 6, y: 5 }]]
  ]) {
    const original = branch(at)
    const stolen = beat(original, [{ turn: interception }, { move }])
    assert.deepEqual(stolen.events.find(event => event.type === 'pay').awards, [{ mouse: 2, sixths: 18 }])
    const command = { type: 'beat', revision: 0, inputs: [{ turn: !interception }, { move }] }
    let result = step(original, command)
    assert.deepEqual(result, step(restore(original), command))
    assert.equal(step(result.state, command).state, result.state)
    assert.deepEqual(result.events.find(event => event.type === 'pull').to, safe[0])
    result = beat(result.state)
    assert.deepEqual(result.events.find(event => event.type === 'pull').to, safe[1])
    result = beat(result.state)
    assert.deepEqual(result.events.find(event => event.type === 'pay').awards, [{ mouse: 1, sixths: 18 }])
    assert.equal(result.state.wave, 2)
    assert.equal(original.beat, 12)
  }
})
test('four occupied places, simultaneous rotation and equal split across three mice', () => {
  const state = init(0, 4)
  assert.deepEqual(state.mice.map(mouse => mouse.at), [{ x: 3, y: 6 }, { x: 9, y: 6 }, { x: 6, y: 3 }, { x: 6, y: 9 }])
  const turned = beat(state, [{ turn: true }, { turn: true }])
  assert.deepEqual(turned.events[0].mice, [1, 2])
  assert.deepEqual(turned.state.mice.map(mouse => mouse.turnAvailable), [false, false, true, true])
  const locked = beat(beat(turned.state, [null, null, { turn: true }]).state, [null, null, { turn: true }])
  assert.equal(locked.state.lock, 0)
  assert.equal(locked.state.mice[2].turnAvailable, true)
  assert.equal(beat(locked.state, [null, null, { turn: true }]).state.direction, 2)
  const split = init(0, 4)
  split.mice[0].at = { x: 5, y: 5 }
  for (const mouse of split.mice.slice(1)) mouse.at = { x: 7, y: 5 }
  split.stars[1] = { id: 2, points: 2, hook: { x: 8, y: 5 }, at: { x: 8, y: 5 }, status: 'thread', owner: 1, distance: 3 }
  const result = beat(split)
  assert.deepEqual(result.state.mice.map(mouse => mouse.sixths), [0, 4, 4, 4])
})
test('full five-act match, pauses, hook exclusion and public preview bounds', () => {
  let state = init(5, 2)
  let pauses = 0
  let ticks = 0
  assert.equal(publicView(state).next, null)
  assert.equal('layout' in publicView(state), false)
  while (state.phase !== 'finished') {
    if (state.phase === 'pause') {
      pauses++
      const before = state
      state = step(state, { type: 'continue', revision: state.revision }).state
      assert.equal(state.direction, (state.act - 1) % 4)
      assert.notDeepEqual(state.mice.map(mouse => mouse.at), before.mice.map(mouse => mouse.at))
      assert.ok(state.stars.every(star => !before.stars.some(old => JSON.stringify(old.hook) === JSON.stringify(star.hook))))
      continue
    }
    const before = state
    state = beat(state).state
    ticks++
    if (state.beat === 12 && state.wave < 30) assert.equal(publicView(state).next.length, 2)
    if (before.wave !== state.wave) {
      const old = before.stars.map(star => JSON.stringify(star.hook))
      assert.ok(state.stars.every(star => !old.includes(JSON.stringify(star.hook))))
    }
  }
  assert.equal(ticks, 2250)
  assert.equal(pauses, 4)
  // An idle mouse can still catch a hook, so idle play does not imply a tie.
  assert.deepEqual(state.winners, [1])
  const tied = init(5, 2, 1)
  tied.wave = 30
  tied.beat = 14
  tied.mice[0].sixths = tied.mice[1].sixths = 12
  assert.deepEqual(beat(tied).state.winners, [1, 2])
})

test('a broken thread returns only for later beats, and contested hooks stay free', () => {
  const state = branch({ x: 5, y: 5 })
  state.beat = 3
  const dropped = beat(state, [{ move: 'right' }])
  assert.deepEqual(dropped.events.find(event => event.type === 'break'), {
    type: 'break', star: 1, owner: 1, from: { x: 8, y: 5 }, hook: { x: 8, y: 5 }, reason: 'step'
  })
  assert.equal(dropped.state.stars[0].status, 'hook')
  assert.ok(!dropped.events.some(event => event.type === 'attach' && event.star === 1))
  const returned = beat(dropped.state, [{ move: 'left' }])
  assert.equal(returned.state.stars[0].owner, 2)

  const contested = beat(dropped.state, [{ move: 'left' }, { move: 'left' }])
  assert.equal(contested.state.stars[0].status, 'hook')
  const shared = restore(contested.state)
  shared.mice[1].at = { ...shared.mice[0].at }
  const contest = beat(shared)
  assert.deepEqual(contest.events.find(event => event.type === 'contest'), {
    type: 'contest', star: 1, mice: [1, 2], at: { x: 8, y: 5 }
  })
  assert.equal(contest.state.stars[0].status, 'hook')
})

test('a wall step preserves the thread and the turning arc does not determine contact', () => {
  const state = branch({ x: 9, y: 9 })
  state.mice[0].at = { x: 5, y: 10 }
  state.mice[1].at = { x: 5, y: 11 }
  Object.assign(state.stars[0], { at: { x: 7, y: 10 }, distance: 2 })
  const result = beat(state, [{ turn: true }, { move: 'down' }])
  assert.deepEqual(result.events.map(event => event.type), ['turn', 'wall', 'arc', 'pull', 'intercept', 'pay'])
  assert.deepEqual(result.events.find(event => event.type === 'arc').to, { x: 5, y: 12 })
  assert.deepEqual(result.events.find(event => event.type === 'pay').at, { x: 5, y: 11 })

  const edge = branch({ x: 9, y: 9 })
  edge.mice[0].at = { x: 1, y: 5 }
  const wait = beat(edge, [{ move: 'left' }])
  assert.deepEqual(wait.events.map(event => event.type), ['wall', 'pull'])
  assert.equal(wait.state.stars[0].distance, 2)
})
