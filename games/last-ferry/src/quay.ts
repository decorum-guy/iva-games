import * as T from 'three';
import { offset, type Sample } from './roads';

type Block = (
  p: Sample,
  x: number,
  y: number,
  w: number,
  h: number,
  d: number,
  c: number,
  tilt?: number,
  glow?: boolean,
  grade?: number,
  g?: T.BufferGeometry,
) => void;

// Fold a hipped roof into a single closed solid. The end slopes meet the
// ridge, with no gaps between the roof and the end walls seen from the bay.
export function roofForm() {
  const roof = new T.BoxGeometry();
  const a = roof.attributes.position;
  for (let i = 0; i < a.count; i++)
    if (a.getY(i) > 0) {
      a.setX(i, a.getX(i) * 0.026);
      a.setZ(i, a.getZ(i) * 0.74);
    }
  roof.computeVertexNormals();
  return roof;
}

export function harbour(
  block: Block,
  roof: T.BufferGeometry,
  pane: T.BufferGeometry,
  leaf: T.BufferGeometry,
) {
  const spire = new T.CylinderGeometry(0.025, 0.69, 1, 4).rotateY(Math.PI / 4);
  const lime = 0xe6cfab,
    iron = 0x3e4543;
  let state = 1292;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  return (p: Sample, i: number) => {
    const at = (s: number, x = 0) => offset(p, s, x) as Sample;
    const floors = 2 + Math.floor(random() * 4);
    const height = floors * 3.32,
      top = height - 2.44;
    const tint = [0xd4b484, 0xb4674b, 0xca9b77, 0xe6d6ba, 0xb57c62, 0xedc583][Math.floor(random() * 6)];
    const tiles = [0xa1472e, 0x844633, 0xb35e40, 0x593a30][Math.abs(i) % 4];
    const shutters = i % 3 ? 0x39544b : 0x5c3a2a;
    const edge = 7.6 + random() * 2;
    const width = 15.4 + random() * 3.5;
    const x = edge - 7.5;
    block(p, x, top - height / 2, 15, height, width, tint);
    block(p, x, top, 15.92, 0.58, width + 0.66, lime);
    block(p, x, top - 0.47, 15.47, 0.22, width + 0.3, 0x875f48);
    block(p, x, top + 1.91, 16.3, 3.54, width + 1, tiles, 0, false, 0, roof);
    block(p, x, top + 3.72, 0.47, 0.35, width * 0.82, tiles);
    for (const z of [-1, 1]) {
      const chimney = at(z * width * 0.32);
      block(chimney, x + z * 2.7, top + 3, 1, 3.8, 1.42, tint);
      block(chimney, x + z * 2.7, top + 4.9, 1.32, 0.37, 1.72, tiles);
      for (const a of [-1, 1])
        block(offset(chimney, a * 2.9) as Sample, edge - 4.9, top + 2.29, 1.9, 1.6, 1.65, lime);
      // Rear wing windows are visible on the approach from the north.
      const wall = at(z * (width * 0.5 + 0.04));
      for (let j = 0; j < floors; j++)
        for (const d of [-4.6, 0, 4.6])
          block(wall, x + d, -0.76 + j * 3.32, 1.42, 1.97, 0.18, 0x2d3539, 0, false, 0, pane);
    }
    block(p, edge + 0.24, 0.86, 0.83, 0.3, width + 0.28, lime);
    for (let n = -2; n <= 2; n++) {
      const bay = at((n * width) / 5.15);
      for (let j = 0; j < floors; j++) {
        const y = -0.82 + j * 3.32;
        const lamps = random() < 0.14;
        block(
          bay,
          edge + 0.018,
          y,
          0.34,
          2.18,
          j ? 1.39 : 2.33,
          lamps ? 0xffb05c : 0x232e36,
          0,
          false,
          0,
          pane,
        );
        block(bay, edge + 0.16, y + 1.13, 0.53, 0.2, 2.02, lime);
        if (!j) {
          const cover = i % 2 ? 0xab5434 : 0x386159;
          block(bay, edge + 1.64, 0.35, 3.57, 0.22, 2.99, cover, -0.2);
          block(bay, edge + 3.31, -0.15, 0.18, 0.46, 3, cover);
          if (n % 2 === 0) block(bay, edge + 0.27, -0.23, 0.23, 0.22, 2.36, 0xffc478, 0, true);
        } else if (j === 1 && Math.abs(n) < 2 && i % 2) {
          block(bay, edge + 0.87, y - 1.11, 1.9, 0.26, 3.52, lime);
          block(bay, edge + 1.68, y - 0.48, 0.16, 1.05, 3.46, iron);
        } else {
          for (const side of [-1, 1])
            block(offset(bay, side * 1.04) as Sample, edge + 0.16, y, 0.3, 2.15, 0.51, shutters);
          block(bay, edge + 0.22, y - 1.09, 0.57, 0.21, 1.98, lime);
        }
      }
    }
    block(p, 14, -3.18, 7, 1.84, 20.23, 0x786656);
    block(p, 17.22, -2.14, 0.6, 0.35, 20.4, 0xb5a28a);
    // Clusters on the promenade frame the fronts, leaving open views
    // between the boats. A second row climbs the slope at the back.
    for (let n = 0; n < 3; n++) {
      const tree = at(random() * 17 - 8.5);
      const h = 4 + random() * 5;
      block(tree, 14, -2.4 + h * 0.38, 0.41, h * 0.75, 0.47, 0x4f3b2b);
      for (let b = 0; b < 8; b++)
        block(
          offset(tree, Math.sin(b * 2.4) * 1.6) as Sample,
          14 + Math.cos(b * 2.4),
          h - 4 + random() * 2,
          5.25,
          4.5,
          4.7,
          b % 2 ? 0x596643 : 0x36472a,
          b * 1.71,
          false,
          -b * 0.71,
          leaf,
        );
    }
    const rear = at(2, -23);
    const crest = top + 4 + random() * 12;
    block(rear, 0, crest / 2 - 2, 24, crest + 4, 18, 0xb69c81);
    block(rear, 0, crest + 2, 25, 4, 19, tiles, 0, false, 0, roof);
    for (let j = crest - 2; j > top - 3; j -= 3.5)
      for (let k = -2; k < 3; k++)
        block(offset(rear, k * 3.1) as Sample, 12, j, 0.31, 1.84, 1.47, iron, 0, false, 0, pane);
    if (i === -7 || i === 9) {
      const tower = at(-3, -8);
      block(tower, 0, 15, 7.3, 36, 7.3, 0xd7b690);
      for (const y of [26, 32.5, 38.62, 39.27]) block(tower, 0, y, 8.48, 0.57, 8.48, lime);
      for (const s of [-1, 1]) {
        block(tower, s * 3.73, 29, 0.26, 1.98, 0.61, iron);
        for (const z of [-1, 1]) block(offset(tower, z * 3) as Sample, s * 3, 35.6, 1.18, 5.7, 1.18, lime);
      }
      block(tower, 0, 35.64, 4.96, 5.74, 4.96, 0x3f3b31);
      block(tower, 0, 44.31, 8.73, 9.82, 8.73, 0x375850, 0, false, 0, spire);
      block(tower, 0, 49.34, 0.26, 3.53, 0.26, 0x95784f);
    }
  };
}
