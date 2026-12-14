import { Group, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { hotelParts, resort } from '../src/art/resort'

describe('articulated buildings', () => {
  it('shares painted parts without sharing poses and restores both floors after the D2 impact', () => {
    const shelf = new Group(), street = new Group()
    const copy = hotelParts(shelf)
    const tower = { owner:1, tile:8, id:3, floors:2 as const }
    const a = resort(street,tower,4,copy)
    const n = shelf.children.length
    const b = resort(street,{ ...tower, tile:14, id:4 },4,copy)
    expect(shelf.children).toHaveLength(n)
    const [left,right] = street.children
    const lobby = left.getObjectByName('Lobby') as Mesh
    const gallery = left.getObjectByName('Gallery') as Mesh
    const neighbour = right.getObjectByName('Lobby') as Mesh
    expect(neighbour).not.toBe(lobby)
    expect(neighbour.geometry).toBe(lobby.geometry)
    expect(neighbour.material).toBe(lobby.material)
    const path = [13,8,7]
    a(path,2860,false)
    expect(lobby.scale.y).toBe(1)
    expect(gallery.scale.y).toBe(1)
    a(path,3450,false)
    b(path,3450,false)
    expect(lobby.scale.y).toBeLessThan(gallery.scale.y)
    expect(lobby.position.z).toBeGreaterThan(gallery.position.z)
    expect(neighbour.scale.y).toBe(1)
    a(path,3900,false)
    expect(gallery.scale.y).toBeLessThan(0.1)
    expect(left.getObjectByName('Safe viewing box')!.visible).toBe(true)
    a([], -1,false,true)
    expect(lobby.scale.y).toBe(1)
    expect(gallery.scale.y).toBe(1)
    expect(lobby.getObjectByName('Lamp light')!.visible).toBe(true)
    expect(neighbour.getObjectByName('Lamp light')!.visible).toBe(false)
    expect(left.getObjectByName('Safe viewing box')!.visible).toBe(false)
    street.clear()
    const c = resort(street,tower,4,copy)
    c(path,3450,true)
    expect(shelf.children).toHaveLength(n)
    expect(street.getObjectByName('Gallery')!.scale.y).toBeLessThan(0.1)
  })
})
