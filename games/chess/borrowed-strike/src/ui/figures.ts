import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js'
import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { profiles } from './profiles'

const horse = SVGLoader.createShapes(new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${profiles[1].path}"/></svg>`).paths[0])

// Square measuring blocks, swept stems, and a contrasting diagonal cut through the shaft.
export const sculpture: SculptureFactory = (kind, white, p) => {
  const body = white ? p.white : p.black, accent = white ? p.whiteTrim : p.blackTrim
  const group = new T.Group()
  function mount(geo: T.BufferGeometry, color: string, metalness = .18) {
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({color, roughness:p.roughness, metalness}))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  function block(x: number, y: number, z: number, at: number, color=body) {
    return mount(new RoundedBoxGeometry(x, y, z, 2, Math.min(.028,y/3)).translate(0,at,0),color)
  }
  const h=[0,.29,.30,.44,.40,.48,.51][kind]
  block(.56,.07,.53,.035); block(.50,.044,.48,.085,accent); block(.47,.055,.44,.128)
  const stem = new T.LatheGeometry([[.20,.148],[.20,.18],[.13,.205],[.102,h-.018],[.15,h+.044],[.149,h+.069]].map(([r,y])=>new T.Vector2(r,y)),24)
  mount(stem,body)
  mount(new T.TorusGeometry(.144,.012,8,36).rotateX(-Math.PI/2).rotateZ(-.13).translate(0,h+.033,0),accent)
  const crown=h+.07
  if(kind===1) {
    mount(new T.SphereGeometry(.143,28,18).scale(1,1.08,1).translate(0,crown+.119,0),body)
  } else if(kind===2) {
    const head=new T.ExtrudeGeometry(horse,{depth:16,bevelEnabled:true,bevelSize:1.9,bevelThickness:2.5,bevelSegments:3,steps:1,curveSegments:12})
    head.translate(-49,-80,-8).rotateX(Math.PI).scale(.0084,.0088,.009).translate(0,crown-.014,0)
    mount(head,body)
    for(const z of [-.091,.091])mount(new T.SphereGeometry(.029,16,10).scale(1,.8,.42).translate(-.089,crown+.40,z),accent)
  } else if(kind===3) {
    mount(new T.SphereGeometry(.16,30,20).scale(1,1.38,1).translate(0,crown+.156,0),body)
    for(const s of [-1,1])mount(new T.CapsuleGeometry(.015,.16,4,10).rotateZ(-.45).rotateX(-s*.36).translate(.017,crown+.221,s*.147),accent)
    mount(new T.OctahedronGeometry(.043).translate(0,crown+.38,0),accent)
  } else if(kind===4) {
    block(.42,.134,.39,crown+.06)
    for(const x of [-.142,.142]) for(const z of [-.13,.13])block(.124,.129,.124,crown+.17).position.set(x,0,z)
  } else if(kind===5) {
    mount(new T.CylinderGeometry(.201,.115,.159,10).translate(0,crown+.065,0),body)
    for(let i=0;i<5;i++) {
      const a=i*Math.PI*2/5
      mount(new T.ConeGeometry(.064,.207,5).rotateX(.34).translate(0,crown+.171,.153).rotateY(a),accent)
    }
    mount(new T.SphereGeometry(.069,22,18).translate(0,crown+.154,0),body)
  } else if(kind===6) {
    mount(new T.SphereGeometry(.165,32,20).scale(1,.88,1).translate(0,crown+.105,0),body)
    block(.080,.25,.096,crown+.315,accent)
    block(.255,.071,.101,crown+.353,accent)
  }
  return group
}
