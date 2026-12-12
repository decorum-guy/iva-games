import type { Batch } from './city';
import { river } from './race';

type P = [number, number, number];
const tau = 2 * Math.PI;
const white = 0xfff1d8,
  blue = 0x1870cb,
  ink = 0x103152,
  teal = 0x66f5ff,
  amber = 0xff8733;
const limestone = 10,
  ice = 11,
  leaf = 12,
  plaster = 13;
const sides = [-1, 1];
type Dice = () => number;

// Variable-radius horizontal sections. Local origins allow one batch per 160 m.
function drum(g: Batch, x: number, z: number, rings: number[][], color: number, kind = 0, n = 12) {
  const pt = (j: number, i: number): P => [
    x + Math.cos((i * tau) / n) * rings[j][1],
    rings[j][0],
    z + Math.sin((i * tau) / n) * rings[j][1],
  ];
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < n; i++) g.quad(pt(j - 1, i + 1), pt(j - 1, i), pt(j, i), pt(j, i + 1), color, kind);
}
function town(g: Batch, x: number, h: number, z: number, w: number, r: Dice) {
  const d = 9 + r() * 7;
  const stucco = [0xfdf2d7, 0xf5ebdf, 0xecc297, 0xffddb4, 0xfffcf4][Math.floor(r() * 5)];
  g.box(x, (h - 1) * 0.5, z, w, h + 1, d, stucco, plaster);
  g.box(x, h, z, w + 0.33, 0.44, d + 0.36, white, plaster);
  const a = -Math.sign(x),
    edge = x + a * (w * 0.5 + 0.04);
  const dark = r() > 0.5 ? 0x0851a7 : ink;
  const y = h - 2.03;
  for (let j = -1; j < 2; j++) {
    const p = z + j * d * 0.295;
    g.quad(
      [edge, y - 1.11, p - 0.684],
      [edge, y - 1.11, p + 0.684],
      [edge, y + 0.91, p + 0.684],
      [edge, y + 0.91, p - 0.684],
      dark,
    );
    const q = x + w * 0.303 * j,
      b = z + d * 0.5 + 0.045;
    g.quad(
      [q - 0.68, y - 1.09, b],
      [q + 0.68, y - 1.09, b],
      [q + 0.68, y + 0.92, b],
      [q - 0.68, y + 0.92, b],
      dark,
    );
    g.box(edge + a * 0.169, y - 1.126, p, 0.54, 0.106, 1.52, white, plaster);
    for (const dir of sides) {
      const offset = dir * 0.91;
      g.quad(
        [q + offset - 0.159, y - 1.08, b + 0.047],
        [q + offset + 0.159, y - 1.08, b + 0.047],
        [q + offset + 0.159, y + 0.92, b + 0.047],
        [q + offset - 0.159, y + 0.92, b + 0.047],
        blue,
        plaster,
      );
      g.quad(
        [edge + a * 0.04, y - 1.08, p + offset - 0.15],
        [edge + a * 0.04, y - 1.08, p + offset + 0.15],
        [edge + a * 0.04, y + 0.92, p + offset + 0.15],
        [edge + a * 0.04, y + 0.92, p + offset - 0.15],
        blue,
        plaster,
      );
    }
    for (let v = y - 4.1; v > 2.95; v -= 4.15) {
      const top = v + 1.23,
        bottom = v - 1.31;
      g.quad([edge, bottom, p - 0.79], [edge, bottom, p + 0.79], [edge, top, p + 0.79], [edge, top, p - 0.79], ink);
      g.quad([q - 0.81, bottom, b], [q + 0.81, bottom, b], [q + 0.81, top, b], [q - 0.81, top, b], ink);
      g.quad(
        [q - 0.876, bottom, b + 0.22],
        [q + 0.876, bottom, b + 0.22],
        [q + 0.876, bottom + 0.16, b + 0.22],
        [q - 0.876, bottom + 0.16, b + 0.22],
        blue,
        plaster,
      );
    }
  }
  if (h < 17) {
    for (let j = 0; j < 12; j++) {
      const left = z - d * 0.456 + j * d * 0.076,
        right = left + d * 0.076,
        color = j % 2 ? white : dark === ink ? 0xfa5c3c : blue;
      g.quad(
        [edge, 5.47, left],
        [edge, 5.47, right],
        [edge + a * 2.39, 4.87, right],
        [edge + a * 2.39, 4.87, left],
        color,
        plaster,
      );
      g.quad(
        [edge + a * 2.39, 4.87, left],
        [edge + a * 2.39, 4.87, right],
        [edge + a * 2.39, 4.56, right],
        [edge + a * 2.39, 4.56, left],
        color,
        plaster,
      );
    }
  }
  g.box(edge + a * 0.443, h - 3.57, z, 1.854, 0.294, d - 0.5, white, plaster);
  g.box(edge + a * 1.22, h - 2.61, z, 0.073, 0.105, d - 0.69, blue);
  g.box(edge + a * 0.82, h - 3.28, z + d * 0.19, 0.68, 0.432, d * 0.33, 0x59742b, leaf);
  g.box(edge + a * 0.94, h - 3.09, z + d * 0.19, 0.44, 0.33, d * 0.341, 0xe4295d, leaf);
  for (let i = 0; i < 6; i++)
    g.box(edge + a * 1.22, h - 3.08, z + ((i - 2.5) * (d - 0.69)) / 5, 0.067, 0.88, 0.065, blue);
  if (r() > 0.63) {
    const R = w * 0.366;
    drum(
      g,
      x,
      z,
      [
        [h, R],
        [h + 2.45, R],
        [h + 2.55, R + 0.19],
      ],
      stucco,
      plaster,
    );
    drum(
      g,
      x,
      z,
      [
        [h + 2.55, R + 0.16],
        [h + 2.59 + R * 0.56, R * 0.893],
        [h + 2.55 + R * 0.91, R * 0.54],
        [h + 2.59 + R, 0],
      ],
      blue,
      plaster,
      18,
    );
    g.box(x, h + 3 + R, z, 0.153, 1.4, 0.153, white, plaster);
  } else if (r() > 0.49) {
    g.box(x, h + 1.6, z, w * 0.54, 3.2, d * 0.83, white, plaster);
    g.box(x, h + 3.26, z, w * 0.59, 0.19, d * 0.86, blue);
  }
}
function palm(g: Batch, x: number, y: number, z: number, h: number, r: Dice) {
  const tx = x + (r() - 0.5) * h * 0.38;
  const stem: P = [tx, y + h, z];
  g.beam([x, y - 1, z], stem, 0.31, 0.32, 0x956949, plaster);
  // Project the shadow from each crown onto its own horizontal promenade.
  const v = (u: number, k: number): P => [x + u * 2.19, y + 0.025, z + u * 6.46 + k];
  g.quad(v(0, -0.17), v(0, 0.17), v(1, 0.17), v(1, -0.17), 0x837864, plaster);
  for (let i = 0; i < 10; i++) {
    const a = 2.4 * i;
    const q = (f: number, k: number): P => [
      x + 2.19 + Math.cos(a) * f - k * Math.sin(a),
      y + 0.027,
      z + 6.46 + Math.sin(a) * f + k * Math.cos(a),
    ];
    g.quad(q(0, 0), q(1.7, -0.39), q(3.43, 0), q(1.7, 0.39), 0x837864, plaster);
  }
  const turn = r() * tau;
  for (let j = 0; j < 11; j++) {
    const a = turn + j * 2.39,
      dx = Math.sin(a),
      dz = Math.cos(a);
    const d = h * (0.28 + 0.17 * r()),
      lift = j % 2 ? 0.21 : 0.109;
    const c = j % 3 === 0 ? 0x8dbf3a : j % 3 === 1 ? 0x598323 : 0x398847;
    const blade = (u: number, v: number): P => [
      tx + d * u * dx + v * dz,
      y + h + (4 * lift * u * (1 - u) - u * u * (j % 2 ? 0.03 : 0.24)) * h - Math.abs(v) * 0.36,
      z + d * u * dz - v * dx,
    ];
    for (const k of sides)
      for (let l = 0; l < 4; l++) {
        const u = l / 4,
          v = u + 0.25;
        g.quad(
          blade(u, 0),
          blade(v, 0),
          blade(v, k * 0.61 * Math.sin(v * Math.PI)),
          blade(u, k * 0.61 * Math.sin(u * Math.PI)),
          c,
          leaf,
        );
      }
  }
}

function lighthouse(g: Batch, x: number) {
  drum(
    g,
    x,
    0,
    [
      [-1, 8],
      [4, 7],
      [5.3, 5],
    ],
    0xc5ac86,
    limestone,
    16,
  );
  for (let j = 0; j < 5; j++)
    drum(
      g,
      x,
      0,
      [
        [5 + j * 5.7, 4.7 - j * 0.46],
        [10.7 + 5.7 * j, 4.24 - j * 0.46],
      ],
      j % 2 ? 0xed4825 : white,
      plaster,
      18,
    );
  drum(
    g,
    x,
    0,
    [
      [33.5, 2.38],
      [34.84, 3.78],
      [35.21, 3.78],
      [35.24, 2.51],
    ],
    ink,
  );
  drum(
    g,
    x,
    0,
    [
      [35.18, 2.44],
      [39.34, 2.44],
    ],
    0xffd26e,
    2,
  );
  drum(
    g,
    x,
    0,
    [
      [39.27, 3.27],
      [41.63, 0.69],
      [41.74, 0],
    ],
    0xd93924,
    plaster,
    18,
  );
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    g.box(x + 2.46 * Math.cos(a), 37.29, 2.46 * Math.sin(a), 0.25, 4.31, 0.25, ink);
  }
  g.box(x, 42.66, 0, 0.163, 2.94, 0.163, ink);
  g.box(x, 44.22, 0, 0.43, 0.43, 0.43, amber, 2);
}
function sail(g: Batch, x: number, k: number, h: number) {
  drum(
    g,
    x,
    0,
    [
      [-1, 1.57],
      [1.13, 2.11],
      [1.19, 1.88],
      [1.23, 0],
    ],
    white,
    plaster,
  );
  g.box(x, 1.056, 0, 3.66, 0.86, 10.66, white, plaster);
  g.box(x, 1.01, 0, 3.732, 0.191, 10.79, ink);
  g.box(x, h / 2, 0, 0.148, h, 0.148, ink);
  const cloth = (u: number, v: number): P => [
    x + v * u * 6.81 + 1.45 * Math.sin(Math.PI * u) * v,
    2.1 + (1 - v) * (h - 2.5) + u * v * 1.49,
    v * u * 2.7,
  ];
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 5; j++) {
      const u = j / 5,
        v = i / 7;
      g.quad(
        cloth(u, v),
        cloth(u + 0.2, v),
        cloth(u + 0.2, v + 1 / 7),
        cloth(u, v + 1 / 7),
        i === 2 || i === 5 ? k : white,
        plaster,
      );
    }
}

// A stratified landform with a chipped crown. The same profile supplies
// the rock normal shading and a partially translucent ice face.
function peak(g: Batch, x: number, y: number, z: number, w: number, h: number, d: number, cold: boolean, r: Dice) {
  const n = cold ? 8 : 11,
    levels = cold ? [0, 0.37, 0.79, 1, 1.035] : [0, 0.13, 0.48, 0.54, 0.85, 0.96, 1];
  const shift = (r() - 0.5) * w,
    ang = r() * tau;
  const base = cold ? 0x7bbdef : [0xccaa86, 0xe9c999, 0xd1936a, 0xe3b98e][Math.floor(r() * 4)];
  const radii = Array.from({ length: n }, () => 0.79 + 0.31 * r());
  const rows = levels.map((a, j) =>
    radii.map((radius, i): P => {
      const f = ang + (tau * i) / n;
      const top = j === levels.length - 1;
      const k = top ? 0.034 : radius * (1.09 - a * (cold ? 0.6 : 0.48) + 0.22 * r());
      return [
        x + Math.cos(f) * w * k + shift * a,
        y + h * (a + (top ? 0 : (r() - 0.51) * (cold ? 0.21 : 0.076))),
        z + Math.sin(f) * d * k,
      ];
    }),
  );
  for (let i = 0; i < n; i++)
    for (let j = 1; j < rows.length; j++) {
      const k = (i + 1) % n,
        top = j === levels.length - 1;
      g.quad(
        rows[j - 1][k],
        rows[j - 1][i],
        rows[j][i],
        rows[j][k],
        top ? (cold ? 0xd4ecff : 0x75a935) : base,
        top && !cold ? leaf : cold ? ice : limestone,
      );
    }
}

function crossing(g: Batch, s: number, cold: boolean) {
  g.bank(s, cold ? 2 : 1);
  if (!cold) {
    // A stone railway with a wide navigable span and small arcade above.
    for (const i of [-1, 0, 1]) {
      const x = i * 58;
      for (let j = 0; j < 22; j++) {
        const point = (k: number, r: number, z: number): P => [
          x + Math.cos((Math.PI * k) / 22) * r,
          5.1 + Math.sin((Math.PI * k) / 22) * r * 0.77,
          z,
        ];
        const color = j % 2 ? 0xf9dfb6 : 0xd9b991;
        for (const z of [-5, 5]) {
          g.quad(point(j, 24, z), point(j, 28, z), point(j + 1, 28, z), point(j + 1, 24, z), color, limestone);
          g.quad(
            point(j, 28, z),
            [point(j, 28, z)[0], 30, z],
            [point(j + 1, 28, z)[0], 30, z],
            point(j + 1, 28, z),
            0xdebc94,
            limestone,
          );
        }
        g.quad(point(j, 24, 5), point(j + 1, 24, 5), point(j + 1, 24, -5), point(j, 24, -5), 0x977257, limestone);
      }
    }
    for (const d of sides) {
      g.box(d * 29, 13, 0, 9.96, 34, 10.22, 0xc9a886, limestone);
      g.box(d * 29, 4.7, 0, 11.96, 2.39, 11.41, white, plaster);
      for (let i = 0; i < 8; i++) g.box(d * (i * 8 + 4), 32.25, 0, 1.93, 5.1, 8, 0xe8c496, limestone);
    }
    for (const h of [30, 35]) g.box(0, h, 0, 148, 1.41, 10.99, white, plaster);
    g.box(0, 36, 0, 137, 1, 7.88, 0xe98139);
  } else {
    // Segmented electroluminescent arches around the research corridor.
    for (let i = 0; i < 30; i++) {
      const point = (k: number, r: number, z: number): P => [
        Math.cos((k * Math.PI) / 30) * r,
        Math.sin((k * Math.PI) / 30) * r,
        z,
      ];
      for (const z of [-3.35, 3.35]) {
        g.beam(point(i, 27, z), point(i + 1, 27, z), 1.75, 1.51, 0x435382);
        g.beam(point(i, 26.24, z + 0.72), point(i + 1, 26.24, z + 0.72), 0.24, 0.39, i % 5 ? teal : 0xf68bff, 2);
      }
      g.beam(point(i, 27, -3.35), point(i + 1, 27, 3.35), 0.232, 0.244, 0xadc4ea);
      if (i % 3 === 0) g.beam(point(i, 27, -3.35), point(i, 27, 3.35), 0.72, 0.72, 0x7886aa);
    }
  }
}

export function coastline(g: Batch, start: number, track: number, r: Dice) {
  const cold = track === 2;
  for (const a of sides) {
    const d = start + 80;
    const village = !cold && Math.sin(d * 0.0066 + a) > 0.03;
    const dense = cold && ((d > 530 && d < 1115) || (d > 1850 && d < 2250));
    g.align(river(d, track), 0, -d);
    for (let j = 0; j < 4; j++) {
      const w = 52 + 61 * r();
      peak(g, a * (w + 137 + r() * 110), -14, j * 48 - 70, w, 89 + r() * (cold ? 159 : 112), 81, cold, r);
    }
    for (let j = 0; j < 5; j++) {
      const s = start + j * 32;
      g.align(river(s, track), 0, -s);
      const w = 19 + r() * 21;
      const base = 37 + w * 1.45 + 17 * r();
      peak(g, a * base, -7, 0, w, (village ? 41 : 23) + r() * (dense ? 113 : 74), 24, cold, r);
      if (village) {
        for (let l = 0; l < 3; l++) {
          town(g, a * (37 + l * 12), 8 + l * 7 + r() * 8, l * 5 - 6, 9 + r() * 4, r);
        }
      } else if (cold) {
        if (!dense && j === 3) {
          g.bank(s, track);
          drum(
            g,
            a * 36,
            0,
            [
              [-1, 4],
              [12, 3.3],
              [15, 6.6],
              [18, 6.6],
              [22, 3.45],
            ],
            0x58638a,
          );
          drum(
            g,
            a * 36,
            0,
            [
              [15.2, 6.75],
              [16, 6.75],
            ],
            teal,
            2,
          );
          g.box(a * 36, 31, 0, 0.332, 28, 0.324, 0xb6c1dc);
          g.box(a * 36, 45, 0, 0.55, 0.72, 0.55, 0xff2854, 2);
        } else peak(g, a * (39 + 12 * r()), -2, 0, 9, 4 + 39 * r(), 10, true, r);
      } else if (j === 3) {
        if (Math.cos(s * 0.013 + a) > 0.49) lighthouse(g, a * 43);
        else sail(g, a * 34, j % 2 ? 0xd94528 : blue, 15 + 8 * r());
      }
    }
    for (let j = 0; j < 10; j++) {
      const s = start + j * 16;
      g.bank(s, track);
      if (village) {
        g.box(a * 31.4, 0.721, 0, 18, 3.06, 22.7, 0xe3c699, limestone);
        g.box(a * 22.48, 2.23, 0, 0.56, 0.47, 21.98, white, plaster);
        palm(g, a * (26.17 + 2.1 * r()), 2.25, 0, 7 + r() * 7, r);
      } else if (j % 2 === 0) {
        peak(g, a * (28 + 6 * r()), -1, 0, 4.67, cold ? 2.36 + r() * 6 : 2 + 6 * r(), 5, cold, r);
      }
      if (cold) {
        g.box(a * 20.8, 0.324, 0, 0.387, 0.619, 19.5, 0x25335b);
        g.box(a * 20.48, 0.658, 0, 0.181, 0.137, 18.42, j % 3 ? teal : 0xff60ab, 2);
        g.box(a * 20.62, 1.76, 0, 0.365, 3.9, 0.45, 0x56628d);
        g.box(a * 20.62, 3.48, 0, 0.46, 0.91, 0.52, teal, 2);
      } else {
        drum(
          g,
          a * 20.1,
          0,
          [
            [-0.38, 0.63],
            [0.39, 0.599],
            [1.37, 0.282],
            [1.63, 0.082],
          ],
          j % 2 ? 0xfa4f1b : white,
          plaster,
          8,
        );
        drum(
          g,
          a * 20.1,
          0,
          [
            [0.68, 0.554],
            [0.94, 0.46],
          ],
          j % 2 ? white : 0xf13613,
          plaster,
          8,
        );
      }
    }
  }
  for (const s of cold ? [195, 636, 721, 806, 1308, 1950, 2475, 2570, 2900] : [254, 944, 1633, 2285, 2914])
    if (s >= start && s < start + 160) crossing(g, s, cold);
}

export function balloon(g: Batch, tint: number) {
  const profile = [
    [0, 1.31],
    [2, 2.15],
    [5.43, 5.17],
    [9, 7.12],
    [12.35, 7.57],
    [15.11, 6.75],
    [17.71, 4.39],
    [18.88, 0.18],
  ];
  const pt = (j: number, i: number): P => {
    const a = (tau * i) / 48,
      R = profile[j][1] * (i % 2 ? 0.937 : 1);
    return [R * Math.cos(a), profile[j][0], R * Math.sin(a)];
  };
  for (let i = 0; i < 48; i++)
    for (let j = 1; j < profile.length; j++) {
      const color = (Math.floor(i / 4) % 2 === 0) !== (j === 4) ? tint : white;
      g.quad(pt(j - 1, i + 1), pt(j - 1, i), pt(j, i), pt(j, i + 1), color, plaster);
    }
  g.box(0, -2.61, 0, 2.19, 1.54, 1.81, 0xae6d36);
  for (const a of sides)
    for (const b of sides) g.beam([a, -2, b * 0.75], [a * 0.91, 1, b * 0.87], 0.079, 0.077, ink);
  g.box(0, -0.415, 0, 0.571, 1.066, 0.612, 0xff8118, 2);
}
