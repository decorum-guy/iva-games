import type { BufferGeometry } from 'three';
import { offset, type Sample } from './roads';

type Block = (
  p: Sample,
  x: number,
  y: number,
  width: number,
  height: number,
  depth: number,
  color: number,
  tilt?: number,
  glow?: boolean,
  grade?: number,
  geometry?: BufferGeometry,
) => void;

// The glazed return, dark window reveals and coloured awning are readable
// on approach from either direction. Share the street's instance batches.
export function kiosk(block: Block, pane: BufferGeometry, p: Sample, side: number, index: number) {
  const n = Math.floor(index / 7);
  const canopy = [0x476253, 0x985038, 0xa99470, 0x465269][n % 4];
  const frame = 0x32383d;
  const ivory = 0xc6b498;
  const place = (
    ds: number,
    x: number,
    h: number,
    w: number,
    rise: number,
    length: number,
    c: number,
    glass = false,
    tilt = 0,
  ) =>
    block(
      offset(p, ds) as Sample,
      side * x,
      h,
      w,
      rise,
      length,
      c,
      side * tilt,
      false,
      0,
      glass ? pane : undefined,
    );
  place(0, 14, 0.035, 3.54, 0.18, 4.76, 0x857a70);
  if (n % 3 === 0) {
    // Open-sided bus shelter with a timber bench and a timetable case.
    for (const s of [-1.86, 0, 1.86]) {
      place(s, 14.9, 1.41, 0.138, 2.61, 0.14, frame);
      place(s, 13.93, 2.63, 2.03, 0.115, 0.121, frame, false, -0.055);
    }
    for (const s of [-0.93, 0.93]) place(s, 14.94, 1.34, 0.067, 1.91, 1.76, 0x486074, true);
    for (const s of [-1.25, 1.25]) place(s, 14.36, 0.353, 0.4, 0.48, 0.142, frame);
    for (let i = 0; i < 4; i++) place(0, 14.17 + i * 0.125, 0.62, 0.107, 0.079, 3.34, 0x935e39);
    place(0, 14.68, 0.884, 0.091, 0.267, 3.34, 0x704932, false, -0.11);
    place(1.86, 14.02, 1.43, 1.53, 2.23, 0.124, frame);
    for (const s of [1.79, 1.93]) place(s, 14.02, 1.53, 1.36, 1.77, 0.035, 0x627674);
    place(0, 13.99, 2.76, 2.89, 0.145, 4.43, canopy, false, -0.055);
    return;
  }
  const base = n % 2 ? 0x704635 : 0x436258;
  place(0, 14, 0.609, 2.14, 1.19, 3.66, base);
  place(0, 14, 1.87, 2.02, 1.28, 3.48, 0x28313a, true);
  place(0, 14, 1.159, 2.64, 0.121, 4.08, ivory);
  place(0, 14, 2.53, 2.35, 0.35, 3.92, frame);
  for (const s of [-1.81, -0.65, 0.65, 1.81]) {
    place(s, 12.919, 1.84, 0.137, 1.39, 0.097, frame);
    if (Math.abs(s) < 1) continue;
    for (const x of [13.42, 14.16, 15.03]) place(s, x, 1.84, 0.091, 1.39, 0.11, frame);
    place(s, 14.56, 1.82, 0.77, 1.061, 0.12, 0x937967);
    for (let j = 0; j < 4; j++) place(s, 14.56, 1.867 + 0.103 * j, 0.59, 0.041, 0.14, 0xcfbf9f);
    place(s, 12.69, 2.31, 0.088, 0.85, 0.076, frame, false, 0.74);
  }
  for (const y of [0.34, 0.59, 0.84]) place(0, 12.906, y, 0.046, 0.023, 3.61, frame);
  place(0, 14.05, 2.86, 2.62, 0.26, 4.04, canopy);
  place(0, 14.05, 3.016, 2.73, 0.064, 4.12, ivory);
  place(0, 12.48, 2.53, 1.57, 0.097, 4.08, canopy, false, 0.254);
  place(0, 11.73, 2.258, 0.073, 0.214, 4.08, canopy);
  place(0, 11.726, 2.181, 0.083, 0.045, 4.09, ivory);
}

export function pierWalk(block: Block, leaf: BufferGeometry, p: Sample, i: number, grade: number) {
  const steel = 0x36434a;
  // Face the quay down to the water. Keep all furniture behind the rail.
  block(p, 23.36, -p.y / 2 - 0.13, 1.33, p.y + 0.33, 4.98, 0x65625a, 0, false, grade);
  block(p, 23.34, 0.047, 1.4, 0.225, 4.92, 0xb6ab99, 0, false, grade);
  for (const y of [0.49, 0.86, 1.22]) block(p, 23.43, y, 0.084, 0.085, 4.87, steel, 0, false, grade);
  for (const s of [-1, 1]) block(offset(p, s) as Sample, 23.43, 0.68, 0.101, 1.16, 0.116, steel);
  block(p, 12.35, 0.014, 0.21, 0.061, 4.33, 0x847361, 0, false, grade);
  if (i % 4 === 1) {
    block(p, 11.18, 0.076, 2.07, 0.21, 2.91, 0x514b44, 0, false, grade);
    block(p, 11.18, 0.143, 1.84, 0.135, 2.73, 0x443d33, 0, false, grade);
  }
  if (i % 9 < 4) {
    block(p, 15.34, 0.311, 2.47, 0.73, 4.11, 0x7d7772, 0, false, grade);
    block(p, 15.34, 0.687, 2.57, 0.118, 4.16, 0xbaae98, 0, false, grade);
    for (let j = 0; j < 6; j++) {
      const n = i * 6 + j;
      const at = offset(p, j * 0.697 - 1.74, 15.37 + 0.39 * Math.cos(n * 4.27)) as Sample;
      at.a += n * 2.15;
      block(
        at,
        0,
        0.941,
        2.51,
        1.49 + 0.58 * Math.sin(n * 2.73),
        1.27,
        n % 3 ? 0x6a8548 : 0x9a984f,
        0.36,
        false,
        n * 0.51,
        leaf,
      );
    }
  } else if (i % 9 === 6) {
    for (const s of [-0.73, 0.73]) block(offset(p, s) as Sample, 15.56, 0.31, 0.52, 0.76, 0.116, steel);
    for (let j = 0; j < 4; j++) block(p, 15.38 + j * 0.121, 0.67, 0.104, 0.085, 2.31, 0x966441);
    block(p, 15.977, 0.92, 0.116, 0.48, 2.31, 0x785337, -0.165);
  }
}
