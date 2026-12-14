import { expect, it } from 'vitest'
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'
import { rotate } from '../src/core/board'
import { postcard, shortcut } from '../src/core/postcard'
import { contacts } from '../src/art/motion'
import { cutaway, sightline } from '../src/art/sightline'
import type { Hotel } from '../src/core/city'

it('opens a sight line only when a roof blocks the hit and restores it using absolute film time', () => {
  const town = postcard()
  const e3 = town.hotels[0], d2 = town.hotels[1]
  expect(sightline(e3,town.hotels,shortcut,3450)).toBe(0)
  d2.floors = 1
  expect(sightline(e3,town.hotels,shortcut,3450)).toBeGreaterThan(0.7)
  expect(sightline(d2,town.hotels,shortcut,3450)).toBe(0)
  d2.floors = e3.floors = 2
  for (const ms of [-1,0,1550,2510,4800,7600]) expect(sightline(e3,town.hotels,shortcut,ms)).toBe(0)
  for (const ms of [3250,3450,3660,4020]) {
    expect(sightline(e3,town.hotels,shortcut,ms)).toBeGreaterThan(0.8)
    expect(sightline(d2,town.hotels,shortcut,ms)).toBe(0)
    expect(sightline(e3,[e3],shortcut,ms)).toBe(0)
  }
  expect(sightline(e3,town.hotels,shortcut,7600)).toBe(0)
  expect(sightline(e3,town.hotels,shortcut,3450)).toBeGreaterThan(0.8)
})

it('keeps an occupied destination opaque even on three successive hits in all four directions', () => {
  for (let r=0;r<4;r++) {
    const path = shortcut.map(t => rotate(t,r))
    const hotels: Hotel[] = path.map((tile,id) => ({tile,id,owner:0,floors:2}))
    for (const h of hotels) {
      for (let i=-240;i<=900;i+=20) expect(sightline(h,hotels,path,contacts[h.id]+i)).toBe(0)
    }
  }
})

it('does not move the neighbouring hotel or alter a second copy of its shared material', () => {
  const city = postcard()
  city.hotels[0].floors = 2
  const screen = cutaway()
  const base = new Group()
  const material = new MeshStandardMaterial()
  const part = new Mesh(new BoxGeometry(),material)
  base.add(part)
  const other = base.clone()
  screen.attach(base,city.hotels[0])
  screen.attach(other,city.hotels[1])
  const pane = part.children[0] as Mesh<BoxGeometry,MeshStandardMaterial>
  expect(pane.visible).toBe(false)
  screen.draw(city.hotels,shortcut,3450)
  expect(pane.visible).toBe(true)
  expect(pane.material.opacity).toBeLessThan(0.2)
  expect(part.material.colorWrite).toBe(false)
  expect((other.children[0] as Mesh).material).toBe(material)
  expect(material.transparent).toBe(false)
  expect(part.scale.toArray()).toEqual([1,1,1])
  screen.draw(city.hotels,[], -1)
  expect(part.material).toBe(material)
  expect(pane.visible).toBe(false)
  screen.dispose()
  material.dispose()
  part.geometry.dispose()
})
