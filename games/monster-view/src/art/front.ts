import type { Object3D } from 'three'
import { fountain } from '../core/board'
import { head } from '../core/city'
import { Kit, brass, dark, ivory, group, pi, type XYZ } from './kit'
import { contacts, ramp, thump } from './motion'
import type { Snapshot } from './stage'

// The ice cream cart rolls on the near parapet, outside all 25 hit polygons. Its
// bell, parasol and vendor react to the same impacts as the city.
const aqua = '#168582', mint = '#89e2c4', terracotta = '#aa4736', red = '#ee5639'

function iceCream(parent: Object3D) {
  const cart = group('Gelateria', parent, [0,0.008,2.669])
  const chassis = new Kit()
  chassis.block(aqua,[0,0.093,0],[0.436,0.044,0.182],0.014)
  chassis.block(terracotta,[0,0.075,0],[0.468,0.039,0.183],0.012)
  chassis.block(mint,[0.073,0.146,0],[0.284,0.112,0.202],0.018)
  for (const z of [-1,1]) {
    chassis.block(ivory,[0.074,0.141,z*0.102],[0.242,0.07,0.01],0.004)
    for (let j = -2; j < 3; j++) {
      const x = 0.075 + j*0.042
      chassis.block(j % 2 ? red : aqua,[x,0.142,z*0.108],[0.02,0.056,0.006])
    }
    chassis.barrel(brass,[0.162,0.26,z*0.077],0.009,0.012,0.19,7)
    chassis.block(dark,[-0.156,0.12,z*0.079],[0.151,0.015,0.024])
  }
  chassis.block(ivory,[0.071,0.2,0],[0.298,0.024,0.209],0.009)
  for (let i = 0; i < 3; i++) {
    const x = 0.053 + 0.067*(i-1)
    chassis.barrel('#d78b3e',[x,0.243,0.038],0.026,0.004,0.079,8)
    chassis.bead([red,'#fff6be',aqua][i],[x,0.288,0.038],[0.036,0.036,0.036])
  }
  chassis.barrel('#ffc052',[0.234,0.134,0],0.031,0.03,0.028,10,[0,0,-pi/2])
  chassis.bead('#fff3bc',[0.252,0.134,0],[0.015,0.023,0.023])
  chassis.mesh('Counter', cart)

  const wheels = [-1,1].map((s) => {
    const w = new Kit()
    w.line('#552c33',[0,0,-0.109],[0,0,0.109],0.017)
    for (const a of [-1,1]) {
      const z = a*0.104
      w.ring(dark,[0,0,z],0.054,0.013)
      w.ring(ivory,[0,0,z],0.044,0.006)
      for (let j = 0; j < 3; j++) {
        const x = Math.sin(j*pi/3)*0.043, y = Math.cos(j*pi/3)*0.043
        w.line(red,[x,y,z],[-x,-y,z],0.006,5)
      }
      w.bead(brass,[0,0,z],[0.019,0.019,0.019])
    }
    return w.mesh('Pair of wheels',cart,[s*0.147,0.064,0])
  })
  const awning = new Kit()
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.046, colour = i % 2 ? red : ivory
    for (const side of [-1,1]) {
      awning.block(colour,[x,0.018,side*0.067],[0.046,0.024,0.145],0,[side*0.364,0,0])
      awning.bead(colour,[x,-0.014,side*0.134],[0.025,0.025,0.011])
    }
  }
  awning.barrel(brass,[0,0.065,0],0.009,0.011,0.055,7)
  awning.bead(red,[0,0.114,0],[0.032,0.033,0.032])
  const top = awning.mesh('Scalloped canopy',cart,[0.073,0.349,0])
  const porter = new Kit()
  const skin = '#cf7d4a'
  porter.bead(ivory,[0,0.039,0],[0.061,0.083,0.052])
  porter.bead(red,[0,0.092,0],[0.051,0.017,0.052])
  porter.bead(skin,[0.005,0.137,0],[0.064,0.062,0.054])
  porter.bead('#77362d',[-0.02,0.16,0],[0.062,0.06,0.063])
  for (const s of [-1,1]) {
    porter.bead(dark,[0.05,0.143,s*0.032],[0.007,0.009,0.009])
    porter.line(skin,[0,0.063,s*0.048],[0.072,0.105,s*0.064],0.013)
  }
  porter.barrel(ivory,[0,0.199,0],0.077,0.076,0.012,14)
  porter.barrel(brass,[0,0.231,0],0.062,0.053,0.052,12)
  const vendor = porter.mesh('Conductor',cart,[-0.142,0.134,0])
  const bell = new Kit()
    .barrel(brass,[0,-0.031,0],0.014,0.033,0.049,10)
    .bead(terracotta,[0,-0.057,0],[0.009,0.013,0.009]).mesh('Bell',top,[0.143,0,-0.015])

  return (time: number, jolt: number) => {
    const phase = time * 0.137 - 0.46
    const x = Math.sin(phase)*2.137
    cart.position.x = x
    cart.rotation.y = (1-Math.tanh(12*Math.cos(phase)))*pi/2
    const leg = Math.floor((phase + pi/2)/pi)
    const roll = 2*leg*2.137 + (leg%2 ? -x : x)
    for (const w of wheels) w.rotation.z = -roll/0.067
    const wobble = Math.sin(roll*2*pi/0.265)
    vendor.rotation.z = -0.024 + 0.035*wobble + 0.13*jolt
    top.rotation.z = 0.016*wobble - 0.099*jolt
    bell.rotation.z = 0.151*wobble + 0.56*jolt
  }
}

function promenade(parent: Object3D) {
  const edge = new Kit(), lights = new Kit()
  // The south edge is the cart's track. Only the east edge has seats.
  for (const z of [-1.57,-0.51,0.51,1.57]) {
    const x = 2.657
    if (Math.abs(z) < 1) {
      for (const sign of [-1,1]) {
        edge.block(aqua,[x,0.038,z+sign*0.128],[0.146,0.074,0.024])
        edge.block(aqua,[x-0.058,0.095,z+sign*0.128],[0.023,0.179,0.023],0,[0,0,0.162])
      }
      for (let j = -1; j <= 1; j++) {
        edge.block(j===0 ? '#e19c4b' : '#ffc472',[x+j*0.05,0.081,z],[0.042,0.021,0.375])
        edge.block(j===0 ? '#d88143' : '#f8aa4d',[x-0.074-j*0.005,0.142+j*0.032,z],
          [0.018,0.028,0.375],0,[0,0,0.162])
      }
    } else {
      edge.barrel(dark,[x,0.036,z],0.033,0.049,0.078,9)
      edge.barrel(aqua,[x,0.177,z],0.016,0.026,0.285,9)
      edge.barrel(brass,[x,0.307,z],0.057,0.014,0.044,10)
      lights.bead('#fff7bb',[x,0.365,z],[0.063,0.061,0.063])
      edge.barrel(dark,[x,0.415,z],0.022,0.071,0.053,10)
      edge.bead(brass,[x,0.447,z],[0.013,0.019,0.013])
    }
    for (const side of [-1,1]) {
      const centre = z + side * 0.294
      edge.barrel(terracotta,[x,0.053,centre],0.073,0.055,0.104,9)
      edge.barrel('#e89549',[x,0.096,centre],0.081,0.077,0.027,10)
      for (let k = 0; k < 5; k++) {
        const a = k*pi*0.4 + z
        const u = x + Math.sin(a)*0.051, v = centre+Math.cos(a)*0.052
        edge.bead(k%2?'#30785b':'#8cba42',[u,0.139,v],[0.043,0.071,0.04],[0,a,-0.32])
        if (k%2) edge.bead(side>0?red:brass,[u,0.194,v],[0.026,0.029,0.026])
      }
    }
  }
  for (const z of [2.609,2.733]) edge.block('#b47e57',[0,0.005,z],[4.677,0.007,0.018])
  edge.mesh('Sea garden',parent)
  const bulbs = lights.mesh('Lanterns',parent)
  bulbs.castShadow = false
  bulbs.material.emissive.set('#ffca64')
  return (dusk: boolean) => { bulbs.material.emissiveIntensity = dusk ? 2.26 : 0.53 }
}

function spouts(parent: Object3D) {
  const stone = new Kit(), jets = new Kit(), splash = new Kit()
  for (let i=0; i<12; i++) {
    const a = i*pi/6
    const at = (radius:number,y:number): XYZ => [radius*Math.sin(a),y,radius*Math.cos(a)]
    stone.block(i%2?'#4fafa9':'#71d0c3',at(0.35,0.068),[0.14,0.024,0.053],0,[0,a,0])
    if (i%2) continue
    const spray = (u:number) => at(0.04+0.211*u, 0.151*(1-u*u)+0.129*Math.sin(pi*u))
    for (let j=0;j<8;j++) {
      jets.line('#b8fff5',spray(j/8),spray((j+1)/8),0.012,5)
      if (j===5) jets.bead('#f2ffff',spray(j/8),[0.019,0.014,0.016])
    }
    splash.bead('#fffdea',at(0.242,0.013),[0.042,0.012,0.029])
    splash.bead('#c2faff',at(0.264,0.054),[0.013,0.027,0.013])
  }
  stone.mesh('Glazed fountain lip',parent)
  jets.barrel('#59ddeb',[0,0.136,0],0.022,0.049,0.273,11)
  jets.bead('#dafff5',[0,0.299,0],[0.03,0.047,0.03])
  const water = jets.mesh('Fountain spray',parent,[0,0.075,0])
  const drops = splash.mesh('Water beads',parent,[0,0.069,0])
  drops.castShadow = water.castShadow = false
  return (s:Snapshot,t:number) => {
    const start = head(s.city) === fountain
    const arrives = s.time<0 ? -1 : s.path.indexOf(fountain)
    const departing = start ? ramp(s.time,contacts[0]+380,contacts[0]+1070) : 1
    const fill = departing*(arrives<0 ? 1 : 1-ramp(s.time,contacts[arrives]-530,contacts[arrives]-187))
    water.visible = drops.visible = fill>0.04 && !s.offers.some((b) => b.tile===fountain)
    if (!water.visible) return
    water.scale.y = (0.82 + 0.163*Math.sin(2.55*t))*fill
    water.rotation.y = t*0.311
    drops.rotation.y = water.rotation.y
    drops.scale.y = (0.78 + 0.54*Math.sin(t*7.14))*fill
  }
}

export function seaFront(parent: Object3D) {
  const cart = iceCream(parent)
  const lamps = promenade(parent)
  const spray = spouts(parent)
  return (s: Snapshot, seconds: number) => {
    const t = s.reduced ? 0 : seconds
    const jolt = s.reduced ? 0 : contacts.reduce((sum,ms) => sum + thump(s.time-ms-78,212,51),0)
    cart(t,jolt)
    lamps(!!s.night)
    spray(s,t)
  }
}
