import * as T from 'three'
import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import { sigils } from './sigils'

const shapes = sigils.map(({ outline }) => SVGLoader.createShapes(new SVGLoader().parse(
  `<svg xmlns="http://www.w3.org/2000/svg"><path d="${outline}"/></svg>`,
).paths[0]))

/** A set of signets on oval stands. Brass links are repeated on both faces. */
export const sculpture: SculptureFactory = (kind, white, p) => {
  const group = new T.Group()
  const stone = white ? p.white : p.black
  const gold = white ? p.whiteTrim : p.blackTrim
  function part(geometry: T.BufferGeometry, color: string, metal = false) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: metal ? .31 : .57, metalness: metal ? .48 : .06 }))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const foot = [[0, 0], [.293, 0], [.321, .033], [.322, .063], [.30, .087], [.23, .102], [.219, .139], [0, .139]]
  part(new T.LatheGeometry(foot.map(([r,y]) => new T.Vector2(r,y)), 40).scale(1,1,.85), stone)
  part(new T.TorusGeometry(.303, .014, 8, 40).rotateX(-Math.PI/2).scale(1,1,.85).translate(0,.073,0), gold, true)
  const stoneFace = new T.ExtrudeGeometry(shapes[kind-1], { depth: 16, bevelEnabled:true, bevelSize:2.4,
    bevelThickness:2.75, bevelSegments:4, steps:1, curveSegments:12 })
  stoneFace.translate(-48,-76,-8).rotateX(Math.PI).scale(.0104,.0121,.012).translate(0,.13,0)
  part(stoneFace,stone)
  for (const side of [-1,1]) for (const hand of [-1,1]) {
    const link = new T.TorusGeometry(.057,.013,8,26).scale(1.16,.73,1).rotateZ(.27).rotateY(hand*.27)
    part(link.translate(hand*.046,.33,side*.13),gold,true)
  }
  if(kind===2) for(const side of [-1,1]) part(new T.SphereGeometry(.027,16,10).scale(1,1,.52).translate(-.105,.68,side*.13),gold,true)
  return group
}
