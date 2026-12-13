import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Station tuples describe longitudinal sections [z, centre, beam, keel, deck].
// Keep an actual centre tunnel between the sponsons, including below the nose.
type Section = [number, number, number, number, number];
export function prototypeHull(model: number) {
  const viper = model === 3,
    kite = model === 4;
  const boat = new T.Group();
  const skins: Record<string, T.BufferGeometry[]> = {
    rosso: [],
    ceramic: [],
    alloy: [],
    glass: [],
    ice: [],
    amber: [],
    stop: [],
  };
  function shell(material: string, sections: Section[], side = 1) {
    const verts: number[] = [],
      indices: number[] = [];
    for (const [z, x, w, lo, hi] of sections) {
      for (const [u, v] of [
        [-0.67, 0],
        [0.67, 0],
        [1, 0.49],
        [0.84, 0.85],
        [0.54, 1],
        [-0.54, 1],
        [-0.84, 0.85],
        [-1, 0.49],
      ])
        verts.push((x + w * u) * side, lo + (hi - lo) * v, z);
    }
    const last = sections.length * 8 - 8;
    for (let i = 0; i < 8; i++) {
      const n = (i + 1) % 8;
      if (i > 0 && i < 7) indices.push(0, n, i, last, last + i, last + n);
      for (let j = 0; j < last; j += 8) indices.push(j + i, j + n, j + i + 8, j + n, j + n + 8, j + i + 8);
    }
    if (side < 0) indices.reverse();
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    skins[material].push(geo.toNonIndexed());
    geo.dispose();
  }
  function jet(x: number, y: number, z: number, r: number) {
    // Radial diffuser teeth, concentric cooling jackets and centre hub.
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const fin = new T.BoxGeometry(0.026, r * 0.32, 0.24)
        .rotateZ(-a)
        .translate(x + Math.sin(a) * r * 0.99, y + Math.cos(a) * r * 0.99, z - 0.025);
      skins.alloy.push(fin.toNonIndexed());
      fin.dispose();
    }
    for (const [radius, section, depth, name] of [
      [0.91, 0.042, 0.085, 'ceramic'],
      [0.56, 0.082, 0.08, 'alloy'],
      [0.32, 0.19, 0.09, 'alloy'],
      [0.18, 0.047, 0.154, 'amber'],
    ] as const) {
      const hoop = new T.TorusGeometry(radius * r, section * r, 8, 36).translate(x, y, z + depth);
      skins[name].push(hoop.toNonIndexed());
      hoop.dispose();
    }
    for (const [outer, inner, depth, offset, mat] of [
      [1.14, 1.22, 0.96, -0.54, 'alloy'],
      [1.16, 1.16, 0.093, -0.19, 'ice'],
      [1, 1, 0.117, -0.038, 'alloy'],
      [0.82, 0.82, 0.031, 0.034, 'ice'],
    ] as const) {
      const geo = new T.CylinderGeometry(r * outer, r * inner, depth, 24)
        .rotateX(Math.PI * 0.5)
        .translate(x, y, z + offset);
      skins[mat].push(geo.toNonIndexed());
      geo.dispose();
    }
  }
  const nose = viper ? -4.21 : kite ? -2.94 : -4.38;
  const high = viper ? 1.19 : kite ? 1.03 : 1.55;
  shell('rosso', [
    [nose, 0, 0.065, 0.37, 0.45],
    [-2.65, 0, kite ? 0.32 : 0.55, 0.21, 0.76],
    [-1.28, 0, 0.91, 0.05, 1.04],
    [0.58, 0, 1.03, 0.04, 1.08],
    [2.25, 0, 0.89, 0.23, 1.01],
    [3.32, 0, 0.74, 0.34, 0.78],
  ]);
  shell('alloy', [
    [nose + 0.12, 0, 0.15, 0.25, 0.36],
    [-1, 0, 0.84, -0.23, 0.43],
    [1.5, 0, 0.97, -0.21, 0.43],
    [3.4, 0, 0.69, -0.04, 0.45],
  ]);
  shell('glass', [
    [-1.58, 0, 0.21, 0.8, 0.89],
    [-0.52, 0, 0.61, 0.92, high + 0.32],
    [0.56, 0, 0.66, 0.97, high + 0.39],
    [1.18, 0, 0.52, 0.9, high + 0.13],
    [1.66, 0, 0.27, 0.87, 1.01],
  ]);
  shell('ceramic', [
    [0.7, 0, 0.69, 1, high + 0.38],
    [0.81, 0, 0.72, 1, high + 0.37],
    [1.79, 0, 0.56, 0.78, 1.11],
    [2.55, 0, 0.26, 0.65, 0.82],
  ]);
  for (const s of [-1, 1]) {
    const x = viper ? 1.71 : kite ? 1.835 : 1.247;
    const tail = viper ? 3.54 : kite ? 3.24 : 3.78;
    const tip = viper ? -2.43 : kite ? -3.87 : -3.24;
    shell(
      'alloy',
      [
        [tip, 1.75, 0.05, 0.22, 0.33],
        [-1.5, 1.62, 0.39, -0.14, 0.36],
        [1.68, x, 0.5, -0.25, 0.44],
        [tail - 0.2, x, 0.38, -0.16, 0.53],
      ],
      s,
    );
    shell(
      'rosso',
      [
        [tip, 1.75, 0.054, 0.26, 0.39],
        [-1.39, 1.63, 0.43, 0.22, 0.7],
        [0.81, x, 0.52, 0.13, 0.93],
        [tail - 0.86, x, 0.54, 0.11, 1.06],
        [tail - 0.23, x, 0.43, 0.23, 0.96],
      ],
      s,
    );
    shell(
      'ice',
      [
        [tip + 0.3, 1.85, 0.024, 0.37, 0.39],
        [-1.24, 2.035, 0.04, 0.47, 0.54],
        [0.38, x + 0.48, 0.028, 0.52, 0.585],
      ],
      s,
    );
    shell(
      'rosso',
      [
        [-1.82, 0.59, 0.19, 0.36, 0.53],
        [kite ? -1.57 : 0.13, 1.1, 1.12, 0.28, 0.69],
        [1.06, 1.18, 1.15, 0.42, 0.71],
        [2.25, 1.25, 0.62, 0.49, 0.59],
      ],
      s,
    );
    shell(
      'ceramic',
      [
        [-1.72, 0.42, 0.05, 0.62, 0.74],
        [0.45, 0.82, 0.06, 0.93, 1.04],
        [2.43, 1.44, 0.12, 0.87, 1.02],
      ],
      s,
    );
    if (viper) {
      shell(
        'rosso',
        [
          [0.13, 1.96, 0.14, 0.57, 0.72],
          [2.44, 2.2, 0.09, 0.63, 1.91],
          [3.2, 2.38, 0.048, 0.55, 2.12],
          [3.09, 2.36, 0.036, 0.52, 0.66],
        ],
        s,
      );
      shell(
        'ice',
        [
          [0.38, 1.98, 0.065, 0.81, 0.87],
          [3.22, 2.38, 0.063, 2.08, 2.14],
        ],
        s,
      );
    } else if (kite) {
      shell(
        'rosso',
        [
          [-2.81, 1.55, 0.14, 0.42, 0.58],
          [-1.35, 1.93, 0.53, 0.45, 0.83],
          [-0.18, 2.37, 0.25, 0.59, 0.89],
          [0.49, 2.48, 0.06, 1.14, 1.27],
        ],
        s,
      );
      shell(
        'amber',
        [
          [-0.3, 2.51, 0.072, 0.77, 0.83],
          [0.5, 2.48, 0.074, 1.22, 1.3],
        ],
        s,
      );
      shell(
        'alloy',
        [
          [1.92, x, 0.116, 0.71, 1.02],
          [2.75, x, 0.12, 0.84, 1.43],
          [3.15, x, 0.065, 0.95, 1.46],
        ],
        s,
      );
    } else {
      shell(
        'rosso',
        [
          [-1.68, 1.53, 0.2, 0.39, 0.61],
          [0.64, 1.84, 0.45, 0.27, 1.07],
          [2.15, 1.79, 0.49, 0.34, 1.43],
          [3.17, 1.73, 0.42, 0.54, 1.21],
        ],
        s,
      );
      shell(
        'alloy',
        [
          [1.07, 1.73, 0.31, 0.95, 1.1],
          [1.21, 1.73, 0.34, 0.94, 1.34],
          [2.68, 1.73, 0.27, 1.12, 1.32],
        ],
        s,
      );
      for (let i = 0; i < 5; i++)
        shell(
          'amber',
          [
            [1.4 + i * 0.22, 1.76, 0.17, 1.32, 1.36],
            [1.47 + i * 0.22, 1.76, 0.17, 1.32, 1.36],
          ],
          s,
        );
    }
    jet(s * x, kite ? 0.526 : 0.58, tail, kite ? 0.31 : 0.38);
    shell(
      'stop',
      [
        [tail - 0.64, x, 0.32, 0.94, 1.04],
        [tail - 0.55, x, 0.31, 0.95, 1.05],
      ],
      s,
    );
  }
  if (model !== 5) {
    for (let j = 0; j < 8; j++) {
      const z = 1.58 + j * 0.206;
      const vent = new T.BoxGeometry(1.05 - 0.044 * j, 0.068, 0.107)
        .rotateX(0.26)
        .translate(0, 1.21 - j * 0.055, z);
      skins.alloy.push(vent.toNonIndexed());
      vent.dispose();
    }
    const bar = new T.BoxGeometry(1.24, 0.088, 0.08).translate(0, 0.66, 3.349);
    skins.stop.push(bar.toNonIndexed());
    bar.dispose();
  }
  if (kite)
    shell('rosso', [
      [2.63, 0, 2.15, 1.32, 1.44],
      [3.11, 0, 2.31, 1.38, 1.5],
    ]);
  if (!kite && !viper) jet(0, 0.657, 3.94, 0.46);
  const colors: Record<string, number> = {
    rosso: 0xe63425,
    glass: 0x102439,
    ceramic: 0xeff4f7,
    alloy: 0x343b47,
    amber: 0xff8700,
    ice: 0x3fcaff,
    stop: 0xff4231,
  };
  for (const [name, parts] of Object.entries(skins)) {
    if (!parts.length) continue;
    for (const g of parts) {
      g.deleteAttribute('uv');
      g.computeVertexNormals();
    }
    const geometry = mergeGeometries(parts);
    const mat = new T.MeshStandardMaterial({
      name,
      color: colors[name],
      metalness: name === 'glass' ? 0.62 : 0.39,
      roughness: 0.27,
    });
    boat.add(new T.Mesh(geometry, mat));
    for (const part of parts) part.dispose();
  }
  return boat;
}
