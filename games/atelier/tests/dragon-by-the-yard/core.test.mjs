import {test} from 'vitest'
import assert from 'node:assert/strict'
import { init, publicView, step } from '../../src/dragon-by-the-yard/index.ts'

const restore = state => JSON.parse(JSON.stringify(state))
const run = (state, command) => step(state, { revision: state.revision, ...command })
test('control match with all lengths, seams and bonuses', () => {
  const state = init(0)
  const ribbons = ['CBA|BACC', 'ABB|BCCC', 'BC|CAAAB', 'BB|BACCC', 'ACBCA|BA', 'CCA|BABB', 'CAABA|BA', 'BBC|BACC']
  state.deck = ribbons.map(ribbon => ribbon.replace('|', '').split(''))
  const firstSides = ['left', 'left', 'right', 'left', 'right', 'left', 'left', 'right']
  let current = state
  let length = 0
  let bonuses = 0
  for (const [i, ribbon] of ribbons.entries()) {
    const { cutter } = publicView(current)
    const chooser = cutter === 1 ? 2 : 1
    const side = chooser === 1 ? firstSides[i] : firstSides[i] === 'left' ? 'right' : 'left'
    const illegal = run(current, { type: 'cut', player: chooser, gap: 3 })
    assert.equal(illegal.state, current)
    const cut = run(current, { type: 'cut', player: cutter, gap: ribbon.indexOf('|') })
    assert.deepEqual(cut.events[0].left, ribbon.split('|')[0].split(''))
    const input = { type: 'choose', player: chooser, side }
    const sewn = run(cut.state, input)
    assert.deepEqual(sewn, run(restore(cut.state), input))
    assert.equal(sewn.events[0].side, firstSides[i])
    assert.equal(sewn.events[0].before, cut.state.ends[0])
    for (const event of sewn.events.filter(event => event.type === 'sew')) {
      length += event.length
      if (event.bonus === 4) bonuses++
    }
    current = sewn.state
    assert.equal(step(current, { ...input, revision: cut.state.revision }).state, current)
  }
  assert.deepEqual(current.scores, [43, 45])
  assert.deepEqual(current.winners, [2])
  assert.equal(length, 56)
  assert.equal(bonuses, 8)
})
test('timer actions belong to actors, pause and continue mid-ribbon, clear public boundary', () => {
  let current = init(17)
  const view = publicView(current)
  assert.equal('deck' in view, false)
  assert.deepEqual(view.ribbon, current.deck[0])
  assert.deepEqual(view.next, current.deck[1])
  current = run(current, { type: 'timeout' }).state
  assert.equal(current.gap, 3)
  current = run(current, { type: 'choose', player: 2, side: 'right' }).state
  current = run(current, { type: 'cut', player: 2, gap: 3 }).state
  const paused = run(current, { type: 'timeout' })
  assert.equal(paused.state.phase, 'pause')
  assert.deepEqual(paused.events.at(-1), { type: 'pause', player: 1 })
  const continued = run(paused.state, { type: 'continue' })
  assert.equal(continued.state.phase, 'cut')
  const afterCut = run(continued.state, { type: 'timeout' }).state
  assert.equal(afterCut.phase, 'choose')
  assert.deepEqual(publicView(afterCut).next, current.deck[3])
})
