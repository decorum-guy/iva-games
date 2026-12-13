import {
  T,
  box,
  ball,
  group,
  lights,
  point,
  ring,
  bake,
  plate,
  lit,
  brass,
  cone,
  pi,
  canvas,
  finish,
  halo,
  shade,
  clean,
  print,
  seatColors,
  clamp,
  ease,
  snap,
  type Build,
} from '../atelier'
import { skyport } from './orbit'
const pearl = '#ebd9b6',
  night = '#142237',
  ink = '#0d192e',
  orange = '#df491b'
const flight: Build = (s, master) => {
  const flyby = skyport(s)
  lights(s, '#e1f3ff', '#e6894a', 1.31, '#ffecb6', [-9, 9, 5], 2.08, 13)
  s.environmentIntensity = 0.68
  const frame = group(s),
    iron = brass('#687d91'),
    silver = brass('#dbe2e4'),
    alloy = finish('#213c55', 0.3, 0.54),
    amber = lit('#ffad45'),
    blue = lit('#79ecff')
  // Enamel pressure ribs, structural joins and runway lamps.
  for (const side of [-1, 1]) {
    const arch = group(frame, side * 7.9, 3, -4.95)
    arch.rotation.z = side * 0.29
    box(arch, alloy, 0, 0, 0, 1.9, 16, 2, 0.29)
    box(arch, pearl, -side * 0.73, 0, 0.13, 0.69, 15, 2.2, 0.22)
    box(arch, ink, -side * 0.69, 0, 1.27, 0.28, 14, 0.11, 0.056)
    for (let j = 0; j < 14; j++) {
      const y = j - 6.5
      box(arch, j % 3 ? blue : amber, -side * 0.69, y, 1.32, 0.095, 0.73, 0.021)
      box(arch, iron, 0.12, y, 1.13, 0.91, 0.94, 0.18, 0.074)
      for (const x of [-0.23, 0.46])
        for (const dy of [-0.32, 0.32]) ball(arch, night, x, y + dy, 1.23, 0.041, 0.045, 0.02, 8)
    }
    const pod = group(frame, side * 7.38, 1.6, -2.05)
    pod.rotation.y = -side * 0.6
    box(pod, alloy, 0, 0, 0, 3.8, 5.9, 3, 0.32)
    box(pod, '#6a848e', 0, 0.112, 1.41, 3.32, 5.21, 0.65, 0.25)
    box(pod, ink, 0, 1.1, 1.73, 2.94, 1.85, 0.22, 0.11)
    print(pod, side === 1 ? 'GATE  07' : 'ORBITAL', 0, 1.55, 1.855, 2.35, 0.47, '#ffa347')
    print(pod, side === 1 ? 'BOARDING' : 'IV · 720', 0, 0.92, 1.855, 2.13, 0.38, '#91e0ef')
    for (let j = 0; j < 11; j++)
      box(pod, j % 3 ? amber : blue, -1.14 + 0.222 * j, 0.51, 1.88, 0.17, 0.052, 0.04)
    for (let j = 0; j < 7; j++) box(pod, night, 0, -0.27 - j * 0.21, 1.79, 2.54, 0.114, 0.08, 0.034)
  }
  for (const i of [0, 1, 2]) {
    ring(frame, i === 1 ? silver : alloy, 0, 1, -5.7, 7.44 + i * 0.27, 0.165, pi, 80).scale.x = 1.08
  }
  for (const y of [0.5, 6.91]) {
    box(frame, alloy, 0, y, -5.5, 26, 1.56, 1.2, 0.19)
    box(frame, iron, 0, y - 0.06, -4.85, 26, 1.07, 0.3, 0.15)
    box(frame, blue, 0, y - 0.53, -4.57, 26, 0.056, 0.075)
  }
  const track = group(frame, 0, 0.69, 0.08)
  box(track, night, 0, -0.53, 0, 23, 1.94, 3.64, 0.18)
  for (let j = 0; j < 52; j++) {
    const x = (j - 25.5) * 0.394
    cone(track, j % 5 ? iron : silver, x, 0.52, 0, 0.179, 3.32, 0.179, 14).rotation.x = pi / 2
  }
  for (const i of [-1, 1]) {
    box(track, pearl, 0, 0.38, i * 1.72, 24, 0.38, 0.27, 0.11)
    box(track, iron, 0, 0.59, i * 1.72, 25, 0.097, 0.15)
    box(track, orange, 0, 0.14, i * 1.77, 25, 0.119, 0.11)
  }
  for (let j = -9; j <= 9; j++) {
    box(track, j % 2 ? amber : iron, j * 0.716, -0.16, 1.83, 0.48, 0.078, 0.049)
    for (const y of [0.31, 0.44]) ball(track, alloy, j * 0.776, y, 1.86, 0.037, 0.036, 0.01, 8)
  }
  const meter = group(s, 0, 0.737, 2.09)
  box(meter, alloy, 0, -0.74, 0, 4.14, 1.38, 0.35, 0.175)
  box(meter, pearl, 0, -0.33, 0, 3.627, 1.771, 0.45, 0.26)
  ring(meter, iron, 0, -0.49, 0.227, 1.334, 0.11, pi).scale.y = 0.866
  const dial = canvas(768, 320, (g) => {
    g.fillStyle = '#efe2b6'
    g.beginPath()
    g.ellipse(384, 320, 369, 304, 0, pi, 2 * pi)
    g.fill()
    for (let j = 0; j < 41; j++) {
      const a = pi * (j / 40 + 1)
      g.strokeStyle = j < 31 ? '#263248' : '#c44721'
      g.lineWidth = j % 5 ? 3 : 7
      g.beginPath()
      g.moveTo(384 + Math.cos(a) * 351, 314 + Math.sin(a) * 286)
      g.lineTo(384 + Math.cos(a) * (j % 5 ? 331 : 297), 314 + Math.sin(a) * (j % 5 ? 267 : 238))
      g.stroke()
    }
  })
  plate(meter, new T.MeshBasicMaterial({ map: dial, transparent: true }), 0, 0.081, 0.345, 2.68, 1.13)
  const needle = group(meter, 0, -0.44, 0.394)
  box(needle, orange, 0, 0.486, 0, 0.045, 0.95, 0.061, 0.014)
  ball(needle, night, 0, 0, 0, 0.093)
  const cargo = group(s),
    loss: T.Group[] = [],
    handles: T.Group[] = []
  let last = ''
  const ready = point(s, '#45e9ff', 0, 2.62, -2.27, 8.5, 8)
  point(s, '#ffb458', -4.1, 3.41, 2.43, 4.2, 6)
  for (const i of [-1, 1]) halo(frame, 6.6 * i, 5.12, -4.28, 1.36, '#ffb459', 0.74)
  bake(frame)
  // Two articulated weighing claws live at each conveyor station.
  const scales: { deck: T.Group; left: T.Group; right: T.Group; led: T.MeshBasicMaterial; shadow: T.Mesh }[] =
    []
  const tags: T.Group[] = []
  const scan = group(s)
  box(scan, blue, 0, 0, 0, 0.038, 2.1, 0.035)
  for (const z of [-0.04, 0.04]) box(scan, pearl, 0, 1.08, z, 0.19, 0.16, 0.12, 0.02)
  const line = halo(scan, 0, 0.04, 0, 1.55, '#1cfaff', 0.67)
  const keyLight = point(scan, '#5feafd', 0, 0.23, 0.15, 1.45, 3)

  return {
    focus: [0, 2.92, -0.47],
    eye: [0, 5.18, 16],
    span: 7.69,
    width: 12.35,
    drift: 0.38,
    update(v) {
      const n = v?.seats.length ?? 3,
        key = (v?.step ?? 0) + '/' + n
      if (last === key) return
      last = key
      // GLB is shared and removed before disposing the per-flight labels and hardware.
      for (const m of handles) {
        m.removeFromParent()
        m.traverse((o) => {
          if (o instanceof T.Mesh && o.material.name === 'hide') o.material.dispose()
        })
      }
      handles.length = loss.length = 0
      clean(cargo)
      tags.length = scales.length = 0
      for (let i = 0; i < n; i++) {
        const stand = group(cargo),
          bundle = group(stand)
        stand.position.x = (i - (n - 1) / 2) * (v ? Math.min(3, 11.44 / n) : 3.5)
        const size = v ? Math.min(1.16, 4.68 / n) : i === 1 ? 1.54 : 1.04
        stand.scale.setScalar(size)
        const deck = group(stand, 0, 1.405 / size, 0)
        box(deck, alloy, 0, 0.095, 0, 2.46, 0.195, 1.47, 0.07)
        const led = lit('#60dce7')
        box(deck, led, 0, 0.103, 0.75, 1.31, 0.048, 0.03)
        const claws = [-1, 1].map((side) => {
          const pivot = group(deck, side * 1.206, 0.13, 0)
          for (const z of [-0.49, 0.49]) {
            box(pivot, orange, 0, 0.29, z, 0.097, 0.61, 0.115, 0.04)
            box(pivot, silver, -side * 0.068, 0.58, z, 0.21, 0.131, 0.17, 0.054)
            cone(pivot, iron, 0, 0.048, z, 0.095, 0.173, 0.095, 10).rotation.x = pi / 2
          }
          box(pivot, orange, 0, 0.342, 0, 0.11, 0.08, 1.04)
          return pivot
        })
        const shadow = shade(deck, 0, 0.2, 0, 2.9, 1.59)
        scales.push({ deck, left: claws[0], right: claws[1], led, shadow })
        bundle.position.y = 1.405 / size + 0.2
        const model = master.clone()
        bundle.add(model)
        handles.push(model)
        model.traverse((m) => {
          if (m instanceof T.Mesh && m.material.name === 'hide') {
            const mat = m.material.clone()
            mat.color.set(['#bd6428', '#146769', '#a82a24', '#3c5a9c', '#4f662a', '#a03e73'][i])
            m.material = mat
          }
        })
        const tag = group(bundle, 0.74, 1.48, 0.57)
        const ribbon = seatColors[i]
        box(tag, ribbon, 0, -0.29, 0, 0.31, 0.59, 0.041, 0.018)
        box(tag, pearl, 0, -0.315, 0.026, 0.26, 0.38, 0.012)
        for (let k = 0; k < 6; k++)
          box(tag, ink, 0, -0.23 - 0.038 * k, 0.038, 0.197, k % 2 ? 0.014 : 0.023, 0.012)
        ring(tag, brass(), 0, 0, 0, 0.089, 0.025)
        tags.push(tag)
        const label = v?.world.marks?.[i]
        const badge = group(bundle, -0.815, 0.49, 0.065)
        box(badge, seatColors[i], 0, 0.035, 0.5, 0.517, 0.682, 0.063, 0.041)
        box(badge, ink, 0, 0.031, 0.545, 0.449, 0.54, 0.035, 0.038)
        print(badge, String(i + 1).padStart(2, '0'), 0, 0.029, 0.564, 0.41, 0.374, seatColors[i])
        if (label) {
          box(bundle, ink, 0, 1.332, 0.589, 1.15, 0.42, 0.074, 0.04)
          print(bundle, label + ' T', 0, 1.328, 0.632, 0.99, 0.365, seatColors[i])
        }
        if (v?.world.props?.[i] === 'tag') ring(bundle, brass(), -0.44, 1.55, 0.29, 0.145, 0.041)
        if (!v && i === 1) {
          box(bundle, pearl, 0.715, 0.516, 0.521, 0.471, 0.419, 0.03, 0.025).rotation.z = -0.233
          print(bundle, 'LUNA', 0.718, 0.519, 0.541, 0.422, 0.217, '#b23714').rotation.z = -0.233
        }
        bundle.rotation.y = !v && i === 1 ? -0.3 : i % 2 ? 0.089 : -0.081
        loss.push(bundle)
      }
    },
    tick(t, a, v) {
      flyby(t)
      const value = v?.world.marks?.reduce((a, b) => a + b, 0) ?? 0
      const over = v?.world.routes?.some(Boolean)
      const hit = clamp(a * 1.79)
      needle.rotation.z = v
        ? 1.38 - (value ? (over ? 2.53 : 1.4) * snap(a * 0.845) : 0.26)
        : 0.22 * Math.cos(t * 2.7)
      ready.color.set(over ? '#ff3e1c' : '#5ee3ff')
      const scanTime = ease(a / 1.26)
      scan.visible = !!v && a < 1.26 && (v.result !== undefined || value > 0)
      scan.position.set(-6.3 + 12.6 * scanTime, 2.85, 0.94)
      line.material.opacity = scan.visible ? 0.47 : 0
      keyLight.intensity = scan.visible ? 1.75 : 0
      loss.forEach((g, i) => {
        const flight = Math.max(0, (a - 0.36 - i * 0.034) * 0.63)
        const e = clamp(flight)
        const coast = Math.max(0, flight - 1)
        const size = g.parent!.scale.x
        const scale = scales[i],
          mass = v?.world.marks?.[i] ?? 0
        const gone = !!v?.result && !!v.world.routes?.[i]
        const release = gone ? ease((a - 0.16 - i * 0.034) / 0.25) : 0
        const clampDown = ease((a - 0.04) / 0.28) * (1 - release)
        const compression = mass * 0.042 * clampDown * (1 + Math.sin(hit * pi * 3) * Math.exp(-hit * 4))
        scale.deck.position.y = 1.405 / size + 0.125 - compression
        scale.left.rotation.z = 0.51 * (1 - clampDown)
        scale.right.rotation.z = -scale.left.rotation.z
        scale.led.color.set(!v?.result ? '#62d7ff' : gone ? '#ff3e1c' : '#76ffd0')
        scale.shadow.visible = !gone || e < 0.13
        // Spring clear of the jaws before drifting aft into the open hatch.
        // Work in world units so seats five and six travel just as far.
        const lift = gone ? 3.2 * (1 - (1 - e) ** 2) + 0.32 * Math.sin(pi * e) : 0
        g.position.y = scale.deck.position.y + 0.2 + lift / size
        g.position.x = gone ? (-g.parent!.position.x * ease(e) * 0.38) / size : 0
        g.position.z = gone ? (-6.5 * e * e - 13 * coast) / size : 0
        g.rotation.z = gone ? (ease(e) * 2.1 + coast * 0.84) * (i % 2 ? -1 : 1) : 0
        g.rotation.x = gone ? flight * 1.32 : 0
        g.visible = !gone || coast < 5
        tags[i].rotation.z = 0.085 + 0.14 * Math.sin(t * 2.7 + i) + release * 0.86 * Math.sin(5.1 * e)
        tags[i].rotation.x = -0.1 - release * 0.82
        if (!v) g.rotation.y = (i - 1) * -0.25 + 0.26 * Math.sin(t * 0.51 + i)
      })
    },
    shot(a, v) {
      if (!v.result) return
      const ejected = v.world.routes?.findIndex(Boolean) ?? -1
      const i = v.world.routes?.[v.mine] || ejected < 0 ? v.mine : ejected
      if (!loss[i]) return
      const x = loss[i].parent!.position.x
      const lift = ejected < 0 ? 0 : clamp((a - 0.36 - i * 0.034) * 0.63)
      return {
        focus: [x * (0.96 - 0.38 * ease(lift)), 2.55 + 3.46 * (1 - (1 - lift) ** 2), -lift * lift * 5.2],
        direction: [x > 0 ? -0.17 : 0.17, 0.24 - lift * 0.33, 1],
        width: 6.95,
        span: 5.2,
        mix: ease(a / 0.51) * ease((2.31 - a) / 0.74),
      }
    },
  }
}
export default flight
