import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Palette } from '@iva-games/chess-table/theme'

export type Point = [number, number, number]
export type Contour = [number, number][]
// Height, centre X, centre Z, half-width, half-depth.
export type Section = [number, number, number, number, number]
export type Finish = 'shell' | 'enamel' | 'copper' | 'steel' | 'recess' | 'glass'
const turn = Math.PI * 2

export function shell(rows: Section[], sides = 24, phase = 0) {
  const positions: number[] = [], indices: number[] = []
  for (const [height, x, z, width, depth] of rows) {
    for (let i = 0; i < sides; i++) {
      const a = phase + turn * i / sides
      positions.push(x + Math.sin(a) * width, height, z + Math.cos(a) * depth)
    }
  }
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * sides + i, b = j * sides + (i + 1) % sides
      indices.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const top = (rows.length - 1) * sides
    indices.push(0, i + 1, i, top, top + i, top + i + 1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function plate(outline: Contour, depth: number, bevel = .009, holes: Contour[] = []) {
  function trace(path: T.Shape | T.Path, points: Contour) {
    path.moveTo(...points[0]); for (const p of points.slice(1)) path.lineTo(...p); path.closePath()
  }
  const shape = new T.Shape(); trace(shape, outline)
  for (const points of holes) { const path = new T.Path(); trace(path, points); shape.holes.push(path) }
  return new T.ExtrudeGeometry(shape, {depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, curveSegments: 4, steps: 1}).translate(0, 0, -depth / 2)
}

// A turned sight/bearing, machined around a real bore. Its axis is Z.
export function bearing(outer: number, inner: number, depth: number, sides = 32) {
  const cut = Math.min(.013, (outer - inner) / 3, depth / 3), h = depth / 2
  const profile = [[inner, -h + cut], [inner + cut,-h], [outer - cut,-h], [outer,-h + cut],
    [outer,h - cut], [outer - cut,h], [inner + cut,h], [inner,h - cut], [inner,-h + cut]]
  return new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), sides).rotateX(Math.PI / 2)
}

export function brace(start: Point, end: Point, r1: number, r2 = r1, sides = 12) {
  const a = new T.Vector3(...start), b = new T.Vector3(...end), delta = b.clone().sub(a)
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), delta.clone().normalize())
  return new T.CylinderGeometry(r2, r1, delta.length(), sides, 1).applyQuaternion(rotation)
    .translate(...a.lerp(b, .5).toArray() as Point)
}

export function lens(x: number, y: number, z: number, width: number, height: number, depth: number) {
  return new T.SphereGeometry(1, 20, 12).scale(width, height, depth).translate(x,y,z)
}

export class Instrument {
  private parts: { geometry: T.BufferGeometry; finish: Finish }[] = []
  constructor(private white: boolean, private palette: Palette) {}
  add(geometry: T.BufferGeometry, finish: Finish = 'shell') { this.parts.push({geometry, finish}) }
  plinth(rx: number, rz: number, sides: number, angle = 0) {
    const turner = (h: number, factor: number): Section => [h,0,0,rx*factor,rz*factor]
    this.add(shell([turner(.008,.85),turner(.017,.97),turner(.035,1),turner(.061,1)],sides,angle),'recess')
    this.add(shell([turner(.045,.985),turner(.062,1.015),turner(.082,.995)],sides,angle),'copper')
    this.add(shell([turner(.077,.99),turner(.099,.96),turner(.137,.79),turner(.145,.74)],sides,angle))
  }
  finish() {
    const { white, palette } = this
    const colors = { shell: white ? new T.Color(palette.white).lerp(new T.Color('#9facae'),.31) : '#36516b',
      enamel: white ? '#416678' : '#20374d',
      copper: white ? '#ad5e39' : '#d4905d', steel: white ? '#939fa5' : '#7a94a8',
      recess: white ? '#344a56' : '#172736', glass: white ? '#25748a' : '#65a1ad' }
    const batches: T.BufferGeometry[][] = [[], []]
    for (const {geometry,finish} of this.parts) {
      const part = geometry.index ? geometry.toNonIndexed() : geometry
      if (part !== geometry) geometry.dispose()
      for (const key of Object.keys(part.attributes)) if (key !== 'position' && key !== 'normal') part.deleteAttribute(key)
      const tint = new T.Color(colors[finish]), count = part.getAttribute('position').count
      const rgb = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) tint.toArray(rgb, i * 3)
      part.setAttribute('color',new T.BufferAttribute(rgb,3))
      batches[finish === 'copper' || finish === 'steel' ? 1 : 0].push(part)
    }
    const result = new T.Group()
    for (const [i,parts] of batches.entries()) {
      if (!parts.length) continue
      const geometry = mergeGeometries(parts)!
      const material = new T.MeshStandardMaterial({vertexColors:true, metalness:i ? .59 : .22, roughness:i ? .34 : .40})
      const mesh = new T.Mesh(geometry,material)
      mesh.castShadow = mesh.receiveShadow = true
      result.add(mesh)
      for (const part of parts) part.dispose()
    }
    return result
  }
}
