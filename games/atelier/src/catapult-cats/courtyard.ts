import { impulse } from './rules'
import * as T from 'three'
import { cat } from '../actors'
import { batch, box, group, join, material, mesh, orb, poseAt, rod, stage } from '../stage'
import { clamp, ease, mix } from '../runtime'
import type { Shot, Sound } from '../runtime'
import type { Event, Heights, View } from './index'

const pitch = 1.32
const xOf = (column: number) => (column - 4) * pitch
const wallZ = -1.8
const frontZ = 1.72
const openingY = 3.55
const edge = 4.76
const floorZ = 1.8
const catPaint = [0xf67206, 0x5951d5]
const clothPaint = [0x9b4e48, 0xb96775]
const isArc = (event: Event): event is Extract<Event, { type: 'arc' }> => event.type === 'arc'

export function courtyard(host: HTMLElement) {
  const s = stage(host, { eye: [0, 6, 13], target: [0, 2.44, .15], width: 12.05, height: 9.05, sky: 0xe3ae80, ground: 0xb77474 })
  const { scene } = s
  const plaster = material(0xe8985e), deep = material(0x553540), ochre = material(0xae674a)
  const brick = material(0xcd8a6a), limestone = material(0xf6cb9a), soil = material(0x563734)
  const paint = catPaint.map(color => material(color))
  const jade = material(0x276263)
  const light = new T.MeshBasicMaterial({color:0xfff5ab})
  const trail = Array.from({length:2},()=>Array.from({length:10},()=>orb(scene,light,.055)))
  trail.flat().forEach(dot=>{dot.castShadow=false})
  const leaves = material(0x31835b)
  const flower = material(0xff6a86)
  for(let i=0;i<17;i++){
    const x=(i-8)*.63
    const h=.14+.17*(i*7%5)
    for(let j=0;j<4;j++)orb(scene,leaves,.15,x+Math.sin(j*3+i)*.12,5.66-j*h*.29,wallZ+.41).scale.set(1.4,1,.62)
    if(i%3===0)orb(scene,flower,.095,x,5.50,wallZ+.56)
  }

  const roof = material(0xad3933), soilLeaf = material(0x647f4b)
  const calico = material(0xfff6cd), darkCloth = material(0x167c80)
  box(scene, plaster, 11.25, 5.91, .47, 0, 2.80, wallZ - .38)
  box(scene, brick, 13.3, .26, 6.82, 0, -.18, .27)
  box(scene, ochre, 13.25, 7,.42,0,-3.78,3.43)
  box(scene, limestone, 13.25,.16,.51,0,-.52,3.43)
  const stone=material(0xbb694e)
  const frontTiles=[]
  for(let row=0;row<14;row++)for(let col=-6;col<=6;col++){
    frontTiles.push(poseAt(col*1.07+row%2*.54,-.84-row*.46,3.65))
  }
  batch(scene,new T.BoxGeometry(1.02,.42,.04),stone,frontTiles)
  for(let k=0;k<8;k++){
    const x=(k-3.5)*1.46
    const n=2+((k*7)%4)
    for(let j=0;j<n;j++){
      const leaf=orb(scene,leaves,.14,x+Math.sin(k*2+j*2)*.10,-.33-j*.19,3.77)
      leaf.scale.set(1.26,.83,.62);leaf.rotation.z=j%2?.53:-.53
    }
    orb(scene,flower,.08,x,-.36,3.94)
  }
  box(scene, ochre, 11.36, .26, .56, 0, .11, wallZ - .23)
  box(scene, limestone, 11.47, .15, .63, 0, 4.94, wallZ - .11)
  box(scene, ochre, 11.55, .19, .68, 0, 5.65, wallZ - .08)
  box(scene, roof, 11.70, .24, .88, 0, 5.84, wallZ - .06)
  batch(scene, new T.BoxGeometry(.11, .22, .98), roof,
    Array.from({ length: 34 }, (_, i) => poseAt((i - 16.5) * .34, 5.94, wallZ - .07)))
  batch(scene, new T.BoxGeometry(.53, .022, .29), limestone,
    Array.from({ length: 10 }, (_, i) => poseAt((i - 4.5) * .59, -.041, 2.54, .03 * (i % 3))))
  for (const side of [-1, 1]) {
    box(scene, ochre, .44, 5.9, .79, side * 5.57, 2.8, wallZ - .12)
    const pot = group(scene, side * 5.39, 0, .85)
    mesh(pot, new T.CylinderGeometry(.26, .17, .43, 12), ochre, 0, .22)
    mesh(pot, new T.CylinderGeometry(.23, .23, .035, 12), soil, 0, .44)
    for (let i = 0; i < 5; i++) {
      const leaf = orb(pot, soilLeaf, .14, (i - 2) * .076, .55 + .055 * (i % 2), .05 * (i % 3))
      leaf.scale.set(.61, 1.7, .48); leaf.rotation.z = (2 - i) * .41
    }
    const basket = group(scene, side * 5.17, .02, 2.5)
    for (let i = 1; i <= 6; i++) mesh(basket, new T.CylinderGeometry(.26 + i * .022, .24 + i * .022, .054, 12), i % 2 ? ochre : limestone, 0, i * .064)
    orb(basket, calico, .26, 0, .4).scale.set(1, .32, .82)
  }
  const makeSign = (p: T.Object3D, tint: T.Material, y: number, z: number) => {
    const medallion = group(p, 0, y, z)
    orb(medallion, tint, .18).scale.set(1, .77, .22)
    for (const side of [-1, 1]) {
      const tip = mesh(medallion, new T.ConeGeometry(.072, .16, 3), tint, side * .104, .111)
      tip.rotation.z = side * -.23
    }
    return medallion
  }
  const windows = Array.from({ length: 7 }, (_, i) => {
    const frame = group(scene, xOf(i + 1), openingY, wallZ)
    box(frame, deep, .83, .88, .10)
    box(frame, limestone, 1.09, .10, .31, 0, -.51, .086)
    box(frame, ochre, 1.01, .13, .22, 0, .49, .058)
    for (const side of [-1, 1]) box(frame, limestone, .075, .83, .14, side * .455)
    const shutters = [-1, 1].map(side => {
      const hinge = group(frame, side * .43, .01, .13)
      const slab = box(hinge, jade, .42, .79, .078, -side * .21)
      for (let j = -3; j <= 3; j++) box(hinge, limestone, .34, .026, .033, -side * .21, j * .10, .048)
      return { hinge, slab, side }
    })
    const badges = paint.map(color => {
      const badge=group(frame,0,0,.17)
      box(badge,light,.90,.93,.04,0,0,-.076)
      for(const side of [-1,1]) {
        box(badge,color,.08,1.06,.20,.49*side,0,.02)
        box(badge,color,1.04,.10,.20,0,.49*side,.02)
      }
      const icon=makeSign(badge,color,0,.09)
      icon.scale.setScalar(1.83)
      for(const side of [-1,1])orb(icon,deep,.021,side*.067,.014,.042)
      return badge
    })
    return { shutters, badges }
  })
  const clothesline = rod(scene, ochre, .025)
  const la = new T.Vector3(-5.5, 4.25, wallZ + .55), lb = new T.Vector3(5.5, 4.25, wallZ + .55)
  join(clothesline, la, lb)
  const blankets = clothPaint.map(color => {
    const cloth = group(scene)
    const dye = material(color)
    const geometry = new T.PlaneGeometry(.93, 1.16, 12, 10)
    const positions = geometry.getAttribute('position')
    dye.side = T.DoubleSide
    mesh(cloth, geometry, dye)
    const lining = mesh(cloth, geometry, dye, 0, 0, -.052)
    const fringe = Array.from({ length: 8 }, (_, i) => box(cloth, calico, .03, .109, .031, (i - 3.5) * .102, -.60))
    for (const x of [-.25, .25]) box(cloth, ochre, .066, .19, .09, x, .57)
    return { cloth, geometry, positions, fringe, lining }
  })
  const supports = [-1, 1].map(side => {
    const pole = rod(scene, ochre, .087)
    const handle = orb(scene, limestone, .121)
    box(scene, soil, .45, .14, .40, side * edge, .02, frontZ)
    return { side, pole, handle }
  })

  const fabric = new T.PlaneGeometry(edge * 2, 1.18, 40, 8)
  const positions = fabric.getAttribute('position')
  fabric.rotateX(-Math.PI / 2)
  calico.side = T.DoubleSide
  darkCloth.side = T.DoubleSide
  mesh(scene, fabric, calico, 0, 0, floorZ)
  mesh(scene, fabric, darkCloth, 0, -.071, floorZ)
  const hem = Array.from({ length: 40 }, () => rod(scene, darkCloth, .045))
  const buttons = [1, 2].map(id => {
    const actor = cat(id)

    scene.add(actor.root)
    return actor
  })

  const points = document.createElement('output')
  points.className = 'cats-points'
  points.hidden = true
  points.setAttribute('aria-hidden', 'true')
  host.append(points)
  const pointA = new T.Vector3(), pointB = new T.Vector3()
  const heights = [1, 1]
  let soundShot: Shot<View, Event> | null = null
  let sounded = 0
  function sheetY(x: number, z: number, load: number, t: number, view: View) {
    const u = clamp((x + edge) / (2 * edge))
    const slack = Math.sin(Math.PI * u)
    let pressure = 0
    for (const cat of view.cats) if (cat.status === 'sheet') pressure += Math.max(0, 1 - Math.abs(xOf(cat.x) - x) / .95)
    return mix(heights[0], heights[1], u) - slack * .22 - pressure * load * .17 +
      Math.sin(x * 2.21 + z * 4 + t * 2.2) * slack * .035
  }

  return {
    available: s.available, dispose: () => { points.remove(); s.dispose() },
    duration(shot: Shot<View, Event>) { return shot.events.some(e => e.type === 'throw') ? 1340 : 0 },
    draw(view: View, shot: Shot<View, Event> | null, t: number, time: number, sound: Sound) {
      const events = shot?.events ?? []
      const launch = events.find(e => e.type === 'throw')
      const settle = events.find(e => e.type === 'wave-end')
      const flying = launch?.type === 'throw' && !!shot && t < .99
      const board = flying ? shot.before : view
      const load = flying ? t < .18 ? 1 + ease(t / .18) * 1.18 : .13 + .87 * ease((t - .70) / .26) : 1
      const h: Heights = launch?.type === 'throw' && flying ? launch.heights : view.pending
      for (let i = 0; i < 2; i++) {
        const snap = flying ? Math.sin(clamp((t - .16) / .34) * Math.PI * 2) * Math.max(0, 1 - (t - .16) / .46) * .18 : 0
        heights[i] = .72 + h[i] * .37 + snap
      }
      for (let i = 0; i < positions.count; i++) positions.setY(i, sheetY(positions.getX(i), positions.getZ(i), load, time, board))
      positions.needsUpdate = true
      fabric.computeVertexNormals()
      for (let i = 0; i < hem.length; i++) {
        const a = positions.getX(i), b = positions.getX(i + 1)
        pointA.set(a, sheetY(a, .59, load, time, board), floorZ + .59)
        pointB.set(b, sheetY(b, .59, load, time, board), floorZ + .59)
        join(hem[i], pointA, pointB)
      }
      for (const [i, support] of supports.entries()) {
        pointA.set(support.side * edge, .08, frontZ)
        pointB.set(support.side * edge, heights[i], frontZ)
        join(support.pole, pointA, pointB)
        support.handle.position.copy(pointB)
      }
      for (const [i, blanket] of blankets.entries()) {
        const column = board.blankets[i]
        blanket.cloth.visible = column !== undefined
        if (column === undefined) continue
        blanket.cloth.position.set(xOf(column), 3.69, wallZ + .56)
        const collision = events.some(e => e.type === 'blanket' && e.column === column) && flying
          ? Math.sin(Math.PI * clamp((t - .62) / .30)) : 0
        for (let j = 0; j < blanket.positions.count; j++) {
          const x = blanket.positions.getX(j), y = blanket.positions.getY(j)
          blanket.positions.setZ(j, (.13 * Math.sin(x * 12 + time * 2 + y * 2) - collision * .36) * (.59 - y))
        }
        blanket.positions.needsUpdate = true
        blanket.geometry.computeVertexNormals()
        blanket.fringe.forEach((piece, j) => {
          piece.position.z = .154 * Math.sin(piece.position.x * 12 + time * 2 - 1.16) - collision * .42
          piece.rotation.x = .18 * Math.sin(time * 3 + j)
        })
      }
      if (soundShot !== shot) { soundShot = shot; sounded = 0 }
      if (launch && t >= .18 && sounded === 0) { sounded = 1; sound.play('triangle', 104, 272, .16, .22) }
      if (launch && t >= .59 && sounded < 2) {
        sounded = 2
        if (events.some(e => e.type === 'wall')) sound.play('square', 102, 62, .087, .12)
      }
      if (launch && t >= .73 && sounded < 3) {
        sounded = 3
        const found = events.some(e => e.type === 'window')
        sound.play(found ? 'triangle' : 'sine', found ? 371 : 126, found ? 195 : 68, .12, .21)
      }
      windows.forEach((window, i) => {
        const cat = board.cats.find(c => c.window === i + 1)
        const contact = flying && events.some(e => e.type === 'window' && e.column === i + 1)
        const closed = cat?.status === 'saved' ? 1 : contact ? ease((t - .72) / .16) : 0
        window.shutters.forEach(({ hinge, slab, side }) => {
          hinge.rotation.y = -side * mix(cat ? 1.87 : 0, 0, closed)
          slab.material = cat ? paint[cat.id - 1] : jade
        })
        window.badges.forEach((badge, i) => { badge.visible = cat?.id === i + 1 && closed < .6 })
      })
      const {shift,high}=impulse(view.pending)
      trail.forEach((dots,i)=>{
        const c=view.cats[i]
        dots.forEach((dot,j)=>{
          dot.visible=!flying && c?.status==='sheet'
          if(!dot.visible)return
          const u=(j+1)/11
          const end=Math.max(1,Math.min(7,c.x+shift))
          const atWindow=high && (end===c.window || view.blankets.includes(end))
          const x=xOf(c.x)
          dot.position.set(mix(x,xOf(end),u),mix(sheetY(x,0,1,time,board)+.45,atWindow?openingY:1.04,u)+Math.sin(Math.PI*u)*(atWindow?.62:high?1.9:.26),mix(frontZ+.5,atWindow?wallZ+.72:frontZ,u))
        })
      })
      const arcs = events.filter(isArc)
      for (const [i, actor] of buttons.entries()) {
        const cat = board.cats[i]
        const root = actor.root
        root.visible = !!cat && cat.status !== 'saved'
        if (!root.visible || !cat) continue
        const offset = board.cats.some(c => c.status==='sheet' && cat.status==='sheet' && c.id !== cat.id && c.x === cat.x) ? (i === 0 ? -.46 : .46) : 0
        const arc = flying ? arcs.find(arc => arc.cat === cat.id) : null
        let x = xOf(cat.x) + offset, z = frontZ + .17 * i, y = sheetY(x, z - floorZ, load, time, board)
        let stretch = 1, lean = 0, yaw = -.16 + .34 * i, effort = .0, joy = .0
        if (cat.status === 'stuck') { y = 3.42; z = wallZ + .68 }
        if (arc) {
          const hit = events.find(e => (e.type === 'window' || e.type === 'blanket' || e.type === 'return') && e.cat === cat.id)
          const wall = events.some(e => e.type === 'wall' && e.cat === cat.id)
          const p = clamp((t - .17) / .56)
          const destination = xOf(arc.to) + (arcs.some(other => other.cat !== arc.cat && other.to === arc.to) ? (i === 0 ? -.46 : .46) : 0)
          x = mix(xOf(arc.from) + offset, destination, ease(p))
          if (wall) x += Math.sign(arc.intended - arc.to) * .84 * Math.sin(Math.PI * ease((t - .48) / .24))
          const targetZ = hit?.type === 'window' ? wallZ + .22 : hit?.type === 'blanket' ? wallZ + .83 : z
          const targetY = hit?.type === 'window' ? openingY - .40 : hit?.type === 'blanket' ? 3.28 : sheetY(destination, z - floorZ, load, time, board)
          const rise = Math.sin(Math.PI * p) * (arc.high ? 2.00 : .43)
          z = mix(z, targetZ, ease(p)) - Math.sin(Math.PI * p) * (arc.high ? (hit?.type === 'return' ? 1.10 : .16) : .65)
          y = mix(y, targetY, p) + rise
          if (hit?.type === 'window' && t > .73) { joy = 1; z -= .44 * ease((t - .73) / .17); root.visible = t < .88 }
          stretch = 1 + Math.sin(Math.PI * p) * .28 - .36 * Math.sin(Math.PI * clamp((t - .70) / .29)) - (t < .17 ? ease(t / .17) * .19 : 0)
          lean = Math.sign(arc.to - arc.from) * (.39 * Math.sin(Math.PI * p) - .17 * Math.sin(Math.PI * clamp((t - .71) / .22)))
          yaw = hit?.type === 'window' ? mix(yaw, Math.PI, ease((t - .50) / .24)) : yaw
          effort = .65 * Math.sin(Math.PI * p)
        }
        root.position.set(x, y, z)
        root.rotation.set(0, yaw, -lean)
        root.scale.set(.98 + .31 * (1 - stretch), .98 * stretch, .98)
        actor.pose(time - (arc ? .14 * Math.sin(Math.PI * t) : 0), effort, joy)
      }
      points.hidden = !settle || t < .79 || settle.points===0
      if (settle?.type === 'wave-end' && !points.hidden) points.textContent = '+' + settle.points
      s.render()
    }
  }
}
