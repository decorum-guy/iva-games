import { expect, it } from 'vitest'
import { forecast, head } from '../src/core/city'
import { act, advance, view, windows } from '../src/core/play'
import { practice, original, corner, promenade, shortcut } from '../src/core/postcard'

for (const [bid, path, net] of [
  [original, promenade, [4, 7]], [original, shortcut, [4, 3]],
  [corner, promenade, [6, 5]], [corner, shortcut, [2, 0]],
] as const) {
  it('keeps D2 ×2 and E3 ×1 through forecast, reveal and settlement for ' + net.join(':'), () => {
    const m = practice(['Саша', 'Лера'])
    expect(head(m.city)).toBe(12)
    expect(m.city.hotels).toEqual([
      { id: 0, owner: 0, tile: 14, floors: 1 },
      { id: 3, owner: 1, tile: 8, floors: 2 },
    ])
    expect(act(m, 0, { kind: 'route', value: [13], lock: false }, 0)).toBe(true)
    expect(view(m, 1, 0).path).toEqual([])
    expect(act(m, 1, { kind: 'bid', value: bid, lock: true }, 0)).toBe(true)
    const v = view(m, 0, 0)
    expect(v.phase).toBe('route')
    expect(v.offers).toEqual([{ ...bid, owner: 1 }])
    const first = forecast(v.city, v.path, v.offers)
    expect(first.items[1]).toMatchObject({ owner: 1, amount: 4, step: 0, reason: 'view' })
    const bill = forecast(v.city, path, v.offers)
    expect(bill.net).toEqual(net)
    if (path === shortcut) {
      expect(bill.items[1]).toMatchObject({ owner: 1, amount: 0, step: 1, reason: 'fold', floors: 2 })
    }
    expect(act(m, 0, { kind: 'route', value: path, lock: true }, 0)).toBe(true)
    expect(m.city.cash).toEqual([0, 0])
    advance(m, windows.show)
    advance(m, windows.show)
    expect(m.city.cash).toEqual(net)
    for (const i of [0, 1]) expect(view(m, i, windows.show).history[0].net).toEqual(net)
  })
}
