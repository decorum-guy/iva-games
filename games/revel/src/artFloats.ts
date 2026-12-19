import * as T from 'three';
import { canvasTexture, rand } from './artPalette';

export const tau = Math.PI * 2;
const { sin, cos } = Math;
const v = (p: number[]) => new T.Vector3(...p);
export const rgb = (colour: T.ColorRepresentation) => new T.Color(colour);

// A sculpted part is one indexed surface. 'shine' is foil, 'paint' is lacquer,
// 'lit' is used only for the luminous elements of the float.
export class Batch {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  add(g: T.BufferGeometry, color: T.ColorRepresentation, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const c = rgb(color);
    if (rx || ry || rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)));
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      i = g.getIndex(),
      start = this.pos.length / 3;
    for (let j = 0; j < p.count; j++) {
      this.pos.push(x + p.getX(j), y + p.getY(j), z + p.getZ(j));
      this.nor.push(n.getX(j), n.getY(j), n.getZ(j));
      this.col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < (i ? i.count : p.count); j++) this.idx.push(start + (i ? i.getX(j) : j));
    g.dispose();
    return this;
  }
  box(
    c: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rz = 0,
    ry = 0,
  ) {
    return this.add(new T.BoxGeometry(w, h, d), c, x, y, z, 0, ry, rz);
  }
  bead(
    c: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    r = 0,
    segments = 12,
  ) {
    return this.add(
      new T.SphereGeometry(1, segments, Math.max(4, segments / 2)).scale(w, h, d),
      c,
      x,
      y,
      z,
      0,
      0,
      r,
    );
  }
  cord(c: T.ColorRepresentation, pts: number[][], radius: number, segments = 16, closed = false) {
    return this.add(
      new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v), closed), segments, radius, 6, closed),
      c,
    );
  }
  bake() {
    const geo = new T.BufferGeometry();
    geo.setIndex(this.idx);
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    return geo;
  }
}
function finish() {
  const grain = canvasTexture(256, 256, (c) => {
    const seed = rand(8301),
      d = c.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const x = i % 256,
        y = Math.floor(i / 256),
        v = seed();
      const f =
        235 +
        8 * Math.sin(0.31 * y + 0.7 * Math.sin(0.21 * x)) +
        (v - 0.5) * 24 +
        10 * Math.cos(x * 0.17 + y * 0.44);
      d.data[4 * i] = f;
      d.data[4 * i + 1] = f;
      d.data[4 * i + 2] = f;
      d.data[4 * i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
    for (let j = 0; j < 110; j++) {
      c.fillStyle = j % 2 ? '#ffffff35' : '#5133231a';
      c.fillRect(256 * seed(), 256 * seed(), 54 * seed(), 0.82);
    }
  });
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  return grain;
}
function plateUV(geo: T.BufferGeometry) {
  const pos = geo.getAttribute('position'),
    uv = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    uv.push(x * 0.75 + z * 0.32, y * 0.78 - z * 0.47);
  }
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
}
function part() {
  const paint = new Batch(),
    shine = new Batch(),
    lit = new Batch(),
    node = new T.Group();
  function build() {
    for (const [b, mat] of [
      [paint, { metalness: 0.25, roughness: 0.27 }],
      [shine, { metalness: 0.79, roughness: 0.23 }],
      [lit, null],
    ] as const) {
      if (!b.pos.length) continue;
      node.add(
        new T.Mesh(
          b.bake(),
          mat
            ? new T.MeshStandardMaterial({ vertexColors: true, ...mat })
            : new T.MeshBasicMaterial({ vertexColors: true }),
        ),
      );
    }
    return node;
  }
  return { node, paint, shine, lit, build };
}
const gold = '#ffc56a',
  copper = '#cc753a',
  ink = '#171029',
  pearl = '#fff6db',
  light = rgb('#ffe599').multiplyScalar(2.9);
// Blade outline in the local XY plane; bevels catch moving reflections.
function blade(p: ReturnType<typeof part>, path: number[][], base: T.ColorRepresentation, thickness = 0.045) {
  const shape = new T.Shape();
  shape.moveTo(...(path[0] as [number, number]));
  shape.splineThru(path.slice(1).map((a) => new T.Vector2(...a)));
  shape.closePath();
  const g = new T.ExtrudeGeometry(shape, {
    curveSegments: 2,
    depth: thickness,
    bevelSegments: 2,
    bevelSize: 0.018,
    bevelThickness: 0.016,
  }).translate(0, 0, -thickness / 2);
  p.paint.add(g, base);
  p.shine.cord(
    gold,
    path.slice(0, -1).map(([x, y]) => [x, y, 0]),
    0.038,
    32,
    true,
  );
}
function whale(hue: T.Color) {
  const partMain = part(),
    { shine, paint, lit } = partMain;
  // Revolved, asymmetric hull. x, height of the keel centre, vertical and horizontal radii.
  const stations = [
    [-2.82, 0.14, 0.12, 0.17],
    [-2.35, 0.02, 0.28, 0.31],
    [-1.6, -0.04, 0.46, 0.54],
    [-0.86, 0, 0.76, 0.82],
    [0.04, 0.03, 0.96, 1.08],
    [1.08, 0.06, 1.05, 1.16],
    [1.85, 0.07, 1.02, 1.14],
    [2.4, 0.09, 0.81, 1],
    [2.77, 0.1, 0.56, 0.78],
    [2.96, 0.12, 0.22, 0.38],
    [3.02, 0.15, 0.01, 0.01],
  ];
  const enamel = hue.clone().lerp(rgb('#082746'), 0.93),
    jade = rgb('#0c6574').lerp(hue, 0.085);
  // Construct separate longitudinal plates around the hull with a true curved normal field.
  const hull = (a: number[], s: number, inflate = 0) => [
    a[0],
    a[1] + (a[2] + inflate) * sin(s),
    (a[3] + inflate) * cos(s),
  ];
  const longitudinal = (s: number, inflate = 0) => stations.map((a) => hull(a, s, inflate));
  for (let k = 0; k < 16; k++) {
    const u = (k * tau) / 16,
      w = ((k + 1) * tau) / 16;
    const g = new T.PlaneGeometry(1, 1, 20, 3),
      pos = g.getAttribute('position');
    for (let i = 0; i < 4; i++) {
      const curve = new T.CatmullRomCurve3(longitudinal(T.MathUtils.lerp(u, w, i / 3)).map(v));
      curve.getPoints(20).forEach(({ x, y, z }, j) => pos.setXYZ(i * 21 + j, x, y, z));
    }
    g.scale(1, 1, -1);
    g.computeVertexNormals();
    paint.add(
      g,
      k > 8 && k < 15
        ? pearl
        : k === 8 || k === 15
          ? jade
          : k % 3 === 0
            ? enamel.clone().multiplyScalar(1.6)
            : enamel,
    );
    shine.cord(
      k > 8 && k < 15 ? copper : gold,
      longitudinal(u, 0.006),
      k === 0 || k === 8 ? 0.047 : 0.018,
      28,
    );
  }
  for (const [j, a] of stations.entries()) {
    if (![0, 2, 3, 4, 5, 7].includes(j)) continue;
    const hoop = Array.from({ length: 28 }, (_, i) => hull(a, (i * tau) / 28, 0.018));
    shine.cord(gold, hoop, j === 4 || j === 2 ? 0.052 : 0.033, 36, true);
    for (const i of [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27]) {
      const [x, y, z] = hoop[i];
      shine.bead(copper, x, y, z, 0.044, 0.044, 0.044, 0, 6);
    }
  }
  for (const sign of [-1, 1]) {
    // Jewel eyes, viewing ports and grin.
    shine.bead(gold, 1.98, 0.2, sign * 1.1, 0.235, 0.235, 0.107);
    paint.bead(ink, 2, 0.2, sign * 1.14, 0.184, 0.181, 0.105);
    lit.bead(light, 2.053, 0.246, sign * 1.232, 0.057, 0.058, 0.022);
    for (const [x, y, z] of [
      [-0.48, 0.16, 0.95],
      [0.34, 0.19, 1.1],
      [0.82, 0.19, 1.13],
      [1.39, 0.19, 1.145],
    ]) {
      shine.bead(gold, x, y, sign * z, 0.19, 0.19, 0.089);
      lit.bead(light, x, y, sign * (z + 0.05), 0.137, 0.137, 0.072);
      shine.box(copper, x, y, sign * (z + 0.12), 0.022, 0.278, 0.018);
    }
    for (let i = 0; i < 4; i++) {
      const x = -1.24 - 0.21 * i;
      shine.bead(gold, x, -0.18, 0.66 * sign - 0.075 * sign * i, 0.041, 0.046, 0.041, 0, 6);
    }
    shine.cord(
      copper,
      [
        [1.27, -0.23, 1.134],
        [2.1, -0.28, 1.048],
        [2.71, -0.2, 0.723],
        [2.97, -0.02, 0.2],
        [3.006, 0.032, 0],
      ].map(([x, y, z]) => [x, y, z * sign]),
      0.052,
    );
    for (let j = 0; j < 7; j++) {
      const x = -1.42 + 0.2 * j;
      lit.bead(hue.clone().multiplyScalar(2.7), x, 0.1 + 0.095 * j, sign * (0.58 + 0.031 * j), 0.052);
    }
  }
  for (const [x, h, r] of [
    [-0.7, 0.87, 0.17],
    [0.15, 1.28, 0.21],
    [0.82, 1.14, 0.2],
  ]) {
    shine.add(new T.CylinderGeometry(r * 0.78, r, 0.46, 16), copper, x, h - 0.1, 0);
    shine.add(new T.CylinderGeometry(r * 1.14, r * 0.98, 0.095, 16), gold, x, h + 0.13, 0);
    lit.add(new T.CylinderGeometry(r * 0.77, r * 0.77, 0.011, 16), light, x, h + 0.18, 0);
  }
  shine.box(copper, 0.42, -1.05, 0, 1.42, 0.1, 0.61);
  for (let i = -1; i < 2; i++) lit.bead(light, 0.43 + 0.45 * i, -1.19, 0, 0.093, 0.149, 0.093);
  const root = partMain.build();
  const paddles = [-1, 1].map((s) => {
    const a = part();
    blade(
      a,
      [
        [0, 0],
        [0.09, 0.39],
        [-0.18, 1],
        [-0.83, 1.6],
        [-1.34, 1.77],
        [-1.16, 1.47],
        [-0.87, 0.63],
        [-0.55, 0.09],
        [0, 0],
      ],
      jade,
    );
    for (const z of [-0.045, 0.045]) {
      a.shine.cord(
        gold,
        [
          [0.02, 0.14, z],
          [-0.09, 0.5, z],
          [-0.46, 1, z],
          [-1.2, 1.69, z],
        ],
        0.022,
      );
      a.lit.bead(hue.clone().multiplyScalar(1.8), -0.42, 0.75, z, 0.077, 0.29, 0.035, 0.61);
    }
    a.shine.bead(gold, 0, 0, 0, 0.26, 0.23, 0.17);
    root.add(a.build());
    a.node.position.set(0.9, -0.31, s * 1.05);
    return a.node;
  });
  const tail = part();
  blade(
    tail,
    [
      [0, 0],
      [0.13, 1.1],
      [-0.36, 1.82],
      [-0.42, 1.36],
      [-0.88, 0.5],
      [-0.8, 0],
      [-0.88, -0.5],
      [-0.42, -1.36],
      [-0.36, -1.82],
      [0.13, -1.1],
      [0, 0],
    ],
    enamel,
  );
  for (const sign of [1, -1])
    for (const z of [-0.043, 0.043]) {
      tail.shine.cord(
        gold,
        [
          [0, 0, z],
          [-0.15, 0.85 * sign, z],
          [-0.4, 1.67 * sign, z],
        ],
        0.028,
      );
      tail.paint.bead(jade, -0.49, 0.62 * sign, z, 0.128, 0.39, 0.029, 0.18 * sign);
    }
  tail.node.position.set(-2.7, 0.16, 0);
  tail.node.rotation.x = Math.PI / 2;
  root.add(tail.build());
  return {
    root,
    animate(t: number, concert: number) {
      tail.node.rotation.z = -0.42 - 0.26 * sin(t * 3);
      paddles.forEach((g, i) => (g.rotation.x = (i * 2 - 1) * (1.7 + 0.3 * cos(t * 3) - concert * 0.64)));
    },
  };
}
function peacock(hue: T.Color) {
  const body = part(),
    { shine, paint, lit } = body;
  const teal = rgb('#087186').lerp(hue, 0.2),
    pewter = rgb('#c1f0ff');
  paint.bead(pearl, 0.14, -0.38, 0, 1.63, 0.88, 0.86, 0, 32);
  paint.bead(teal, -0.24, -0.11, 0, 1.34, 0.74, 0.92, 0, 28);
  const neck = [
    [0.54, -0.48, 0],
    [1, 0.04, 0],
    [1.02, 0.71, 0],
    [0.9, 1.21, 0],
    [1.02, 1.74, 0],
    [1.27, 1.93, 0],
  ];
  paint.cord(teal, neck, 0.28, 24);
  paint.bead(teal, 0.9, 0.03, 0, 0.53, 0.8, 0.6, -0.38, 20);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = -1.05 + i * 0.244;
      shine.bead(gold, x, -0.22, 0.782 * s, 0.36, 0.53, 0.16, -0.86);
      paint.bead(i % 2 ? teal : pewter, x, -0.22, 0.824 * s, 0.31, 0.491, 0.159, -0.86);
    }
    shine.cord(
      gold,
      neck.map(([x, y]) => [x, y, s * 0.275]),
      0.043,
      20,
    );
    shine.bead(gold, 1.42, 2, 0.314 * s, 0.145, 0.12, 0.064);
    paint.bead(ink, 1.44, 2, 0.352 * s, 0.09, 0.08, 0.066);
    lit.bead(light, 1.48, 2.025, 0.408 * s, 0.032);
    for (let j = 0; j < 4; j++) lit.bead(light, -0.45 + j * 0.39, -1, 0.456 * s, 0.069);
  }
  paint.bead(teal, 1.35, 1.96, 0, 0.53, 0.418, 0.374, 0, 24);
  shine.add(new T.ConeGeometry(0.205, 0.63, 12), gold, 1.98, 1.94, 0, 0, 0, -1.73);
  for (let i = -1; i <= 1; i++) {
    shine.cord(
      gold,
      [
        [1.27, 2.21, 0],
        [1.14, 2.48, 0.15 * i],
        [0.94, 2.74, 0.35 * i],
      ],
      0.034,
    );
    lit.bead(hue.clone().multiplyScalar(2.5), 0.94, 2.74, 0.35 * i, 0.084);
  }
  const feather = part();
  blade(
    feather,
    [
      [0, 0],
      [0.178, 0.89],
      [0.28, 1.84],
      [0.455, 2.95],
      [0.34, 3.47],
      [0, 3.92],
      [-0.34, 3.47],
      [-0.455, 2.95],
      [-0.28, 1.84],
      [-0.178, 0.89],
      [0, 0],
    ],
    teal,
    0.027,
  );
  for (const s of [-1, 1]) {
    feather.shine.box(gold, 0, 1.36, 0.039 * s, 0.042, 2.7, 0.037);
    for (let j = 0; j < 5; j++)
      for (const side of [-1, 1]) {
        const x = (0.073 + j * 0.017) * side;
        feather.shine.box(
          j % 2 ? pewter : gold,
          x,
          1.14 + j * 0.277,
          0.039 * s,
          0.023,
          0.55,
          0.031,
          -side * (0.29 + j * 0.063),
        );
      }
  }
  for (const [j, c] of [gold, pewter, ink, hue, ink].entries()) {
    const b = j === 3 ? feather.lit : j % 2 || !j ? feather.shine : feather.paint;
    b.bead(c, 0, 2.98 - j * 0.017, 0, 0.37 - 0.071 * j, 0.57 - 0.107 * j, 0.107 + j * 0.026);
  }
  const model = feather.build();
  const fan = new T.Group();
  fan.position.set(-1.06, -0.12, 0);
  fan.rotation.y = Math.PI / 2;
  for (let i = -5; i <= 5; i++) {
    const f = model.clone();
    f.position.z = (Math.abs(i) % 2) * 0.08;
    fan.add(f);
  }
  const root = body.build();
  root.add(fan);
  return {
    root,
    animate(t: number, concert: number) {
      fan.rotation.x = -0.96 + 0.69 * concert + 0.07 * sin(2 * t);
      fan.children.forEach((f, i) => {
        f.rotation.z = (i - 5) * (0.171 + concert * 0.106) + 0.024 * sin(t * 3 + i * 0.4);
        f.rotation.y = (i - 5) * 0.11 + 0.12 * cos(t * 3 + i * 0.4);
        f.scale.y = 0.92 + 0.05 * sin(i + 3 * t);
      });
    },
  };
}
export function floatModel(id: number, colour: string) {
  const hue = rgb(colour);
  const float = id % 2 ? peacock(hue) : whale(hue);
  // Distinct house colours on the lacquer and feather vanes; brass and ivory
  // are intentionally constant so bright trim survives the distant view.
  const patina = finish();
  const materials = new Set<T.Material>();
  float.root.traverse((m) => {
    if (m instanceof T.Mesh && m.material instanceof T.MeshStandardMaterial && !materials.has(m.material)) {
      materials.add(m.material);
      plateUV(m.geometry);
      m.material.map = patina;
      if (m.material.metalness < 0.5 && id > 1) m.material.color.copy(rgb('#ffffff').lerp(hue, 0.78));
    }
  });
  float.root.rotation.order = 'YXZ';
  return float;
}
