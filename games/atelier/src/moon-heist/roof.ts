import * as T from 'three'
import { mouse } from '../actors'
import { batch, box, group, join, material, mesh, orb, poseAt, ring, rod, seatColor, stage } from '../stage'
import { clamp, ease, mix } from '../runtime'
import type { Shot, Sound } from '../runtime'
import type { Event, View } from './index'

const world = (n: number) => n - 6
const dx = [1, 0, -1, 0]
const dz = [0, 1, 0, -1]
function starGeometry() {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.17 : 0.37
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y)
  }
  shape.closePath()
  return new T.ExtrudeGeometry(shape, { depth: 0.09, bevelThickness: 0.026, bevelSize: 0.027, bevelSegments: 1, steps: 1 })
}

// Offset only the miniatures sharing a tile. Hooks, shadows and scoring keep their grid coordinates.
function seatOffset(view:View, id:number){
  const at=view.mice[id-1]?.at
  const shared=view.mice.filter(m=>m.at.x===at?.x && m.at.y===at?.y)
  const slot=shared.findIndex(m=>m.id===id)
  if(shared.length<2)return [0,0,1]
  return [(slot%2-.5)*.57,shared.length>2 ? Math.floor(slot/2)*.47-.235 : 0,shared.length>2?.52:.64]
}

export function roof(host: HTMLElement) {
  const s = stage(host, { eye: [0, 20, 14], target: [0, 0, -0.25], width: 12.7, height: 12.45, sky: 0x15172e, ground: 0x605291 })
  const { scene } = s
  const ink = material(0x22263d), edge = material(0x36446b), slate = material(0x253467)
  const shades = [slate, material(0x263967), material(0x304371)]
  const gold = material(0xffbf4c, 0.37, 0.39)
  const brass = material(0xaf7545, 0.55, 0.44)
  const amber = new T.MeshStandardMaterial({ color: 0xffca6a, emissive: 0xcd5e25, emissiveIntensity: 0.65 })
  box(scene, ink, 11.8, 1.1, 11.7, 0, -0.62)
  box(scene, edge, 12.0, 0.13, 11.9, 0, -0.11)
  for (let layer = 0; layer < 3; layer++) {
    const poses: T.Object3D[] = []
    for (let y = 1; y <= 11; y++) for (let x = 1; x <= 11; x++) {
      if ((y * 13 + x * 17 + x * y) % 3 === layer) poses.push(poseAt(world(x), -0.014, world(y)))
    }
    batch(scene, new T.BoxGeometry(0.953, 0.075, 0.95), shades[layer], poses)
  }
  for (const side of [-1, 1]) {
    box(scene, brass, 0.045, 0.075, 11.55, 5.69 * side, -0.02)
    box(scene, edge, 11.8, 0.11, 0.15, 0, -0.05, 5.69 * side)
  }
  for (let i = -5; i <= 5; i++) {
    box(scene, amber, .55, .40, .06, i * 1.03, -.56, 5.87)
    box(scene, ink, .045, .44, .08, i * 1.03, -.56, 5.91)
  }
  const disc = group(scene, 0, 0.03, -6.19)
  mesh(disc, new T.CylinderGeometry(.85, .88, .24, 40), brass)
  mesh(disc, new T.CylinderGeometry(.74, .74, .255, 40), amber)
  const teeth = Array.from({ length: 20 }, (_, i) => {
    const a = i * Math.PI / 10
    return poseAt(Math.sin(a) * .86, 0, Math.cos(a) * .86, a)
  })
  batch(disc, new T.BoxGeometry(.11, .16, .18), gold, teeth)
  box(disc, brass, .13, .09, .64, 0, .13, .26)
  const discRim = ring(disc, gold, .61, .022, 0, .133)
  discRim.rotation.x = -Math.PI / 2
  for (let i = 0; i < 3; i++) {
    const r = .11 + .033 * i
    mesh(disc, new T.CylinderGeometry(r, r, .015, 12), gold, -.42 + .23 * i, .137, .1 * (i % 2))
  }
  const puppets = Array.from({ length: 4 }, (_, i) => {
    const seat = i + 1
    const actor = mouse(seat)
    const base = group(scene)
    base.add(actor.root)
    const color = material(seatColor(seat))
    const rim = ring(base, color, i === 0 ? .40 : .33, .035, 0, .046)
    rim.rotation.x = -Math.PI / 2
    const ribbon = group(scene)
    const shade = mesh(ribbon, new T.PlaneGeometry(.38, 1), new T.MeshBasicMaterial({ color: 0x16192e, transparent: true, opacity: .74, depthWrite: false }), 0, .032, 1.65)
    shade.rotation.x = -Math.PI / 2; shade.scale.y = 2.8
    for (let j = 0; j < 8; j++) box(ribbon, color, .085, .018, .09, j % 2 ? .16 : -.16, .042, .40 + j * .32)
    const paw = orb(ribbon, color, .23, 0, .053, 3)
    paw.scale.set(1, .13, 1)
    for (const x of [-.13, 0, .13]) orb(ribbon, color, .056, x, .062, 3.20).scale.y = .3
    return { actor, base, ribbon }
  })
  const starShape = starGeometry()
  const silver = material(0xc9dfff, .22,.48)
  gold.emissive.setHex(0x9a4602)
  const halo = new T.MeshBasicMaterial({color:0xffe98a, transparent:true,opacity:.8})
  const beacon = ring(scene,halo,.42,.028)
  beacon.rotation.x=-Math.PI/2
  const stars = Array.from({ length: 4 }, () => {
    const stand = group(scene)
    const hook = ring(stand, brass, .26, .036, 0, .12)
    hook.rotation.x = -Math.PI / 2
    const prize = mesh(scene, starShape, gold)
    const cord = Array.from({ length: 8 }, (_, i) => rod(scene, i % 2 ? amber : brass, .023))
    const knots = Array.from({ length: 3 }, () => orb(scene, amber, .064))
    return { stand, prize, cord, knots }
  })
  const previews = Array.from({ length: 4 }, () => {
    const mark = ring(scene, material(0x8c9aca), .16, .028)
    mark.rotation.x = -Math.PI / 2
    return mark
  })
  let sounded: Shot<View, Event> | null = null
  const a = new T.Vector3(), b = new T.Vector3()
  return {
    available: s.available, dispose: s.dispose,
    duration: (shot: Shot<View, Event>) => shot.events.length ? 460 : 0,
    draw(view: View, shot: Shot<View, Event> | null, t: number, time: number, sound: Sound) {
      const prior = shot?.before ?? view
      const board = t < .94 && shot ? prior : view
      const events = shot?.events ?? []
      const turn = events.find(e => e.type === 'turn')
      const aim = turn?.type === 'turn' && t < 1 ? turn.from + ease(t / .57) : view.direction
      disc.rotation.y = -aim * Math.PI / 2
      if (shot && t >= .70 && sounded !== shot) {
        sounded = shot
        if (events.some(e => e.type === 'pay')) sound.play('sine', 740, 1210, .19)
        else if (events.some(e => e.type === 'break')) sound.play('triangle', 460, 96, .12)
        else if (events.some(e => e.type === 'attach' || e.type === 'pull' || e.type === 'turn')) sound.play('triangle', 286, 505, .10, .12)
        else if (events.some(e => e.type === 'wall')) sound.play('triangle', 125, 65, .095)
      }
      for (const [i, p] of puppets.entries()) {
        const m = view.mice[i]
        p.base.visible = p.ribbon.visible = !!m
        if (!m) continue
        const move = events.find(e => (e.type === 'move' || e.type === 'wall') && e.mouse === m.id)
        const pay = events.find(e => e.type === 'pay' && e.awards.some(a => a.mouse === m.id))
        const attach = events.find(e => e.type === 'attach' && e.owner === m.id)
        const effort = move && t < .63 ? Math.sin(Math.PI * clamp(t / .63)) : 0
        const from = prior.mice[i]?.at ?? m.at
        const progress = ease(t / .62)
        let x = mix(from.x, m.at.x, progress), y = mix(from.y, m.at.y, progress)
        if (move?.type === 'wall') { x += (move.to.x - x) * effort * .17; y += (move.to.y - y) * effort * .17 }
        const pull = events.find(e => e.type === 'pull' && e.owner === m.id)
        const weight = (pull || attach) && !pay ? Math.sin(Math.PI * t) * .14 : 0
        const before=seatOffset(prior,m.id),after=seatOffset(view,m.id)
        p.base.scale.setScalar(mix(before[2],after[2],progress))
        p.base.position.set(world(x) - dx[view.direction] * weight + mix(before[0],after[0],progress), .04, world(y) - dz[view.direction] * weight + mix(before[1],after[1],progress))
        const reach = [11-x,11-y,x-1,y-1][view.direction]
        p.ribbon.scale.z = turn && t<.58 ? 1 : Math.min(1,(reach+.36)/3.35)
        p.ribbon.position.set(world(x), 0, world(y))
        p.ribbon.rotation.y = Math.PI / 2 - aim * Math.PI / 2
        p.actor.root.rotation.y = effort * (move && (move.type === 'move' || move.type === 'wall') ? (move.to.x - move.from.x) * .68 : 0)
        p.actor.root.rotation.z = dx[view.direction] * weight
        p.actor.root.scale.setScalar(.91)
        p.actor.pose(time, clamp(effort + weight * 2), pay ? ease((t - .62) / .22) : 0)
      }
      beacon.visible=false
      for (const [i, visual] of stars.entries()) {
        const star = board.stars[i]
        const { stand, prize, cord, knots } = visual
        stand.visible = !!star
        prize.visible = !!star && star.status !== 'paid'
        cord.forEach(part => { part.visible = false }); knots.forEach(k => { k.visible = false })
        if (!star) continue
        prize.material = star.points===3 ? gold : silver
        if(star.points===3 && star.status==='hook'){
          beacon.visible=true
          beacon.position.set(world(star.at.x),.08,world(star.at.y))
          beacon.scale.setScalar(1+.12*Math.sin(time*4))
        }
        stand.position.set(world(star.hook.x), 0, world(star.hook.y))
        let x = star.at.x, y = star.at.y, height = .52
        const pull = events.find(e => e.type === 'pull' && e.star === star.id)
        const arc = events.find(e => e.type === 'arc' && e.star === star.id)
        const snap = events.find(e => e.type === 'break' && e.star === star.id)
        const payment = events.find(e => e.type === 'pay' && e.star === star.id)
        const attach = events.find(e => e.type === 'attach' && e.star === star.id)
        if (t < 1 && pull?.type === 'pull') {
          const progress = ease((t - (arc ? .51 : 0)) / (arc ? .24 : .74))
          x = mix(pull.via.x, pull.to.x, progress); y = mix(pull.via.y, pull.to.y, progress)
          if (arc?.type === 'arc' && t < .51) {
            const angle = Math.atan2(arc.from.y - arc.center.y, arc.from.x - arc.center.x) + ease(t / .51) * Math.PI / 2
            const radius = Math.hypot(arc.from.x - arc.center.x, arc.from.y - arc.center.y)
            x = arc.center.x + Math.cos(angle) * radius; y = arc.center.y + Math.sin(angle) * radius
            height += Math.sin(t / .51 * Math.PI) * .84
          }
        }
        if (t < 1 && snap?.type === 'break' && t > (snap.reason === 'step' ? .36 : .73)) {
          const progress = ease((t - (snap.reason === 'step' ? .36 : .73)) / (snap.reason === 'step' ? .64 : .27))
          x = mix(snap.from.x, snap.hook.x, progress); y = mix(snap.from.y, snap.hook.y, progress)
          height += Math.sin(progress * Math.PI) * .52
          prize.visible = true
        }
        if (payment?.type === 'pay' && t >= .74 && t < .99) {
          const k = ease((t - .74) / .25)
          x = payment.at.x; y = payment.at.y; height = mix(.52, .36, k)
          prize.visible = true
          prize.scale.setScalar(Math.max(.08, 1 - k))
        } else prize.scale.setScalar(star.points === 3 ? 1 : .77)
        prize.position.set(world(x), height, world(y))
        prize.rotation.set(-.67, Math.sin(time * 2 + i) * .21, .16 + time * .31)
        const owner = star.status === 'thread' ? star.owner : attach?.type === 'attach' && t > .32 ? attach.owner : null
        if (owner === null || snap?.type === 'break' && t > (snap.reason === 'step' ? .36 : .73) || payment && t > .75) continue
        const origin = puppets[owner - 1].base.position
        let n = star.status === 'thread' ? star.distance : 3
        if (pull?.type === 'pull' && t > .62) n = pull.distance
        for (let j = 0; j < cord.length; j++) {
          const u = j / cord.length, v = (j + 1) / cord.length
          a.set(mix(origin.x, prize.position.x, u), mix(.36, height, u) + .045 * Math.sin(j * 1.8), mix(origin.z + .13, prize.position.z, u))
          b.set(mix(origin.x, prize.position.x, v), mix(.36, height, v) + .045 * Math.sin((j + 1) * 1.8), mix(origin.z + .13, prize.position.z, v))
          cord[j].visible = true
          join(cord[j], a, b)
        }
        for (let j = 0; j < n; j++) {
          const u = (j + 1) / (n + 1)
          knots[j].visible = true
          knots[j].position.set(mix(origin.x, prize.position.x, u), mix(.36, height, u), mix(origin.z + .13, prize.position.z, u))
        }
      }
      previews.forEach((mark, i) => {
        const hook = view.next?.[i]
        mark.visible = !!hook
        if (hook) mark.position.set(world(hook.at.x), .05, world(hook.at.y))
      })
      s.render()
    }
  }
}
