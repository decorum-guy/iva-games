import {test} from 'vitest'
import assert from 'node:assert/strict'
import { bot, forecast, init, initLesson, lessonView, publicView, step, stepLesson } from '../../src/dragon-by-the-yard/index.ts'

const reload = state => JSON.parse(JSON.stringify(state))
const play = (state, command) => stepLesson(state, { revision: state.revision, ...command })
const choose = (lesson, side) => play(lesson, { type: 'choose', player: 2, side })

test('lesson scores matching seams, retries, and accepts both balanced cuts', () => {
  const initial = initLesson()
  assert.equal(lessonView(initial).hint, 'dragon.lesson.choose')
  assert.equal('deck' in lessonView(initial).board, false)
  assert.deepEqual(forecast(lessonView(initial).board).map(option => option.gains[1]), [6, 5])
  assert.equal(play(initial, { type: 'choose', player: 1, side: 'left' }).state, initial)
  const wrongSide = choose(initial, 'right')
  assert.equal(wrongSide.state.phase, 'retry')
  assert.equal(wrongSide.events.find(event => event.player === 2).total, 5)
  const reset = play(wrongSide.state, { type: 'retry' }).state
  assert.equal(play(reset, { type: 'choose', player: 2, side: 'left', revision: 0 }).status, 'stale')
  const left = choose(reload(reset), 'left')
  assert.equal(left.state.phase, 'passed')
  assert.equal(left.events.find(event => event.player === 2).total, 6)

  const second = play(left.state, { type: 'next' }).state
  assert.equal(lessonView(second).hint, 'dragon.lesson.choose')
  assert.deepEqual(forecast(lessonView(second).board).map(option => option.gains[1]), [2, 9])
  const right = choose(second, 'right')
  assert.equal(right.state.phase, 'passed')
  assert.equal(right.events.find(event => event.player === 2).total, 9)

  const third = play(right.state, { type: 'next' }).state
  const cut = (lesson, gap) => play(lesson, { type: 'cut', player: 1, gap })
  const badCut = cut(third, 2)
  assert.equal(badCut.state.phase, 'retry')
  assert.equal(badCut.events.find(event => event.type === 'sew' && event.player === 1).total, 2)
  const ready = play(badCut.state, { type: 'retry' }).state
  for (const gap of [3, 4]) {
    const fair = cut(ready, gap)
    assert.equal(fair.state.phase, 'passed')
    assert.equal(fair.events[0].gap, gap)
    assert.equal(fair.events.find(event => event.type === 'sew' && event.player === 1).total, 3)
    assert.equal(play(fair.state, { type: 'next' }).state.phase, 'finished')
  }
})

test('the third ribbon cannot influence the bot and event payloads cannot mutate the deck', () => {
  const state = init(76)
  const altered = reload(state)
  altered.deck[2] = [...'CCCCCCC']
  const view = publicView(state)
  assert.deepEqual(publicView(altered), view)
  assert.equal(bot(view, 2), null)
  assert.deepEqual(forecast(publicView(altered)), forecast(view))
  const cut = step(state, bot(view, 1))
  const finish = step(cut.state, bot(publicView(cut.state), 2))
  const current = reload(finish.state)
  finish.events.find(event => event.type === 'round-start').next.splice(0)
  assert.deepEqual(finish.state, current)
})
