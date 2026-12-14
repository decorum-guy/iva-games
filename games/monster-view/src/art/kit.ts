import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, Group, Matrix3, Matrix4,
  Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector3, type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type XYZ = [number, number, number]
export const pi = Math.PI
export const ivory = '#fff2ce', sand = '#f3c687', dark = '#223654', brass = '#ffc347'
export const paint = ['#197ad0', '#ed4943', '#21865a', '#9251bd']
export const ink = ['#183e82', '#9d2537', '#195c53', '#622383']
export const plaster = ['#ffe19a', '#ffb671', '#a8ebcb', '#f7bfd9']
export const neutral: XYZ = [0, 0, 0]

const white = new Color()
const box = new BoxGeometry()
const beads = new SphereGeometry(1, 16, 10)
const peas = new SphereGeometry(1, 9, 6)
const shapes = new Map<string, BufferGeometry>()
function geometry(key: string, create: () => BufferGeometry) {
  let g = shapes.get(key)
  if (!g) {
    g = create()
    shapes.set(key, g)
  }
  return g
}

export function group(name: string, parent: Object3D, centre: XYZ = neutral) {
  const part = new Group()
  part.name = name
  part.position.set(...centre)
  parent.add(part)
  return part
}

// Build small painted objects in local units. Bake colours and transforms
// once so a balcony, shutters and fittings can move as one articulated part.
export class Kit {
  private positions: number[] = []
  private normals: number[] = []
  private colours: number[] = []
  private faces: number[] = []

  add(shape: BufferGeometry, tint: string, centre: XYZ, size: XYZ, rot: XYZ | Quaternion) {
    const q = rot instanceof Quaternion ? rot : new Quaternion().setFromEuler(new Euler(...rot))
    const matrix = new Matrix4().compose(new Vector3(...centre), q, new Vector3(...size))
    const normal = new Matrix3().getNormalMatrix(matrix)
    const v = new Vector3()
    const offset = this.positions.length / 3
    const { position: p, normal: n } = shape.attributes
    white.set(tint)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix)
      this.positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(n, i).applyNormalMatrix(normal)
      this.normals.push(v.x, v.y, v.z)
      const occlusion = 0.885 + 0.115 * v.y
      this.colours.push(white.r * occlusion, white.g * occlusion, white.b * occlusion)
    }
    const index = shape.index
    if (index) {
      for (let i = 0; i < index.count; i++) this.faces.push(offset + index.getX(i))
    } else for (let i = 0; i < p.count; i++) this.faces.push(offset + i)
    return this
  }

  block(tint: string, centre: XYZ, size: XYZ, radius = 0, rot: XYZ = neutral) {
    if (radius) {
      const shape = geometry('b' + size.join('/') + '/' + radius, () => new RoundedBoxGeometry(...size, 1, radius))
      return this.add(shape, tint, centre, [1, 1, 1], rot)
    }
    return this.add(box, tint, centre, size, rot)
  }

  oval(tint: string, centre: XYZ, size: XYZ, rot: XYZ = neutral) {
    return this.add(beads, tint, centre, size, rot)
  }

  bead(tint: string, centre: XYZ, size: XYZ, rot: XYZ = neutral) {
    return this.add(peas, tint, centre, size, rot)
  }

  panel(tint: string, a: XYZ, b: XYZ, c: XYZ, d?: XYZ) {
    const n = new Vector3().subVectors(new Vector3(...b), new Vector3(...a))
      .cross(new Vector3().subVectors(new Vector3(...c), new Vector3(...a))).normalize()
    white.set(tint)
    const start = this.positions.length / 3
    for (const q of d ? [a, b, c, d] : [a, b, c]) {
      this.positions.push(...q)
      this.normals.push(n.x, n.y, n.z)
      this.colours.push(white.r, white.g, white.b)
    }
    this.faces.push(start, start + 1, start + 2)
    if (d) this.faces.push(start, start + 2, start + 3)
    return this
  }

  barrel(tint: string, centre: XYZ, top: number, bottom: number, height: number, sides = 16, rot: XYZ = neutral) {
    const r = Math.max(top, bottom)
    const shape = geometry('c' + [top / r, bottom / r, sides].join('/'),
      () => new CylinderGeometry(top / r, bottom / r, 1, sides))
    return this.add(shape, tint, centre, [r, height, r], rot)
  }

  line(tint: string, a: XYZ, b: XYZ, radius: number, sides = 7) {
    const start = new Vector3(...a), end = new Vector3(...b)
    const dir = end.clone().sub(start)
    const mid = start.lerp(end, 0.5)
    const shape = geometry('l' + sides, () => new CylinderGeometry(1, 1, 1, sides))
    const length = dir.length()
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize())
    return this.add(shape, tint, [mid.x, mid.y, mid.z], [radius, length, radius], q)
  }

  ring(tint: string, centre: XYZ, r: number, tube: number, rot: XYZ = neutral, arc = 2 * pi) {
    const shape = geometry('r' + tube / r + '/' + arc, () => new TorusGeometry(1, tube / r, 6, 24, arc))
    return this.add(shape, tint, centre, [r, r, r], rot)
  }

  mesh(name: string, parent: Object3D, origin: XYZ = neutral, roughness = 0.74) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    geo.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    geo.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 3))
    geo.setIndex(this.faces)
    const object = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness }))
    object.position.set(...origin)
    object.name = name
    object.castShadow = true
    object.receiveShadow = true
    parent.add(object)
    return object
  }
}
