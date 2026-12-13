import type { Batch } from './city';
type XYZ = [number, number, number];
const lit = 2;
// Elliptic rings form basalt columns, crowns of blossom and distant islands.
function mound(g: Batch, x: number, y: number, z: number, r: number, h: number, c: number, ratio = 1) {
  const at = (i: number, Y: number, R: number): XYZ => [
    x + R * Math.cos((i * Math.PI) / 4),
    Y,
    z + ratio * R * Math.sin((i * Math.PI) / 4),
  ];
  for (let i = 0; i < 8; i++) {
    const a = at(i, y + h * 0.54, r),
      b = at(i + 1, y + h * 0.54, r);
    g.quad(at(i, y, r * 0.54), a, b, at(i + 1, y, r * 0.54), c);
    g.quad(a, at(i, y + h, r * 0.23), at(i + 1, y + h, r * 0.23), b, c);
    g.quad(at(i, y + h, r * 0.23), [x, y + h * 1.04, z], [x, y + h * 1.04, z], at(i + 1, y + h, r * 0.23), c);
  }
}
function ring(g: Batch, r: number, y: number, z: number, tint: number) {
  const p = (a: number): XYZ => [Math.cos(a) * r, y + Math.sin(a) * r, z];
  for (let j = 0; j < 40; j++) {
    const a = (j * Math.PI) / 20,
      b = a + Math.PI / 20;
    g.beam(p(a), p(b), 2.5, 2.4, 0x35384c);
    if (j % 5 !== 0) g.beam(p(a), p(b), 2.73, 0.65, tint, lit);
    else g.box(...p(a), 3.7, 3.7, 4.2, 0xdfebfc);
  }
}
export function islands(g: Batch, start: number, track: number, r: () => number) {
  const lava = track === 3,
    blossom = track === 4;
  const accent = lava ? 0xff4b09 : blossom ? 0xffafa1 : 0x40faff;
  for (let k = 0; k < 8; k++) {
    const s = start + k * 20;
    g.bank(s, track);
    for (const side of [-1, 1]) {
      const x = side * 21;
      g.box(x, -0.3, 0, 3, 2.2, 23, blossom ? 0x49332b : 0x303141);
      g.box(x, 0.83, 0, 3, 0.12, 22, blossom ? 0xf66b41 : accent, lit);
      if (k % 2 === 0) {
        g.box(x, 1.9, 0, 0.49, 2.7, 0.49, 0x142444);
        g.box(x, 3, 0, 1.04, 1.46, 1.04, blossom ? 0xff834c : accent, lit);
        g.box(x, 3.84, 0, 1.39, 0.24, 1.39, 0x192644);
      }
      if (k % 4 === 0) {
        const h = 35 + r() * 86;
        mound(
          g,
          side * (93 + r() * 40),
          -h * 0.26,
          0,
          43,
          h,
          lava ? 0x493b48 : blossom ? 0x638d87 : 0x4e547e,
          1.6,
        );
      }
      // Open the skyline in the middle sector; distinguish the home stretch
      // with taller silhouettes instead of repeating the starting waterfront.
      if (s > 1420 && s < 2880 && !blossom) {
        if (lava) {
          if (k % 2 === 0) {
            const h = 12 + r() * 24;
            mound(g, side * 46, -10, 0, 19, h, 0x563146);
            g.beam([side * 33, 0, 0], [side * 39, h, 0], 0.82, 0.81, 0xff8421, lit);
          }
          if (k === 2) {
            const x = side * 156;
            for (let j = 0; j < 20; j++) {
              const edge = (q: number, w: number, y: number): XYZ => [
                x + w * Math.cos((q * Math.PI) / 10),
                y,
                w * Math.sin((q * Math.PI) / 10),
              ];
              const h = 82 + 23 * Math.sin(start);
              g.quad(
                edge(j, 92, -8),
                edge(j + 1, 92, -8),
                edge(j + 1, 21, h),
                edge(j, 21, h),
                j % 2 ? 0x402635 : 0x502e3c,
              );
              g.beam(edge(j, 21, h), edge(j + 1, 21, h), 3, 3, accent, lit);
              if (j % 3 === 0) g.beam(edge(j, 21, h), edge(j, 94, -8), 1.43, 1.22, accent, lit);
            }
          }
        } else if (k % 4 === 0) {
          g.box(side * 53, 29, 0, 48, 1.42, 45, 0x483a5c);
          for (let j = 0; j < 6; j++)
            g.box(side * (32 + j * 8), 30, 0, 7, 0.54, 44, 0x4646bb, j % 3 ? 0 : lit);
          g.beam([side * 48, -1, 0], [side * 54, 29, 0], 3, 3, 0x949ac5);
        }
        continue;
      }
      if (blossom && s > 2950 && k % 4 === 0) {
        const x = side * 37;
        const levels = 3 + Math.floor(r() * 3);
        for (let j = 0; j < levels; j++) {
          const w = 17 - j * 2,
            y = 5 + j * 7;
          g.box(x, y, 0, w, 7, w, 0xfcdbb1);
          for (let m = -2; m <= 2; m++) g.box(x - side * w * 0.51, y, m * w * 0.19, 0.28, 5, 0.57, 0x902821);
          g.box(x, y + 3, 0, w + 8, 1.24, w + 8, 0x1c2834);
          g.box(x, y + 4, 0, w + 4, 1.2, w + 4, 0x323751);
          g.box(x, y + 2.6, 0, w + 8.1, 0.23, w + 8.1, 0xf88030, lit);
        }
        g.box(x, levels * 7 + 7, 0, 0.68, 10, 0.68, 0xffad31);
        continue;
      }
      if (lava) {
        for (let j = 0; j < 5; j++) {
          const w = 4 + r() * 5,
            h = 6 + r() * 21;
          const cx = side * (25 + w * 0.54 + j * 4);
          const z = r() * 16 - 8;
          g.box(cx, h * 0.42, z, w, h, w, j % 2 ? 0x513640 : 0x2d2332);
          g.box(cx, h * 0.92, z, w, 0.16, w, 0xff5311, lit);
          if (j % 2 === 0)
            g.beam(
              [cx - side * w * 0.51, h * 0.92, z],
              [cx - side * w * 0.51, 0, z + 1],
              0.32,
              0.42,
              0xff4606,
              lit,
            );
        }
      } else if (blossom) {
        const trunk = side * (29 + r() * 5),
          h = 5 + 7 * r();
        g.box(side * 42, 0.27, 0, 38, 2.8, 24, 0x486245);
        g.beam([trunk, 1, 0], [trunk + side * 2, h, 0], 1.3, 1.4, 0x372636);
        for (let j = 0; j < 6; j++) {
          const tx = trunk + r() * 14 - 7,
            ty = h + r() * 5 - 1,
            tz = r() * 14 - 7;
          g.beam([trunk + side, h * 0.64, 0], [tx, ty, tz], 0.55, 0.59, 0x4c2634);
          mound(g, tx, ty - 1.6, tz, 3.5 + r() * 3, 3 + r() * 3, [0xffb7d3, 0xfe93b6, 0xffdfdf][j % 3]);
        }
      } else {
        const h = 7 + r() * 35;
        g.box(side * 31, h * 0.45, 0, 12, h, 14, 0x181830);
        for (let j = 0; j < 7; j++) {
          g.box(side * 24.91, h * 0.12 * j, 0, 0.24, 0.46, 13, j % 3 ? 0x4c60ff : 0x55edff, lit);
        }
        g.box(side * 31, h * 0.95, 0, 12.5, 2, 14.4, 0xc0cef9);
        if (k === 3)
          for (let j = 0; j < 4; j++)
            g.box(side * 58, 50 + j * 8, 0, 32 - j * 4, 5, 32 - j * 4, 0x997dff, j % 2 ? lit : 0);
      }
    }
  }
  g.bank(start + 128, track);
  if (blossom && start > 1400 && start < 2900) {
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 2.65,
        y = 15 + Math.abs(i - 7) * 0.49;
      g.box(x, y, 0, 0.121, 2, 0.119, 0x351222);
      g.box(x, y - 1.42, 0, 0.92, 1.27, 0.97, 0xff5d24, lit);
      g.box(x, y - 2.27, 0, 0.13, 0.8, 0.13, 0xc5092e);
      g.beam([x, y + 0.72, 0], [x + 2.65, 15.72 + Math.abs(i - 6) * 0.49, 0], 0.14, 0.11, 0x42142a);
    }
    return;
  }
  if (blossom) {
    for (const side of [-1, 1]) {
      g.box(side * 21, 11, 0, 1.88, 23, 2, 0xde361c);
      g.box(side * 21, 3, 0, 2.7, 6, 2.7, 0x202739);
      g.beam([side * 19, 23, 0], [side * 30, 25, 0], 2.5, 2.4, 0x281e34);
      g.box(side * 16, 16, 0, 1.16, 2, 1.16, 0xff8837, lit);
    }
    g.box(0, 17.8, 0, 53, 1.5, 1.67, 0xd63111);
    g.box(0, 21.5, 0, 50, 2.35, 2.48, 0xe24220);
    g.box(0, 23, 0, 42, 1.53, 2.83, 0x281e34);
    g.box(0, 19.5, 1, 3.7, 4.1, 0.54, 0xffc951);
  } else if (lava) {
    for (const side of [-1, 1]) {
      g.beam([side * 29, 0, 0], [side * 16, 31, 0], 5, 6, 0x322433);
      g.beam([side * 26, 0, 0], [side * 13, 31, 0], 0.73, 0.93, accent, lit);
      g.beam([side * 17, 29, 0], [side * 1, 36, 0], 6, 5, 0x523044);
      g.beam([side * 17, 26, 0], [side * 1, 33, 0], 0.86, 1, 0xff9320, lit);
    }
  } else {
    ring(g, 27, 6, 0, start > 2900 ? 0xff61ce : accent);
    if (start > 2900 && start < 4100)
      for (let k = 1; k <= 3; k++) {
        g.bank(start + 128 - 34 * k, track);
        ring(g, 27, 6, 0, k % 2 ? 0x567dff : 0x40faff);
      }
    if (start % 480 === 80 && start < 2900) ring(g, 31, 7, 28, 0xff4dc0);
  }
}
