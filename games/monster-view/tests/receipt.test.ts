import { expect, it } from 'vitest'
import type { City, Offer } from '../src/core/city'
import { caption, gains, receipt, rows } from '../src/ui/receipt'

// Walk 24 from a four-seat session. E3 → D3 → C3 takes out one
// of the second owner's three hotels after it had a view from E3.
const city: City = {
  cash:[125,133,134,110],turn:23,trail:[21,22,23,24,19],
  guides:[1,0,3,2,0,3,2,1,3,2,1,0,2,1,0,3,3,2,1,0,0,1,2,3],
  priority:[3,2,0,1],festivals:[7,22,24,4,20,11],
  hotels:[8,20,1,18,11,13,16,10,23,6,22,15].map((tile,id) => ({
    tile,id,owner:Math.floor(id/3),floors:id === 4 ? 1 : 2,
  })),
}
const path = [14,13,12]
const booths: Offer[] = [0,1,2].map((owner) => ({tile:14,tip:4,owner}))
const ru = (s:string) => s
const en = (_:string,s:string) => s

it('distinguishes income at D4, B3 and E3 from a zero at D3 in both languages', () => {
  const names = ['Саша','Лера','Даша','Костя']
  const before = receipt(city,path,booths,3249)
  expect(before.net[1]).toBe(5)
  expect(caption(before,path,names,ru)).toMatchObject({
    why:'Саша +1 · Лера +1 · Даша +1',other:'Гид · Костя +12',
  })
  const hit = receipt(city,path,booths,3250)
  expect(hit.net[1]).toBe(5)
  expect(caption(hit,path,names,ru).why).toContain('Лера · Плюш смял отель на D3')
  expect(caption(hit,path,names,ru).other).toBe('Пока +5 · D4 вид +4 · E3 будка +1')
  expect(caption(hit,path,names,en).other).toBe('So far +5 · D4 view +4 · E3 booth +1')
  const last = receipt(city,path,booths,4950)
  expect(last.net).toEqual([5,7,1,12])
  expect(last.balances).toEqual(city.cash)
  expect(caption(last,path,names,ru).other).toBe('Итого +7 · D4 вид +4 · B3 вид +2 · E3 будка +1')
  expect(caption(last,path,names,en).other).toBe('Total +7 · D4 view +4 · B3 view +2 · E3 booth +1')
  expect(gains(rows(last.items,3),ru)).toBe('E3 · 3 будки по 4 → +12')
  expect(receipt(city,path,booths,7600).balances).toEqual([130,140,135,122])
})

it('only combines fees for the same guide, tile and price while retaining each source', () => {
  const bids = booths.map((a) => ({...a,tile:13,tip:1}))
  for (const [tile,tip,n] of [[13,1,1],[13,2,2],[14,1,2]]) {
    const { items,net } = receipt(city,path,[...bids.slice(0,2),{owner:2,tile,tip}],7600)
    const guide = rows(items,3)
    expect(guide).toHaveLength(n)
    expect(guide[0].owners).toEqual(n === 1 ? [0,1,2] : [0,1])
    expect(items.filter((x) => x.source === 'tip')).toHaveLength(3)
    net.forEach((v,i) => expect(rows(items,i).reduce((sum,r) => sum+r.amount,0)).toEqual(v))
    if (n === 1) {
      expect(gains(guide,ru)).toBe('D3 · 3 будки по 1 → +3')
      expect(gains(guide,en)).toBe('D3 · 3 booths × 1 → +3')
    }
    const lera = rows(items,1).filter((a) => a.item.tile === 13)
    expect(lera.map((r) => r.amount)).toEqual([0,4])
  }
})
