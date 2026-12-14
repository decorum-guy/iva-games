import type { Object3D } from 'three'
import { cells } from '../core/board'
import { point } from './motion'
import { Kit, dark, ivory, brass, paint, pi, group } from './kit'

export function shore(parent: Object3D) {
  const town = new Kit()
  town.block('#b26643', [0, -0.307, 0], [5.66, 0.486, 5.66], 0.17)
  town.block('#f9daa1', [0, -0.108, 0], [5.733, 0.145, 5.733], 0.072)
  town.block('#eeb579', [0, -0.049, 0], [5.64, 0.072, 5.64], 0.063)
  town.block('#ae7854', [0, -0.035, 0], [5.129, 0.063, 5.129], 0.046)
  const floors = ['#ffda9d','#f7c88c','#ffdaab','#ffd198','#f4c38d']
  for (const tile of cells) {
    const { x, z } = point(tile)
    const dye = (tile * 7 + (tile * tile * 19) % 17) % floors.length
    town.block(floors[dye], [x, 0, z], [0.962, 0.064, 0.962], 0.028)
    // Glazed street corners, an ivory pinstripe and an inlaid, worn lozenge.
    for (const s of [-1, 1]) for (const side of [-1, 1]) {
      const px = x + s * 0.401, pz = z + side * 0.401
      town.block('#da965f', [px, 0.033, pz], [0.097, 0.003, 0.097], 0, [0, pi / 4, 0])
      town.block((tile + side + 1) % 3 === 0 ? '#62b8b2' : '#f7d8a2',
        [px, 0.035, pz], [0.066, 0.003, 0.066], 0, [0, pi / 4, 0])
      town.block('#ffe7b0', [x + 0.221 * s, 0.033, pz], [0.227, 0.002, 0.016])
      town.block('#ffe1a3', [px, 0.033, z + 0.221 * side], [0.016, 0.002, 0.227])
      town.barrel('#c9905a', [x + s * 0.357, 0.033, z + side * 0.357], 0.01, 0.01, 0.002, 7)
    }
    for (let j = 0; j < 5; j++) {
      const tau = tile * 2.71 + j * 2.35
      const px = x + (0.18 + j * 0.042) * Math.sin(tau)
      const pz = z + (0.18 + j * 0.042) * Math.cos(tau)
      town.block(j % 2 ? '#f5bc7b' : '#ffe4ae', [px, 0.033, pz], [0.057 + 0.015 * (j % 2), 0.002, 0.016])
    }
  }
  for (let i = -10; i <= 10; i++) for (const s of [-1, 1]) {
    const a = i * 0.265
    const stripe = i % 2 ? '#e15a42' : ivory
    town.block(stripe, [a, -0.058, 2.815 * s], [0.26, 0.117, 0.091], 0.011)
    town.block(stripe, [2.815 * s, -0.058, a], [0.091, 0.117, 0.26], 0.011)
    town.block(i % 2 ? '#f1b675' : '#f9c88b', [a, -0.016, 2.656 * s], [0.255, 0.03, 0.224])
    town.block(i % 2 ? '#f1b675' : '#f9c88b', [2.656 * s, -0.016, a], [0.224, 0.03, 0.255])
    town.block(i % 3 ? '#c37549' : '#a95b3b', [a,-0.175, 2.804 * s], [0.25, 0.097, 0.094], 0.012)
    town.block(i % 3 ? '#c37549' : '#a95b3b', [2.804 * s,-0.175, a], [0.094, 0.097, 0.25], 0.012)
    if (i % 3 === 0) {
      town.barrel('#784b34', [a, -0.35, 2.815 * s], 0.054, 0.068, 0.442, 9)
      town.barrel('#784b34', [2.815 * s, -0.35, a], 0.054, 0.068, 0.442, 9)
    }
    if (Math.abs(i) === 10) {
      const u = 2.694 * s, v = i * 0.2694
      town.barrel('#ae6f3a', [u, 0.025, v], 0.106, 0.123, 0.072, 12)
      town.barrel('#19647b', [u, 0.103, v], 0.052, 0.087, 0.139, 12)
      town.barrel(brass, [u, 0.189, v], 0.056, 0.067, 0.042, 12)
      town.oval('#fff7c0', [u, 0.26, v], [0.074, 0.08, 0.074])
    }
  }
  for (const s of [-1, 1]) for (const j of [-2,-1,0,1,2]) {
    town.ring(j % 2 ? '#523642' : '#1c5166', [2.846 * s, -0.243, j], 0.106, 0.039, [0, pi/2, 0])
    town.ring(j % 2 ? '#1c5166' : '#523642', [j, -0.243, 2.846 * s], 0.106, 0.039)
    town.block('#24455a', [s * 2.655, 0.008, j], [0.202,0.028,0.243], 0.014)
    if (s < 0) town.block('#24455a', [j, 0.008, s * 2.655], [0.243,0.028,0.202], 0.014)
  }
  town.barrel('#31898f', [0, 0.043, 0], 0.359, 0.392, 0.033, 36)
  town.barrel('#63dcd6', [0, 0.053, 0], 0.306, 0.371, 0.033, 36)
  town.ring('#fff3c9', [0, 0.052, 0], 0.368, 0.037, [pi / 2, 0, 0])
  for (let j = 0; j < 8; j++) {
    const a = j * pi / 4
    town.bead('#d1fff5', [0.245 * Math.sin(a), 0.071, 0.245 * Math.cos(a)], [0.056, 0.007, 0.015], [0, a, 0])
  }
  town.mesh('Promenade', parent)
}

export function fair(parent: Object3D) {
  const carnival = new Kit()
  for (let i = 0; i < 12; i++) {
    const a = i * pi / 6
    carnival.oval(i % 2 ? brass : ivory, [0.35 * Math.sin(a), 0.048, 0.35 * Math.cos(a)], [0.085, 0.024, 0.085])
  }
  for (const i of [-1, 1]) {
    const x = 0.419 * i
    carnival.line(dark, [x, 0.04, -0.4], [x, 0.59, -0.4], 0.011)
    carnival.oval(i < 0 ? '#e53b4a' : brass, [x, 0.619, -0.4], [0.074, 0.102, 0.074])
  }
  for (let i = -3; i <= 3; i++) carnival.barrel(i % 2 ? brass : '#e65547', [i * 0.112, 0.439 + i * i * 0.007, -0.415], 0.061, 0, 0.119, 3)
  return carnival.mesh('Festival', parent)
}

export function booth(parent: Object3D, owner: number) {
  const p = group('Photo kiosk', parent)
  const hut = new Kit()
  hut.block(paint[owner], [0, 0.125, 0], [0.224, 0.25, 0.164], 0.023)
  hut.block(ivory, [0, 0.17, 0.08], [0.174, 0.115, 0.013])
  hut.barrel('#172c49', [0, 0.166, 0.098], 0.05, 0.05, 0.021, 16, [pi / 2, 0, 0])
  for (let i = -2; i < 3; i++) hut.block(i % 2 ? ivory : paint[owner], [i * 0.058, 0.26, 0], [0.059, 0.046, 0.23], 0.01)
  hut.mesh('Lens', p)
  return p
}
