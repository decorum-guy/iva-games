import * as T from 'three'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { dies } from './dies'

const horseDie = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${dies[1].outline}"/></svg>`)
type Profile = [number, number][]

// Glazed ceramic in two slips, with a brass seam. Throw the cups and cut different finials.
export const sculpture: SculptureFactory = (kind, white, style) => {
  const group = new T.Group()
  const body = new T.Color(white ? style.white : style.black)
  const trim = new T.Color(white ? style.whiteTrim : style.blackTrim)
  const reverse = body.clone().lerp(trim, white ? .48 : .38)
  function add(shape: T.BufferGeometry, gilded = false) {
    const pos = shape.getAttribute('position')
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const color = gilded ? trim : pos.getX(i) + pos.getZ(i) * .32 > 0 ? body : reverse
      color.toArray(colors, 3 * i)
    }
    shape.setAttribute('color', new T.BufferAttribute(colors, 3))
    const mesh = new T.Mesh(shape, new T.MeshStandardMaterial({ vertexColors: true, roughness: style.roughness, metalness: gilded ? .42 : .11 }))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  function turn(profile: Profile, trim = false) {
    add(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 48), trim)
  }
  function ring(radius: number, y: number, thickness = .011) {
    add(new T.TorusGeometry(radius, thickness, 8, 48).rotateX(-Math.PI / 2).translate(0, y, 0), true)
  }
  const shoulder = [.0, .34, .35, .50, .46, .52, .55][kind]
  turn([[0, 0], [.28, 0], [.301, .025], [.301, .065], [.267, .087], [.267, .106], [.225, .135],
    [.178, .175], [.112, shoulder - .065], [.136, shoulder - .035], [.173, shoulder], [.167, shoulder + .035], [0, shoulder + .035]])
  ring(.30, .047); ring(.166, shoulder + .007, .01)
  if (kind === 1) {
    add(new T.SphereGeometry(.144, 32, 24).scale(1, 1.10, 1).translate(0, .473, 0))
  } else if (kind === 2) {
    const horse = new T.ExtrudeGeometry(SVGLoader.createShapes(horseDie.paths[0]), {
      depth: 13, bevelEnabled: true, bevelSize: 1.8, bevelThickness: 2, bevelSegments: 4, curveSegments: 12,
    })
    horse.translate(-48, -80, -6.5).rotateX(Math.PI).scale(.0081, .0093, .009).translate(0, .34, 0)
    add(horse)
    for (const z of [-.076, .076]) add(new T.SphereGeometry(.032, 16, 10).scale(1, .85, .55).translate(-.094, .79, z), true)
  } else if (kind === 3) {
    turn([[0, .523], [.145, .523], [.177, .57], [.175, .620], [.15, .686], [.103, .755], [.052, .811], [0, .852]])
    for (const s of [-1, 1]) {
      add(new T.CapsuleGeometry(.016, .15, 5, 10).rotateZ(-.46).rotateX(-s * .52).translate(.018, .696, s * .134), true)
    }
    add(new T.SphereGeometry(.032, 18, 12).translate(0, .863, 0), true)
  } else if (kind === 4) {
    turn([[0, .486], [.174, .486], [.216, .524], [.223, .591], [.206, .616], [.161, .616], [.155, .566], [0, .566]])
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3
      add(new T.BoxGeometry(.111, .107, .083).translate(0, .656, .183).rotateY(a))
    }
  } else if (kind === 5) {
    turn([[0, .540], [.115, .540], [.148, .605], [.218, .708], [.212, .747], [.174, .737], [.126, .646], [0, .646]])
    for (let i = 0; i < 7; i++) {
      const a = i * Math.PI * 2 / 7
      add(new T.OctahedronGeometry(.081).scale(.58, 1.6, .66).rotateX(.26).translate(0, .764, .184).rotateY(a), true)
    }
    add(new T.SphereGeometry(.067, 24, 16).scale(1, 1.24, 1).translate(0, .765, 0))
  } else if (kind === 6) {
    add(new T.SphereGeometry(.17, 36, 24).scale(1, .82, 1).translate(0, .664, 0))
    ring(.164, .69)
    add(new T.BoxGeometry(.073, .246, .086).translate(0, .875, 0), true)
    add(new T.BoxGeometry(.234, .069, .089).translate(0, .91, 0), true)
  }
  return group
}
