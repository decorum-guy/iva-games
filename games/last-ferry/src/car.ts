import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { specs, wheel, type Car } from './race';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const axles = [
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
];
// Merge stationary parts by finish. Keep suspension, steering and rims independent.
function batch(root: T.Group) {
  const buckets = new Map<T.Material, T.BufferGeometry[]>();
  for (const obj of [...root.children]) {
    if (!(obj instanceof T.Mesh)) continue;
    obj.updateMatrix();
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
    g.applyMatrix4(obj.matrix);
    g.deleteAttribute('uv');
    if (!buckets.has(obj.material)) buckets.set(obj.material, []);
    buckets.get(obj.material)!.push(g);
    root.remove(obj);
  }
  for (const [m, list] of buckets) {
    const mesh = new T.Mesh(mergeGeometries(list), m);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

const V = T.Vector3;
// Section stations are measured from the
// axle midpoint, positive aft. Build the wheel openings into the sill itself.
export function coupe(scene: T.Scene, model: number, color: number) {
  const spec = specs[model],
    gt = model === 2,
    muscle = model === 1;
  const group = new T.Group(),
    body = new T.Group();
  scene.add(group);
  group.add(body);
  const mat = (color: number, metalness = 0.12, roughness = 0.42) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
  const paint = mat(color, 0.46, 0.19),
    seal = mat(0x10151c),
    rubber = mat(0x17191c, 0.02, 0.89),
    chrome = mat(0xc2c9ce, 0.86, 0.2);
  const glass = mat(0x263849, 0.47, 0.12);
  glass.transparent = true;
  glass.opacity = 0.62;
  const light = (color: number) => new T.MeshBasicMaterial({ color });
  const stop = light(0xff381c),
    led = light(0xffb47a),
    head = light(0xffefc2);
  function mesh(p: T.Object3D, geom: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    const a = new T.Mesh(geom, m);
    a.position.set(x, y, z);
    p.add(a);
    a.castShadow = !m.transparent;
    a.receiveShadow = true;
    return a;
  }
  function box(
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    r = 0.012,
  ) {
    return mesh(p, new RoundedBoxGeometry(w, h, l, 1, r), m, x, y, z);
  }
  function strip(p: T.Object3D, m: T.Material, pts: number[][], radius = 0.012) {
    const curve = new T.CatmullRomCurve3(pts.map((a) => new V(...a)));
    return mesh(p, new T.TubeGeometry(curve, Math.max(8, pts.length * 2), radius, 7), m);
  }
  function panels(rows: number[][][], m: T.Material) {
    const pos = rows.flat(2),
      idx: number[] = [],
      n = rows[0].length;
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < n; i++) {
        const a = (j - 1) * n + i - 1;
        idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(body, geo, m);
  }
  const rows: number[][][] = [];
  for (let i = 0; i <= 116; i++) {
    const z = -2.1 + (4.2 * i) / 116,
      d = Math.abs(Math.abs(z) - 1.31);
    const tail = Math.max(0, z / 2.1),
      nose = Math.max(0, -z / 2.1);
    const arch = Math.exp(-d * d * 6);
    const w = muscle
      ? 0.94 + 0.051 * arch - 0.024 * (nose ** 8 + tail ** 8)
      : gt
        ? 0.904 + 0.09 * arch + 0.073 * tail ** 2 - 0.094 * nose ** 6
        : 0.926 + 0.058 * arch - 0.09 * (nose ** 8 + tail ** 8);
    const top = muscle
      ? 0.908 + 0.086 * tail - 0.095 * nose ** 8
      : gt
        ? 0.828 + 0.069 * tail + 0.106 * arch - 0.154 * nose ** 5
        : 0.87 + 0.068 * Math.sin((z + 0.25) * 0.93) - 0.117 * (z / 2.1) ** 8;
    const sill = d < 0.407 ? 0.34 + Math.sqrt(0.408 ** 2 - d * d) : z > 1.69 ? 0.345 : 0.175;
    const edge = [
      [w - 0.04, sill, z],
      [w - 0.006, sill + 0.025, z],
      [w, Math.max(sill + 0.032, top - 0.14), z],
      [w - 0.012, top - 0.044, z],
      [w - 0.055, top, z],
      [w * (muscle ? 0.93 : gt ? 0.73 : 0.79), top + (gt ? -0.035 * arch : 0.026), z],
    ];
    rows.push([
      ...edge,
      [0, top + (gt ? 0.025 - 0.066 * arch : 0.04), z],
      ...edge
        .slice()
        .reverse()
        .map(([x, y, l]) => [-x, y, l]),
    ]);
  }
  panels(rows, paint);
  box(body, seal, 0, 0.232, 0, 1.52, 0.22, 3.77, 0.06);
  box(body, paint, 0, 0.48, -1.99, 1.77, 0.43, 0.25, 0.08);
  box(body, seal, 0, 0.44, -2.102, 1.3, 0.2, 0.035);
  box(body, seal, 0, 0.195, -1.99, 1.84, 0.08, 0.27);
  box(
    body,
    paint,
    0,
    muscle ? 0.649 : 0.565,
    1.94,
    muscle ? 1.9 : gt ? 1.95 : 1.837,
    muscle ? 0.718 : gt ? 0.65 : 0.486,
    0.33,
    muscle ? 0.044 : 0.088,
  );
  box(body, seal, 0, 0.402, 1.96, 1.78, 0.117, 0.335, 0.069);
  box(
    body,
    seal,
    0,
    muscle ? 0.76 : 0.673,
    2.068,
    gt ? 1.921 : 1.77,
    muscle ? 0.318 : gt ? 0.175 : 0.252,
    0.123,
    muscle ? 0.02 : 0.055,
  );
  if (!muscle && !gt) box(body, paint, 0, 0.913, 1.982, 1.83, 0.067, 0.18, 0.032).rotation.x = -0.14;
  box(body, chrome, 0, 0.47, 2.114, 0.49, 0.122, 0.022);
  box(body, seal, 0, 0.47, 2.128, 0.44, 0.085, 0.01);
  for (let i = -2; i <= 2; i++) box(body, chrome, i * 0.065, 0.47, 2.134, 0.038, 0.048, 0.005);
  if (muscle) {
    box(body, chrome, 0, 0.536, 2.12, 1.91, 0.08, 0.097, 0.031);
    box(body, seal, 0, 1.016, 2.015, 1.898, 0.049, 0.203).rotation.x = -0.14;
    for (let i = 0; i < 4; i++)
      box(body, seal, 0, 1.305 - i * 0.079, 0.93 + i * 0.096, 1.41 + i * 0.04, 0.029, 0.134).rotation.x =
        0.18;
  } else {
    box(body, seal, 0, 0.302, 2.01, gt ? 1.94 : 1.48, 0.098, 0.29, 0.042);
    for (let i = -3; i <= 3; i++) {
      if (gt && Math.abs(i) < 2) continue;
      box(body, seal, i * (gt ? 0.23 : 0.14), 0.263, 2.094, 0.027, gt ? 0.177 : 0.116, 0.219).rotation.x =
        -0.25;
    }
  }
  for (let i = -2; i <= 2; i++) box(body, chrome, 0, 0.425 + i * 0.032, -2.125, 1.28, 0.008, 0.018);
  // Framed wraparound glass, polished roof rails and the rear hatch.
  const roof = gt
    ? [
        [-1.33, 0.82, 0.8],
        [-0.6, 1.26, 0.65],
        [-0.28, 1.31, 0.64],
        [0.32, 1.3, 0.626],
        [0.54, 1.276, 0.64],
        [1.52, 0.96, 0.76],
      ]
    : muscle
      ? [
          [-0.98, 0.835, 0.84],
          [-0.37, 1.34, 0.73],
          [-0.21, 1.39, 0.71],
          [0.69, 1.39, 0.72],
          [0.81, 1.356, 0.74],
          [1.39, 0.93, 0.852],
        ]
      : [
          [-1.17, 0.816, 0.839],
          [-0.49, 1.31, 0.692],
          [-0.34, 1.36, 0.67],
          [0.83, 1.404, 0.671],
          [1.11, 1.356, 0.69],
          [1.79, 0.932, 0.792],
        ];
  const roofRows = roof.map(([z, h, w]) => [
    [-w, h - 0.036, z],
    [-w * 0.84, h, z],
    [0, h + 0.038, z],
    [w * 0.84, h, z],
    [w, h - 0.036, z],
  ]);
  panels(roofRows.slice(0, 2), glass);
  panels(roofRows.slice(1, 5), paint);
  panels(roofRows.slice(4), glass);
  for (const side of [-1, 1]) {
    const x = (v: number) => v * side;
    const rail = roof.map(([z, h, w]) => [x(w), h - 0.036, z]);
    strip(body, seal, rail, 0.033);
    strip(
      body,
      paint,
      rail.map(([a, b, c]) => [a, b + 0.023, c]),
      0.024,
    );
    panels([rail, roof.map(([z]) => [x(0.854), 0.84 + 0.042 * z, z])], glass);
    strip(
      body,
      seal,
      [
        [x(0.681), 1.33, 0.24],
        [x(0.863), 0.871, 0.32],
      ],
      0.044,
    );
    strip(
      body,
      paint,
      [
        [x(roof[4][2]), roof[4][1] - 0.05, roof[4][0]],
        [x(roof[5][2]), roof[5][1] - 0.03, roof[5][0]],
      ],
      0.085,
    );
    strip(body, chrome, [
      [x(0.864), 0.805, -1.15],
      [x(0.875), 0.88, 0.37],
      [x(0.857), 0.939, 1.65],
    ]);
    strip(
      body,
      seal,
      [
        [x(0.943), 0.813, -0.776],
        [x(0.93), 0.376, -0.767],
        [x(0.923), 0.244, -0.59],
        [x(0.925), 0.249, 0.58],
        [x(0.94), 0.85, 0.696],
      ],
      0.006,
    );
    box(body, seal, x(0.934), 0.239, 0, 0.07, 0.094, 1.78);
    box(body, chrome, x(0.941), 0.795, 0.43, 0.038, 0.035, 0.206);
    box(body, seal, x(0.924), 0.935, -0.73, 0.22, 0.044, 0.09);
    box(body, paint, x(1.057), 0.971, -0.765, 0.23, 0.134, 0.173, 0.06);
    box(body, chrome, x(1.057), 0.976, -0.68, 0.178, 0.092, 0.014);
    box(body, seal, x(0.388), 0.948, 0.187, 0.43, 0.61, 0.18, 0.09).rotation.x = 0.21;
    box(body, seal, x(0.388), 1.21, 0.25, 0.283, 0.155, 0.148, 0.064);
    box(body, head, x(0.684), 0.64, -2.082, 0.345, 0.091, 0.061);
    box(body, led, x(0.69), 0.578, -2.085, 0.293, 0.022, 0.031);
    for (const center of [-1.31, 1.31]) {
      const pts = Array.from({ length: 23 }, (_, i) => [
        x(0.971),
        0.34 + 0.41 * Math.sin((Math.PI * i) / 22),
        center + 0.41 * Math.cos((Math.PI * i) / 22),
      ]);
      strip(body, seal, pts, 0.023);
      strip(
        body,
        paint,
        pts.map(([a, b, c]) => [a, b + 0.024, c]),
        0.018,
      );
    }
    if (gt) {
      strip(
        body,
        stop,
        [
          [0, 0.647, 2.141],
          [x(0.52), 0.675, 2.143],
          [x(0.85), 0.71, 2.14],
          [x(0.96), 0.773, 2.087],
          [x(0.971), 0.803, 1.93],
        ],
        0.033,
      );
      strip(
        body,
        paint,
        [
          [x(0.64), 1.241, 0.54],
          [x(0.72), 1.153, 1.14],
          [x(0.809), 1.021, 1.64],
          [x(0.941), 0.865, 2.023],
        ],
        0.076,
      );
      box(body, seal, x(0.694), 0.507, 2.115, 0.473, 0.177, 0.061, 0.056);
      for (let i = 0; i < 3; i++) box(body, chrome, x(0.694), 0.453 + i * 0.051, 2.148, 0.391, 0.008, 0.009);
      box(body, seal, x(0.598), 1.071, 1.86, 0.051, 0.34, 0.117);
      box(body, led, x(0.72), 0.704, 2.18, 0.328, 0.014, 0.012);
      for (let i = 0; i < 4; i++)
        box(body, seal, x(0.68), 1.211 - i * 0.063, 0.823 + i * 0.15, 0.14, 0.04, 0.185).rotation.x = 0.45;
      box(body, seal, x(0.6), 1.007, 1.86, 0.038, 0.265, 0.118);
      box(body, paint, x(0.506), 1.231, 1.89, 1.018, 0.046, 0.235).rotation.x = -0.1;
      box(body, seal, x(1.017), 1.245, 1.89, 0.03, 0.182, 0.276);
      box(body, seal, x(0.872), 0.475, 0.45, 0.16, 0.294, 0.47, 0.04);
    } else if (muscle) {
      for (let i = 0; i < 3; i++) {
        box(body, stop, x(0.505 + i * 0.135), 0.76, 2.145, 0.094, 0.185, 0.036, 0.021);
        box(body, led, x(0.505 + i * 0.135), 0.768, 2.165, 0.023, 0.137, 0.01);
      }
      box(body, seal, x(0.22), 0.93, -1.34, 0.31, 0.076, 0.64, 0.036);
      box(body, seal, x(0.23), 1.428, 0.24, 0.245, 0.024, 0.92);
    } else
      for (const cx of [0.474, 0.734]) {
        const x0 = x(cx);
        for (const [radius, len, z, m] of [
          [0.113, 0.056, 2.121, chrome],
          [0.101, 0.056, 2.13, seal],
          [0.088, 0.029, 2.155, stop],
          [0.055, 0.033, 2.16, seal],
        ] as const) {
          mesh(body, new T.CylinderGeometry(radius, radius, len, 32), m, x0, 0.677, z).rotation.x =
            Math.PI / 2;
        }
        mesh(body, new T.TorusGeometry(0.079, 0.009, 8, 40), led, x0, 0.677, 2.176);
      }
    if (muscle) {
      box(body, chrome, x(0.68), 0.327, 2.122, 0.386, 0.137, 0.116, 0.045);
      box(body, seal, x(0.68), 0.327, 2.175, 0.34, 0.105, 0.033, 0.023);
      box(body, chrome, x(0.68), 0.327, 2.195, 0.016, 0.099, 0.008);
    } else {
      const pipe = x(gt ? 0.108 : 0.61);
      mesh(body, new T.CylinderGeometry(0.077, 0.077, 0.255, 24), chrome, pipe, 0.349, 2.069).rotation.x =
        Math.PI / 2;
      mesh(body, new T.CircleGeometry(0.061, 24), seal, pipe, 0.349, 2.198);
    }
  }
  if (!muscle && !gt) box(body, stop, 0, 0.675, 2.145, 0.641, 0.022, 0.018);
  box(body, stop, 0, roof[4][1] - 0.008, roof[4][0] + 0.07, 0.61, 0.021, 0.018);
  if (!gt && !muscle)
    for (let i = 0; i < 6; i++)
      strip(
        body,
        seal,
        [
          [-0.71, 1.29 - i * 0.054, 1.16 + i * 0.09],
          [0, 1.36 - i * 0.056, 1.16 + i * 0.09],
          [0.71, 1.29 - i * 0.054, 1.16 + i * 0.09],
        ],
        0.0035,
      );
  box(body, chrome, 0, 0.8, 2.117, 0.211, 0.011, 0.021);
  for (const sign of [-1, 1]) {
    strip(
      body,
      seal,
      [
        [sign * 0.894, 0.78, 1.92],
        [sign * 0.874, 0.782, 1.85],
        [sign * 0.852, 0.82, 1.68],
      ],
      0.009,
    );
    box(body, seal, sign * 0.62, 0.866, 1.958, 0.14, 0.075, 0.092);
  }
  const wheels = axles.map(([, d]) => {
    const carrier = new T.Group(),
      rim = new T.Group();
    group.add(carrier);
    carrier.add(rim);
    const side = Math.sign(d);
    mesh(rim, new T.CylinderGeometry(0.339, 0.339, 0.25, 48), rubber).rotation.z = Math.PI / 2;
    for (const r of [0.311, 0.287, 0.243]) {
      mesh(
        rim,
        new T.TorusGeometry(r, 0.009, 6, 48),
        r === 0.243 ? chrome : rubber,
        side * 0.129,
      ).rotation.y = Math.PI / 2;
    }
    mesh(rim, new T.CylinderGeometry(0.194, 0.194, 0.02, 32), seal, side * 0.13).rotation.z = Math.PI / 2;
    box(carrier, paint, side * 0.139, 0.008, 0.162, 0.029, 0.166, 0.062, 0.023);
    for (let i = 0; i < 5; i++) {
      const phi = (2 * Math.PI * i) / 5;
      mesh(
        rim,
        new T.CylinderGeometry(0.011, 0.011, 0.012, 6),
        seal,
        side * 0.181,
        0.046 * Math.cos(phi),
        0.046 * Math.sin(phi),
      ).rotation.z = Math.PI / 2;
    }
    const spokes = [8, 5, 12][model];
    for (let i = 0; i < spokes; i++) {
      const a = (i * Math.PI * 2) / spokes;
      box(
        rim,
        chrome,
        side * 0.142,
        0.128 * Math.cos(a),
        0.128 * Math.sin(a),
        0.024,
        0.224,
        muscle ? 0.062 : 0.029,
      ).rotation.x = a;
    }
    mesh(rim, new T.CylinderGeometry(0.07, 0.07, 0.055, 24), chrome, side * 0.15).rotation.z = Math.PI / 2;
    batch(rim);
    return { carrier, rim };
  });
  mesh(body, new T.TorusGeometry(0.157, 0.021, 6, 28), seal, -0.39, 1.018, -0.37).rotation.x = -0.33;
  box(body, seal, 0, 0.909, -0.58, 1.52, 0.15, 0.43, 0.05);
  if (muscle) paint.roughness = 0.27;
  batch(body);
  body.scale.set(spec.width / 1.96, gt ? 0.94 : 1, spec.length / 4.22);
  const low = new T.Group();
  const shell = box(low, paint, 0, 0.538, 0, spec.width, 0.61, spec.length, 0.15);
  shell.castShadow = false;
  box(
    low,
    seal,
    0,
    gt ? 0.914 : 1,
    0.12,
    spec.width * (muscle ? 0.87 : 0.77),
    gt ? 0.49 : 0.66,
    spec.length * (muscle ? 0.45 : 0.57),
    0.18,
  );
  if (gt) box(low, paint, 0, 1.15, 2.06, 2.04, 0.082, 0.19);
  if (muscle) box(low, paint, 0, 0.927, 1.9, 2, 0.26, 0.89);
  box(low, stop, 0, 0.692, spec.length * 0.5, 1.55, 0.09, 0.08);
  group.add(low);
  return {
    group,
    update(q: Car, distance = 0) {
      group.position.set(q.x, q.y, -q.z);
      group.rotation.y = -q.a;
      low.visible = distance > 62;
      body.visible = !low.visible;
      stop.color.set(q.brake ? 0xff1910 : 0xb30e08);
      led.color.set(q.brake ? 0xfff5d5 : 0xff6b35);
      const levels = wheels.map(({ carrier, rim }, i) => {
        carrier.visible = body.visible;
        const w = wheel(q, i),
          h = w.y - q.y;
        carrier.position.set(w.d, h + 0.339, -w.l);
        carrier.rotation.y = i < 2 ? -0.31 * q.steer : 0;
        rim.rotation.x = -q.spin;
        return h;
      });
      body.position.y = levels.reduce((a, b) => a + b, 0) / 4;
      body.rotation.x = (levels[0] + levels[1] - levels[2] - levels[3]) / (2 * spec.base) + q.pitch;
      body.rotation.z = (levels[1] + levels[3] - levels[0] - levels[2]) / (1.632 * spec.width) + q.roll;
      low.rotation.copy(body.rotation);
    },
  };
}
