import {test} from 'vitest'
import assert from 'node:assert/strict'
import { bot, forecast, init, publicView, step } from '../../src/dragon-by-the-yard/index.ts'

for (const [next, side, left, right] of [
  ['BCBABAB', 'left', [7, 7], [10, 12]],
  ['CCCCCCC', 'right', [6, 12], [11, 7]],
]) {
  test('round seven choice with ' + next, () => {
    const state = init(17)
    state.round = 7
    state.ends = ['B', 'B']
    state.deck[6] = [...'BAACCAC']
    state.deck[7] = [...next]
    const cut = step(state, { type: 'cut', player: 2, gap: 3, revision: state.revision })
    assert.equal(cut.status, 'applied')
    const view = publicView(cut.state)
    const gains = Object.fromEntries(forecast(view).map(item => [item.action.side, item.gains]))
    assert.deepEqual(gains, { left, right })
    const command = bot(view, 1)
    assert.equal(command.side, side)
    const chosen = step(cut.state, command)
    assert.equal(chosen.status, 'applied')
    assert.equal(chosen.events[0].side, side)
    assert.equal(publicView(chosen.state).cutter, 1)
    assert.equal(publicView(chosen.state).next, null)
  })
}
