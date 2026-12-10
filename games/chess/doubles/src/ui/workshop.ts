import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Palette } from '@iva-games/chess-table/theme'

export type Finish = 'stone' | 'gold' | 'gem' | 'recess'
export type Point = [number, number, number]
/** Centre and two cross-sectional radii at one height of a carving. */
export type Section = [height: number, x: number, z: number, width: number, depth: number]
export const turn = 2 * Math.PI

/** A stack of closed elliptical sections. Moving their centres models a bent solid. */
export function carve(sections: Section[], sides = 24) {
  const vertices: number[] = []
  const faces: number[] = []
  for (const [y, x, z, width, depth] of sections) {
    for (let i = 0; i < sides; i++) {
      const a = turn * i / sides
      vertices.push(x + width * Math.cos(a), y, z + depth * Math.sin(a))
    }
  }
  for (let row = 1; row < sections.length; row++) {
    for (let i = 0; i < sides; i++) {
      const a = (row - 1) * sides + i
      const b = (row - 1) * sides + (i + 1) % sides
      faces.push(a, a + sides, b, b, a + sides, b + sides)
    }
  }
  for (const row of [0, sections.length - 1]) {
    const [y, x, z] = sections[row]
    const centre = vertices.length / 3
    vertices.push(x, y, z)
    for (let i = 0; i < sides; i++) {
      const a = row * sides + i, b = row * sides + (i + 1) % sides
      faces.push(centre, row === 0 ? a : b, row === 0 ? b : a)
    }
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  shape.setIndex(faces)
  shape.computeVertexNormals()
  return shape
}

export function turned(profile: [number, number][], facets = 40) {
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), facets)
}

export function cabochon(rx: number, ry: number, rz: number) {
  return new T.SphereGeometry(1, 18, 12).scale(rx, ry, rz)
}

export function wire(points: Point[], radius: number, closed = false, segments = 24) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed)
  return new T.TubeGeometry(path, segments, radius, 8, closed)
}

export function bezel(radius: number, gauge: number) {
  return new T.TorusGeometry(radius, gauge, 8, 40).rotateX(Math.PI / 2)
}

/** Castings of a single finish share a draw call and a directly owned resource. */
export class Workshop {
  private parts: Record<Finish, T.BufferGeometry[]> = {stone: [], gold: [], gem: [], recess: []}

  set(part: T.BufferGeometry, finish: Finish = 'stone', x = 0, y = 0, z = 0) {
    part.translate(x, y, z)
    const surface = part.index ? part.toNonIndexed() : part
    surface.deleteAttribute('uv')
    this.parts[finish].push(surface)
    if (surface !== part) part.dispose()
  }

  finish(white: boolean, palette: Palette) {
    const group = new T.Group()
    const colors: Record<Finish, string> = {
      stone: white ? palette.white : '#135344',
      gold: white ? '#a9763d' : '#d1ad68',
      gem: white ? '#2b6855' : '#a7d6b5',
      recess: white ? '#514939' : '#0a3029',
    }
    for (const finish of ['stone', 'gold', 'gem', 'recess'] as const) {
      const parts = this.parts[finish]
      if (parts.length === 0) continue
      const material = new T.MeshStandardMaterial({
        color: colors[finish], metalness: finish === 'gold' ? .38 : .04,
        roughness: finish === 'gem' ? .22 : .4,
      })
      const mesh = new T.Mesh(mergeGeometries(parts), material)
      mesh.castShadow = mesh.receiveShadow = true
      group.add(mesh)
      for (const part of parts) part.dispose()
    }
    return group
  }
}
