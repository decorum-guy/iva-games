import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Palette } from './theme'

/** Original turned bodies with a separate cut, crown or profile for each piece. */
export function sculpture(kind: number, white: boolean, style: Palette) {
  const segments = style.facets
  const body: T.BufferGeometry[] = []
  const trim: T.BufferGeometry[] = []
  const scale = style.profile === 'obelisk' ? 1.08 : style.profile === 'crystal' ? 1.04 : 1
  const edge = style.profile === 'chamfer' ? 0.81 : 1
  function mount(part: T.BufferGeometry, target: T.BufferGeometry[], x = 0, y = 0, z = 0) {
    part.translate(x, y, z)
    const flat = part.index ? part.toNonIndexed() : part
    flat.deleteAttribute('uv')
    target.push(flat)
    if (flat !== part) part.dispose()
  }
  function lathe(points: [number, number][], target = body) {
    mount(new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), segments), target)
  }
  function ring(radius: number, thickness: number, y: number) {
    mount(new T.TorusGeometry(radius, thickness, 5, segments).rotateX(-Math.PI / 2), trim, 0, y)
  }
  function globe(radius: number, height: number, y: number, target = body) {
    mount(new T.SphereGeometry(radius, segments, 12).scale(1, height, 1), target, 0, y)
  }
  lathe([[0, 0], [.28, 0], [.326, .035], [.328, .085], [.297, .12], [.218, .143], [.19, .166], [0, .166]])
  ring(.309, .009, .097)
  ring(.23, .008, .135)
  const neck = kind === 1 ? .35 : kind === 4 ? .51 : .54
  lathe([[0, .15], [.223, .15], [.235, .191], [.173 * edge, .225], [.131, neck - .07],
    [.16, neck - .025], [.208, neck], [.209, neck + .027], [.178, neck + .049], [0, neck + .05]])
  ring(.199, .012, neck + .006)
  if (kind === 1) globe(.147, 1, .49)
  if (kind === 2) {
    const horse = new T.Shape()
    horse.moveTo(-.18, .49)
    horse.bezierCurveTo(-.03, .57, -.09, .62, -.17, .65)
    horse.lineTo(-.34, .655); horse.lineTo(-.358, .735); horse.lineTo(-.22, .81); horse.lineTo(-.155, .923)
    horse.lineTo(-.04, .955); horse.lineTo(.027, 1.026); horse.lineTo(.087, .944)
    horse.bezierCurveTo(.27, .892, .29, .677, .18, .495)
    horse.closePath()
    mount(new T.ExtrudeGeometry(horse, { depth: .255, bevelEnabled: true, bevelSize: .022, bevelThickness: .022, bevelSegments: 3, steps: 1, curveSegments: 9 }).rotateY(.12), body, 0, 0, -.1275)
    for (const z of [-.15, .15]) mount(new T.SphereGeometry(.035, 12, 8), trim, -.145, .832, z)
    mount(new T.BoxGeometry(.145, .04, .30).rotateZ(.2), trim, -.145, .642)
  }
  if (kind === 3) {
    lathe([[0, .58], [.162, .58], [.199, .649], [.17, .745], [.104, .846], [.026, .937], [0, .945]])
    const incision = new T.CapsuleGeometry(.016, .18, 5, 9).rotateZ(-.62)
    for (const z of [-.116, .116]) mount(incision.clone().rotateX(z < 0 ? -.48 : .48), trim, .04, .765, z)
    incision.dispose()
    globe(.049, 1, .95, trim)
  }
  if (kind === 4) {
    lathe([[0, .52], [.222, .52], [.248, .575], [.246, .674], [.214, .695], [0, .695]])
    ring(.238, .009, .596)
    for (let i = 0; i < 4; i++) {
      const angle = (i + .5) * (Math.PI / 2)
      mount(new T.BoxGeometry(.144, .129, .133).rotateY(-angle), body, Math.cos(angle) * .165, .737, Math.sin(angle) * .165)
    }
  }
  if (kind === 5) {
    lathe([[0, .58], [.134, .58], [.156, .688], [.239, .839], [.229, .88], [.174, .91], [0, .91]])
    ring(.222, .012, .85)
    for (let i = 0; i < 6; i++) {
      const angle = i * (Math.PI / 3)
      mount(new T.OctahedronGeometry(.07).scale(.76, 1.35, .76), trim, Math.cos(angle) * .177, .926, Math.sin(angle) * .177)
    }
    globe(.06, 1.15, .965)
  }
  if (kind === 6) {
    globe(.19, .88, .718)
    ring(.18, .012, .742)
    mount(new T.BoxGeometry(.098, .29, .145), trim, 0, .926)
    mount(new T.BoxGeometry(.31, .092, .15), trim, 0, .965)
  }
  const group = new T.Group()
  const color = white ? style.white : style.black
  const accent = white ? style.whiteTrim : style.blackTrim
  for (const [parts, paint, metalness] of [[body, color, .13], [trim, accent, .42]] as const) {
    const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshStandardMaterial({ color: paint, roughness: style.roughness, metalness }))
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    for (const part of parts) part.dispose()
  }
  group.scale.y = scale * 1.13
  return group
}

export function lights(scene: T.Scene, palette: Palette, shadows: boolean, size: number) {
  scene.add(new T.HemisphereLight(palette.key, palette.fill, 1.12))
  const key = new T.DirectionalLight(palette.key, 2.05)
  key.position.set(-4.2, 11, 3.5)
  key.castShadow = shadows
  key.shadow.mapSize.set(size, size)
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 22 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.normalBias = .018
  key.shadow.bias = -.00012
  const rim = new T.DirectionalLight(palette.fill, 1.0)
  rim.position.set(3, 5, -6)
  scene.add(key, rim)
  return key
}
