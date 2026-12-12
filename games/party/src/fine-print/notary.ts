import { T, box, ball, rod, group, ring, bake, brass, cone, finish, lit, curve } from '../atelier'
export function barrister(scene: T.Scene) {
  const body = group(scene, -0.44, 2.1, -0.62),
    head = group(body, 0, 1.08, -0.013),
    face = group(head)
  const ivory = '#ffebc5',
    red = finish('#b52239', 0.51, 0.05),
    blood = '#791735',
    wine = '#400e26',
    suit = '#20142a',
    gold = brass('#e8ac42'),
    black = finish('#120e21', 0.23)
  const eyes: T.Group[] = []
  ball(body, suit, 0, 0, 0, 1.16, 1.07, 0.75)
  ball(body, wine, 0, 0.06, 0.47, 0.74, 0.96, 0.4)
  for (const i of [-1, 1]) {
    const lapel = box(body, '#4e2239', i * 0.58, 0.316, 0.58, 0.364, 1.42, 0.161, 0.047)
    lapel.rotation.z = -i * 0.526
    rod(body, gold, [i * 0.194, -0.235, 0.733], [i * 0.913, 0.921, 0.666], 0.022)
    box(body, ivory, i * 0.295, 0.733, 0.67, 0.462, 0.59, 0.131, 0.047).rotation.z = i * 0.65
    ball(body, suit, i * 1.03, -0.163, 0.031, 0.313, 0.939, 0.448).rotation.z = i * 0.212
    ball(body, suit, i * 1.053, -0.292, 0.739, 0.331, 0.321, 0.947).rotation.y = -i * 0.289
    ball(body, ivory, i * 0.835, -0.252, 1.397, 0.326, 0.254, 0.283)
    ball(body, red, i * 0.771, -0.198, 1.613, 0.329, 0.21, 0.391)
    for (let j = 0; j < 4; j++)
      ball(body, red, i * (0.527 + j * 0.15), -0.231, 1.816, 0.099, 0.14, 0.248).rotation.x = 0.31
    ball(body, '#ac1837', i * 0.236, 0.443, 0.969, 0.28, 0.153, 0.102).rotation.z = i * 0.141
  }
  ball(body, gold, 0, 0.449, 1.043, 0.103)
  for (let i = 0; i < 3; i++) ball(body, gold, 0, 0.127 - i * 0.23, 0.854, 0.047)
  // Keep the head, eyelids and tail out of the torso's static mesh.
  bake(body)
  const tail = group(body)
  curve(
    tail,
    red,
    [
      [-0.55, -0.679, 0],
      [-1.77, -0.394, 0.17],
      [-1.858, 0.186, 0.381],
      [-1.524, 0.877, 0.192],
      [-1.838, 1.174, 0.241],
    ],
    0.078,
  )
  cone(tail, red, -1.924, 1.281, 0.22, 0.21, 0.553, 0.01, 4).rotation.z = 0.62
  ball(face, red, 0, 0.189, 0, 1.051, 1.025, 0.878, 40)
  ball(face, red, 0, -0.172, 0.174, 0.981, 0.65, 0.737, 36)
  for (const i of [-1, 1]) {
    const ear = cone(face, red, i * 1.07, 0.256, 0, 0.324, 1.06, 0, 7)
    ear.rotation.z = -i * 1.018
    ear.scale.z = 0.55
    const inn = cone(face, blood, i * 1.067, 0.257, 0.117, 0.211, 0.712, 0, 6)
    inn.rotation.z = ear.rotation.z
    inn.scale.z = 0.41
    // Ridged ram horns, tapered all the way to the swept tip.
    for (let j = 0; j < 11; j++) {
      const u = j / 11,
        a = i * (0.581 + 0.41 * Math.sin(u * 2.35)),
        y = 0.853 + 0.91 * u,
        z = -0.022 - 0.29 * u
      const b = i * (0.581 + 0.41 * Math.sin((u + 1 / 11) * 2.35))
      rod(
        face,
        j === 2 || j === 4 ? gold : black,
        [a, y, z],
        [b, y + 0.091, z - 0.026],
        0.261 * (1 - u),
        0.226 * (1 - u),
        14,
      )
    }
    ring(face, gold, i * 1.164, 0.106, 0.133, 0.137, 0.025)
    const pupil = group(head, i * 0.444, 0.27, 0.754)
    eyes.push(pupil)
    ball(pupil, '#411120', 0, 0, 0, 0.33, 0.396, 0.158)
    ball(pupil, '#ffe188', 0, -0.02, 0.054, 0.299, 0.338, 0.145)
    ball(pupil, black, -i * 0.013, -0.059, 0.175, 0.094, 0.237, 0.056)
    ball(pupil, lit('#fff6de'), -0.063, 0.011, 0.233, 0.041, 0.039, 0.02)
    const brow = ball(face, black, i * 0.46, 0.657, 0.659, 0.428, 0.079, 0.13)
    brow.rotation.z = i * 0.302
    bake(pupil)
  }
  ring(face, gold, -0.43, 0.234, 0.986, 0.411, 0.043)
  curve(
    face,
    gold,
    [
      [-0.845, 0.178, 0.951],
      [-0.988, -0.141, 0.732],
      [-1.092, -0.54, 0.29],
      [-1.035, -0.711, -0.078],
    ],
    0.014,
  )
  ball(face, '#921325', 0, -0.129, 0.889, 0.143, 0.075, 0.119)
  curve(
    face,
    wine,
    [
      [-0.54, -0.267, 0.782],
      [-0.321, -0.396, 0.881],
      [0.148, -0.422, 0.851],
      [0.51, -0.196, 0.813],
    ],
    0.039,
  )
  for (const i of [-1, 1]) cone(face, ivory, i * 0.342, -0.408, 0.868, 0.008, 0.201, 0.068, 8)
  for (let k = 0; k < 4; k++) cone(face, black, (k - 1.5) * 0.064, -0.775, 0.449, 0.008, 0.352, 0.071, 7)
  bake(face)
  bake(tail)
  return (t: number, a: number, success: boolean) => {
    head.rotation.y = -0.12 + 0.09 * Math.sin(t * 0.92)
    head.rotation.z = 0.049 * Math.sin(t * 0.81) + (success ? 0.16 * Math.exp(-a * 0.6) * Math.sin(a * 8) : 0)
    head.rotation.x = 0.114 + 0.061 * Math.cos(t * 1.31)
    tail.rotation.y = Math.sin(t * 1.16) * 0.151
    for (const [i, p] of eyes.entries())
      p.scale.y = 1 - 0.932 * Math.pow(0.5 + 0.5 * Math.cos(t * 1.96 + (i === 0 ? 0 : 0.044)), 82)
  }
}
