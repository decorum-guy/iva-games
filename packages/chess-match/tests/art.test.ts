import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeArt } from '../src/art'

type Accessor = { bufferView: number; byteOffset?: number; count: number; min: number[]; max: number[] }
type Glb = {
  nodes: {name: string; mesh: number}[]
  meshes: {primitives: {attributes: {POSITION:number}; indices:number; material:number}[]}[]
  accessors: Accessor[]
  bufferViews: {byteOffset?: number; byteStride?: number}[]
  materials: {name:string}[]
}
const names = ['pawn','knight','bishop','rook','queen','king']
const games = ['market','seam','impostor'] as const
function decoded(game: string) {
  const bytes = readFileSync(new URL('../../../games/chess/'+game+'/art/'+game+'-set.glb',import.meta.url))
  const length = bytes.readUInt32LE(12)
  return { gltf: JSON.parse(bytes.toString('utf8',20,20+length)) as Glb, blob: bytes.subarray(28+length) }
}

function* vertices(gltf: Glb, blob: Buffer, field: Accessor) {
  const view = gltf.bufferViews[field.bufferView]
  const start = (view.byteOffset ?? 0) + (field.byteOffset ?? 0)
  for (let index = 0; index < field.count; index++) {
    const pos = start + index * (view.byteStride ?? 12)
    yield [blob.readFloatLE(pos), blob.readFloatLE(pos + 4), blob.readFloatLE(pos + 8)] as const
  }
}

describe('the collections actually shipped with the games', () => {
  it('uses 18 different sculptures, within one square each, and a separate cabinet in every set', () => {
    const seen = new Set<string>()
    for (const game of games) {
      const {gltf,blob} = decoded(game)
      expect(gltf.nodes.map(n=>n.name).sort()).toEqual([...names,'cabinet'].sort())
      const palette = makeArt(game, '')
      const surfaces = gltf.materials.map(material => material.name).sort()
      for (const finish of [palette.white, palette.black, palette.cabinet, palette.roughness])
        expect(Object.keys(finish).sort()).toEqual(surfaces)
      expect(surfaces).toEqual(game === 'impostor'
        ? ['accent','amber','body','inset','metal','wine']
        : ['accent','body','inset','metal'])
      for (const name of names) {
        const node = gltf.nodes.find(n=>n.name===name)!
        const points = new Set<string>()
        for (const primitive of gltf.meshes[node.mesh].primitives) {
          const field = gltf.accessors[primitive.attributes.POSITION]
          expect(Math.max(-field.min[0],field.max[0],-field.min[2],field.max[2])).toBeLessThan(.44)
          expect(field.min[1]).toBeGreaterThan(-.025)
          expect(field.max[1]).toBeLessThan(1.2)
          for (const point of vertices(gltf, blob, field)) points.add(point.map(axis => Math.round(axis * 1000)).join(','))
        }
        const shape=createHash('sha256').update([...points].sort().join('/')).digest('hex')
        expect(seen.has(shape),game+' '+name).toBe(false)
        seen.add(shape)
      }
    }
    expect(seen.size).toBe(18)
  })
  it('rests all 18 exported soles on the tile plane with their support centred on both axes', () => {
    for (const game of games) {
      const { gltf, blob } = decoded(game)
      for (const role of names) {
        const node = gltf.nodes.find(n => n.name === role)!
        expect(Object.keys(node).sort()).toEqual(['mesh', 'name'])
        const points = gltf.meshes[node.mesh].primitives.flatMap(p => [...vertices(gltf, blob, gltf.accessors[p.attributes.POSITION])])
        const floor = Math.min(...points.map(p => p[1]))
        expect(Math.abs(floor), game + ' ' + role).toBeLessThan(.001)
        const sole = points.filter(p => p[1] < floor + .002)
        for (const axis of [0, 2]) {
          const values = sole.map(point => point[axis])
          const min = Math.min(...values), max = Math.max(...values)
          expect(max - min).toBeGreaterThan(.30)
          expect(Math.abs((min + max) / 2), game + ' ' + role).toBeLessThan(.001)
        }
      }
    }
  })
  it('gives both colours the same role silhouette and ships a different drawing for each of the 18 roles', () => {
    const drawings = new Set<string>()
    for (const game of games) for (const name of names) {
      const paths = ['w','b'].map(side => {
        const file = new URL('../../../games/chess/'+game+'/public/assets/'+game+'/'+side+'-'+name+'.svg',import.meta.url)
        return [...readFileSync(file,'utf8').matchAll(/ d="([^"]+)"/g)].map(m=>m[1]).join('|')
      })
      expect(paths[0]).toBe(paths[1]); expect(paths[0].length).toBeGreaterThan(40)
      drawings.add(paths[0])
    }
    expect(drawings.size).toBe(18)
  })
})
