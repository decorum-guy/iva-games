import * as T from 'three'
import { dragon } from '../actors'
import { batch, box, group, join, material, mesh, orb, poseAt, ring, rod, stage } from '../stage'
import { clamp, ease, mix } from '../runtime'
import type { Shot, Sound } from '../runtime'
import type { Event, Pattern, View } from './index'

const colors = { A: 0xe97515, B: 0x1862bb, C: 0x008250 }
const patterns = ['A', 'B', 'C'] as const
const spacing = 1.10
const slit = .20
const xOf = (i: number, gap: number | null) => (i - 3) * spacing + (gap === null ? 0 : i < gap ? -slit : slit)
const neckline = 1.92
const worker = (player: number) => player === 1 ? -1 : 1
const workY = 1.88, workZ = 1.64

export function workshop(host: HTMLElement) {
  const s = stage(host, { eye: [0, 6.3, 12], target: [0, 2.81, .1], width: 9.55, height: 7.56, sky: 0x422d2c, ground: 0xd99d82 })
  const { scene } = s
  const walnut = material(0x6c402e), timber = material(0xad7653)
  const tan = material(0xe6bf91), dark = material(0x50302d), brass = material(0xb58448, .52, .45)
  const steel = material(0xc4cad1, .65, .27), red = material(0x9e4444), cream = material(0xffedbb)
  const thread = { A: material(colors.A), B: material(colors.B), C: material(colors.C) }
  box(scene, walnut, 9.36, .60, 4.7, 0, .84, 1.15)
  box(scene, timber, 9.20, .09, 4.65, 0, 1.17, 1.15)
  box(scene, brass, 9.25, .055, 4.66, 0, 1.04, 1.15)
  box(scene, dark, 8.66, .13, 2.24, 0, 1.22, 1.65)
  for(const z of [.61,2.68]) for(let i=-21;i<=21;i++) box(scene, tan, .09,.03,.025,i*.197,1.30,z)
  for(const x of [-4.02,4.02]){
    box(scene, walnut,.45,1.21,.66,x,-.01,2.92)
    box(scene, brass,.53,.23,.7,x,-.35,2.92)
  }
  for(const x of [-4.19,-3.56,3.56,4.19]){
    const spool=group(scene,x,1.22,-.38)
    const wool=x<0?thread.B:thread.A
    const h=Math.abs(x)>4?1.06:.68
    mesh(spool,new T.CylinderGeometry(.24,.24,h,14),wool,0,h/2)
    for(const y of [0,h]) mesh(spool,new T.CylinderGeometry(.31,.31,.095,16),brass,0,y)
    for(let i=1;i<6;i++)ring(spool,wool,.24,.024,0,h*i/6).rotation.x=Math.PI/2
  }
  const rack = group(scene,0,5.65,-1.85)
  box(rack,walnut,5.3,.80,.15)
  for(const x of [-2.5,2.5])orb(rack,brass,.086,x,0,.12)
  const players = [1, 2].map(player => {
    const side = worker(player)
    box(scene, walnut,2.1,1.08,1.85,side*1.92,1.39,-1.10)
    box(scene, timber,2.18,.15,1.9,side*1.92,1.89,-1.10)
    box(scene, brass,2.15,.048,1.9,side*1.92,1.76,-1.10)
    const actor = dragon(player)
    actor.root.position.set(side * 1.92, 1.95, -.98)
    actor.root.rotation.y = -side * .28
    actor.root.scale.setScalar(2.07)
    scene.add(actor.root)

    const collar = group(scene, side * neckline, 3.17, .54)
    const hoop = ring(collar, brass, .39, .069)
    hoop.rotation.y = -side * .35
    box(collar, dark, .49, .75, .09, 0, -.31, -.05)
    const scarf = group(collar, 0, -.31, .12)
    const flame = group(collar, 0, .09, .32)
    for (let j = 0; j < 5; j++) {
      const tongue = mesh(flame, new T.ConeGeometry(.095, .29 + j * .036, 6), j % 2 ? cream : thread.A, (j - 2) * .085, j % 2 * .09)
      tongue.rotation.z = (j - 2) * -.29
    }
    return { actor, collar, scarf, flame }
  })

  const a = new T.Vector3(), b = new T.Vector3()
  function stitch(parent: T.Object3D, color: T.Material, x: number, z: number, xx: number, zz: number, height = .154) {
    a.set(x, height, z); b.set(xx, height, zz)
    join(rod(parent, color, .034), a, b)
  }
  function swatch(parent: T.Object3D, pattern: Pattern) {
    const model = group(parent)
    const wool = thread[pattern]
    box(model, wool, .89, .20, .99)
    const weave = batch(model, new T.CapsuleGeometry(.039, .104, 2, 5), wool,
      Array.from({ length: 35 }, (_, j) => {
        const pose = poseAt((j % 5 - 2) * .16, .098, (Math.floor(j / 5) - 3) * .133)
        pose.rotation.set(Math.PI / 2, 0, j % 2 ? .18 : -.18)
        return pose
      }))
    weave.castShadow = false
    if (pattern === 'A') {
      ring(model, cream, .16, .025, 0, .158).rotation.x = -Math.PI / 2
      for (let i = 0; i < 8; i++) {
        const theta = i * Math.PI / 4
        stitch(model, cream, Math.cos(theta) * .22, Math.sin(theta) * .22, Math.cos(theta) * .31, Math.sin(theta) * .31)
      }
    } else if (pattern === 'B') {
      for (const offset of [-.12, .12]) for (let i = 0; i < 6; i++) {
        stitch(model, cream, (i - 3) * .10, offset + Math.sin(i * 1.4) * .07, (i - 2) * .10, offset + Math.sin((i + 1) * 1.4) * .07)
      }
    } else {
      stitch(model, cream, 0, -.34, 0, .30)
      for (let i = 0; i < 3; i++) {
        const z = -.22 + i * .19
        stitch(model, cream, 0, z - .095, -.23, z + .10)
        stitch(model, cream, 0, z - .095, .23, z + .10)
      }
    }
    return model
  }
  function selector(parent: T.Object3D) {
    const tile = group(parent)
    const variants = patterns.map(pattern => swatch(tile, pattern))
    return { tile, show(pattern?: Pattern) {
      tile.visible = pattern !== undefined
      variants.forEach((model, i) => { model.visible = patterns[i] === pattern })
    } }
  }
  const main = Array.from({ length: 7 }, () => selector(scene))
  const next = Array.from({ length: 7 }, (_, i) => {
    const item = selector(scene)
    item.tile.position.set((i - 3) * .66, 5.65, -1.60)
    item.tile.rotation.x=1.26; item.tile.scale.setScalar(.70)
    return item
  })
  const scarves = players.map(({ scarf }) => {
    const item = selector(scarf)
    item.tile.rotation.x = Math.PI / 2
    item.tile.scale.set(.82, .88, .91)
    for (let j = -3; j <= 3; j++) box(scarf, cream, .025, .17, .04, j * .062, -.51, .065)
    return item
  })
  const scissors = group(scene)
  const blades = [-1, 1].map(side => {
    const hinge = group(scissors)
    const shape = new T.Shape()
    shape.moveTo(-.032, -.19); shape.lineTo(.084, -.19); shape.lineTo(.025, .68); shape.lineTo(-.04, .57); shape.closePath()
    const blade = mesh(hinge, new T.ExtrudeGeometry(shape, { depth: .046, bevelEnabled: false }), steel, 0, side * .037)
    blade.rotation.x = Math.PI / 2
    ring(hinge, red, .15, .047, 0, 0, .32).rotation.x = Math.PI / 2
    return hinge
  })
  orb(scissors, brass, .072)
  const pegs = Array.from({ length: 6 }, (_, i) =>
    mesh(scene, new T.CylinderGeometry(.045, .049, .028, 10), brass, (i - 2.5) * spacing, 1.33, 2.55))
  let sounded: Shot<View, Event> | null = null
  let soundStage = 0

  return {
    available: s.available, dispose: s.dispose,
    duration(shot: Shot<View, Event>) {
      return shot.events.some(e => e.type === 'sew') ? 1190 : shot.events.some(e => e.type === 'cut') ? 510 : 0
    },
    draw(view: View, shot: Shot<View, Event> | null, t: number, time: number, sound: Sound) {
      const events = shot?.events ?? []
      const cut = events.find(e => e.type === 'cut')
      const seams = events.filter(e => e.type === 'sew')
      const combined = cut?.type === 'cut' && seams.length > 0
      const cutT = combined ? clamp(t / .29) : t
      const sewT = combined ? clamp((t - .30) / .70) : t
      const activeCloth = shot && (seams.length ? sewT < .95 : cut?.type === 'cut' && cutT < .61) ? shot.before : view
      if (sounded !== shot) { sounded = shot; soundStage = 0 }
      if (cut?.type === 'cut' && cutT >= .61 && soundStage === 0) {
        soundStage = 1; sound.play('square', 184, 76, .079, .067); sound.play('triangle', 1260, 290, .071, .10)
      }
      if (seams.length && sewT >= .70 && soundStage < 2) {
        soundStage = 2
        sound.play('triangle', 178, 81, .16, .24)
        if (seams.some(seam => seam.bonus)) sound.play('sawtooth', 107, 212, .22, .081)
      }
      scissors.visible = !!cut && cutT < 1
      if (cut?.type === 'cut') {
        scissors.position.set((cut.gap - 3.5) * spacing, 1.89 + .56 * Math.abs(cutT - .61), mix(2.25, workZ, ease(cutT / .6)))
        const open = .56 * (1 - ease((cutT - .41) / .20)) + .27 * ease((cutT - .77) / .23)
        blades.forEach((blade, i) => { blade.rotation.y = (i * 2 - 1) * open })
      }
      pegs.forEach(peg => { peg.visible = activeCloth.gap === null && activeCloth.phase !== 'finished' })
      const ribbon = activeCloth.ribbon
      const visibleGap = combined && cutT >= .61 ? cut.gap : activeCloth.gap
      for (let i = 0; i < 7; i++) {
        const item = main[i]
        item.show(ribbon?.[i])
        item.tile.position.set(xOf(i, visibleGap), workY, workZ)
        item.tile.rotation.set(.79, 0, 0)
        item.tile.scale.set(1.18,1,1.20)
        if (seams.length && sewT < .95 && shot && (!combined || t >= .30)) {
          const gap = shot.before.gap ?? (cut?.type === 'cut' ? cut.gap : 3)
          const side = i < gap ? 'left' : 'right'
          const seam = seams.find(e => e.side === side)
          if (!seam) continue
          const towards = worker(seam.player)
          const offset = side === 'left' ? gap - i - 1 : i - gap
          const k = ease(sewT / .70)
          item.tile.position.set(
            mix(xOf(i, gap), towards * neckline, k),
            mix(workY, 2.89 - offset * .36, k) + Math.sin(Math.PI * k) * (.53 + offset * .19),
            mix(workZ, .69, k))
          item.tile.rotation.x = mix(.79, Math.PI / 2, k)
          item.tile.rotation.z = towards * Math.sin(k * Math.PI) * .19
          item.tile.scale.setScalar(mix(1.18, .72, k) * (1 - .18 * ease((sewT - .77) / .18)))
          item.tile.visible = offset < 3 || sewT < .80
        }
      }
      rack.visible=!!(shot && seams.length && sewT < .95 ? shot.before.next : view.next)
      next.forEach((item, i) => item.show((shot && seams.length && sewT < .95 ? shot.before.next : view.next)?.[i]))
      for (const [i, p] of players.entries()) {
        const seam = seams.find(e => e.player === i + 1)
        const comes = seam ? Math.sin(Math.PI * clamp(sewT / .88)) : 0
        const joy = seam?.bonus ? ease((sewT - .68) / .13) * (1 - ease((sewT - .86) / .14)) : 0
        p.actor.root.position.x = worker(i + 1) * (1.92 - .25 * comes)
        p.actor.root.rotation.z = worker(i + 1) * .14 * comes
        p.actor.pose(time, clamp(comes * .53), joy)
        scarves[i].show(seam && sewT < .74 ? seam.before : view.ends[i])
        p.scarf.rotation.z = .074 * Math.sin(time * 2.3 + i) + .16 * comes
        p.flame.visible = !!seam?.bonus && sewT >= .70 && sewT < .93
        p.flame.scale.setScalar(.2 + .85 * Math.sin(Math.PI * clamp((sewT - .70) / .23)))
      }
      s.render()
    }
  }
}
