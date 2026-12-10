import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import source from '../art/carved-set.glb?url'
import type { Palette } from './theme'

const names = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const loadCarved = () => new GLTFLoader().loadAsync(source).then(({ scene }) => {
  const set = new Map<number, T.BufferGeometry>()
  for (let kind = 1; kind < names.length; kind++) {
    const parts: T.BufferGeometry[] = []
    scene.getObjectByName(names[kind])?.traverse(object => {
      if (object instanceof T.Mesh) parts.push(object.geometry)
    })
    if (!parts.length) throw Error('Missing piece ' + names[kind])
    const shape = mergeGeometries(parts)
    shape.computeBoundingBox()
    shape.translate(0, -shape.boundingBox!.min.y, 0)
    shape.scale(16.2, 15.0, 16.2)
    if (kind === 2) shape.rotateY(Math.PI * .42)
    set.set(kind, shape)
    for (const part of parts) part.dispose()
  }
  return set
}).catch(() => null)

let collection: ReturnType<typeof loadCarved> | undefined
export const carvedSet = () => collection ??= loadCarved()

export function carvedPiece(master: T.BufferGeometry, kind: number, white: boolean, style: Palette) {
  const group = new T.Group()
  const geometry = master.clone()
  const pos = geometry.getAttribute('position')
  const body = new T.Color(white ? style.white : style.black)
  const trim = new T.Color(white ? style.whiteTrim : style.blackTrim)
  const edge = body.clone().lerp(trim, .84)
  // Machine-turned brass feet are painted on the body itself. Intersecting
  // concentric rings produce competing depth samples when only a pixel wide.
  const machined = style.profile === 'chamfer'
  geometry.computeBoundingBox()
  const height = geometry.boundingBox!.max.y
  const shoulder = kind === 2 ? .27 : kind === 1 ? .57 : .62
  const crown = kind === 6 ? .89 : kind === 5 ? .94 : 2
  const facetColor = new T.Color()
  const colors: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const relative = y / height
    const band = (y >= .054 && y <= .105) || (relative > shoulder && relative < shoulder + .04) || relative > crown
    const bandOnFoot = machined && relative > .105 && relative < .16
    let color = band || bandOnFoot ? edge : body
    if (style.profile === 'crystal' && !band) {
      const facet = pos.getX(i) + pos.getZ(i) * .55 + y * .11
      color = facetColor.lerpColors(body, trim, Math.max(0, Math.min(.38, facet * .84)))
    }
    if (style.profile === 'obelisk' && !band) {
      // A broad stratum through the marble, visible at phone size.
      const level = Math.sin(8 * pos.getX(i) + 2.8 * pos.getZ(i) + relative * 5)
      color = facetColor.lerpColors(body, trim, Math.max(0,level) * .17)
    }
    colors.push(color.r, color.g, color.b)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors:true, roughness:style.roughness, metalness:.16 }))
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return group
}
