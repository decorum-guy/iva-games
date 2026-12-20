import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bearings in the same east/north system as the roads. These outcrops
// occlude one another and the mainland in BOTH reflected views.
const capes = [
  [-148, 492, 143, 63, 41],
  [124, 586, 178, 96, 65],
  [-31, 372, 52, 29, 8, 1],
  [295, 728, 82, 57, 21],
  [647, 886, 216, 112, 62],
  [982, 802, 78, 40, 15],
  [1375, 948, 193, 110, 53],
  [1675, 781, 93, 67, 29],
];

function beacon(scene: T.Object3D, x: number, y: number, north: number) {
  const parts: T.BufferGeometry[] = [];
  const stone = 0xc6bdb1,
    iron = 0x343338,
    red = 0xa43523;
  function drum(bottom: number, top: number, r: number, end: number, color: number, dx = 0, dz = 0) {
    const g = new T.CylinderGeometry(end, r, top - bottom, dx || dz ? 5 : 18);
    g.translate(dx, (top + bottom) / 2, dz);
    const c = new T.Color(color);
    const rgb = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, c.r, c.g, c.b);
    g.setAttribute('color', rgb);
    parts.push(g);
  }
  drum(-4, 1.3, 6.6, 6.1, 0x645d54);
  drum(1.3, 3, 4.7, 4.1, iron);
  drum(3, 14, 4.1, 3.3, stone);
  drum(14, 18, 3.3, 3, red);
  drum(18, 23, 3, 2.7, stone);
  drum(23, 24, 2.7, 3.8, stone);
  drum(24, 24.5, 4, 4, iron);
  drum(24.5, 25.9, 2.8, 2.8, red);
  drum(25.9, 29, 2.28, 2.28, 0xffd69a);
  drum(29, 31.5, 3.2, 0.46, red);
  drum(31.5, 34, 0.16, 0.09, iron);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    drum(24.5, 26, 0.082, 0.082, iron, 3.8 * Math.sin(a), 3.8 * Math.cos(a));
    drum(25.9, 29, 0.13, 0.13, iron, 2.32 * Math.sin(a), 2.32 * Math.cos(a));
  }
  drum(25.94, 26.06, 3.92, 3.92, iron);
  for (let i = 0; i < 4; i++) drum(5 + i * 4.7, 6.65 + i * 4.7, 0.48, 0.48, iron, 0, 3.84 - i * 0.34);
  const tower = new T.Mesh(mergeGeometries(parts), new T.MeshLambertMaterial({ vertexColors: true }));
  tower.position.set(x, y, -north);
  scene.add(tower);
  for (const g of parts) g.dispose();
}

// A small atlas for the broken outline of the far treeline. The colour of
// each branch falls off below its sunlit tips. Full 3D trees line the road.
function conifers(rand: () => number) {
  const tile = document.createElement('canvas');
  tile.width = 512;
  tile.height = 256;
  const c = tile.getContext('2d')!;
  c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(i * 128 + 64, 0);
    c.fillStyle = '#594b3d';
    c.fillRect(-1.6, 13, 3.2, 243);
    for (let j = 0; j < 175; j++) {
      const t = 1 - j / 175;
      const wind = 4 * Math.sin(t * 7 + i);
      const x = wind,
        y = 4 + 218 * t;
      const side = j % 2 ? 1 : -1;
      const l = (0.25 + rand() * 0.75) * (3 + 51 * t ** 0.74) * side;
      const dip = (rand() * 0.3 + 0.16) * Math.abs(l);
      const shade = Math.round((0.42 + rand() * 0.37 + 0.21 * (1 - t)) * 248);
      c.strokeStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
      c.lineWidth = 1 + t * 3;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + l, y + dip);
      for (let f = 0; f < 16; f++) {
        const a = rand(),
          u = x + l * a,
          v = y + dip * a;
        c.moveTo(u, v);
        c.lineTo(u + side * (1 + rand() * 7), v + (rand() - 0.34) * 18);
      }
      c.stroke();
    }
    c.restore();
  }
  const map = new T.CanvasTexture(tile);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function coastline(scene: T.Object3D, field: T.Texture) {
  // Separate seed keeps the street trees and building variants stable.
  let seed = 812178;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: conifers(rand),
    alphaTest: 0.32,
  });
  material.addEventListener('dispose', () => material.map?.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.field = { value: field };
    shader.vertexShader =
      'varying vec3 bank;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bank=position;');
    shader.fragmentShader =
      'varying vec3 bank; uniform sampler2D field;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
    vec4 leaf=texture2D(map,vMapUv);
    diffuseColor*=mix(vec4(1.),leaf,step(0.,vMapUv.x));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec2 sampleAt=vec2(bank.x+bank.z*.47,bank.y*1.41-bank.z*.63);
    vec3 grain=texture2D(field,sampleAt*.007).rgb;
    float base=texture2D(field,sampleAt*.0013+grain.rg*.001).a;
    outgoingLight*=.45+.49*base+.62*grain.b;
    outgoingLight+=vec3(.008,.015,.022)*smoothstep(1.,9.,bank.y);
    #include <opaque_fragment>`,
        );
  };
  for (const [cx, cz, rx, rz, rise, hasBeacon] of capes) {
    const pos: number[] = [],
      colors: number[] = [],
      idx: number[] = [],
      uv: number[] = [];
    const vertex = (x: number, y: number, z: number, c: T.Color, occlusion: number, s = -1, t = 0) => {
      uv.push(s, t);
      pos.push(x, y, -z);
      colors.push(c.r * occlusion, c.g * occlusion, c.b * occlusion);
      return colors.length / 3 - 1;
    };
    const h = (u: number, v: number) => {
      const x = u * rx + cx,
        z = v * rz + cz;
      const shape = 1 - u * u - v * v + 0.136 * Math.sin(5 * u + 4 * v) + 0.103 * Math.cos(9 * v - 4 * u);
      const strata =
        0.076 * Math.cos(0.18 * x + 0.25 * z) +
        0.041 * Math.sin(0.51 * x - 0.18 * z) +
        0.023 * Math.sin(0.93 * x + 0.37 * z);
      return (
        rise *
          (Math.max(0, shape) ** 0.68 * (0.77 + 0.13 * Math.cos(7 * u + 2 * v) + 0.11 * Math.sin(8 * v)) +
            strata * 0.57) -
        3.35
      );
    };
    const rock = new T.Color(0x736d63),
      litter = new T.Color(0x2d3822);
    const cols = Math.ceil(rx * 0.57),
      rows = Math.ceil(rz * 0.58);
    for (let row = 0; row <= rows; row++) {
      for (let col = 0; col <= cols; col++) {
        const u = (col / cols - 0.5) * 2.34,
          v = (row / rows - 0.5) * 2.34;
        const y = h(u, v);
        const j = vertex(
          rx * u,
          y,
          rz * v,
          y > 4.5 + rand() * 5 ? litter : rock,
          (0.53 + rand() * 0.64) * (y < 1 ? 0.49 : 1),
        );
        if (row && col) idx.push(j - cols - 2, j - cols - 1, j, j - cols - 2, j, j - 1);
      }
    }
    // Anchor the roots to the actual triangulated surface. Evaluating
    // the continuous height function again can leave a gap on a cliff.
    const ground = (u: number, v: number) => {
      const x = cols * (u / 2.34 + 0.5),
        z = rows * (v / 2.34 + 0.5);
      const ix = Math.floor(x),
        iz = Math.floor(z);
      const i = iz * (cols + 1) + ix;
      const a = x - ix,
        b = z - iz;
      const height = (j: number) => pos[3 * j + 1];
      return (
        height(i) * (1 - Math.max(a, b)) +
        height(i + cols + 2) * Math.min(a, b) +
        height(a > b ? i + 1 : i + cols + 1) * Math.abs(a - b)
      );
    };
    const needles = [0x3f582f, 0x52632e, 0x214439, 0x33472e, 0x666a35].map((c) => new T.Color(c));
    const signal = !!hasBeacon;
    const treesStart = pos.length / 3;
    if (signal) beacon(scene, cx, ground(0, 0), cz);
    // Folded, intersecting fans rather than camera-facing sprites, so a
    // tree still has a silhouette in the water and in oblique paint probes.
    const count = Math.floor(rx * rz * 0.18);
    for (let i = 0; i < count; i++) {
      const u = rand() * 2 - 1,
        v = rand() * 2 - 1;
      const x = rx * u,
        z = rz * v,
        y = ground(u, v);
      if (y < 2.8 || (signal && Math.hypot(x, z) < 13)) continue;
      const size = (signal ? 3 : 6) + rand() ** 2 * (signal ? 5 : 11);
      const tint = needles[Math.floor(rand() * needles.length)];
      const a = rand() * Math.PI;
      const s = Math.floor(rand() * 4) * 0.25;
      const low = y - 1.36;
      const high = y + size;
      const r = size * (0.259 + rand() * 0.24);
      for (let k = 0; k < 2; k++) {
        const dx = r * Math.cos(a + k * 1.57),
          dz = r * Math.sin(a + k * 1.57);
        const first = vertex(x - dx, low, z - dz, tint, 0.22, s, 0);
        vertex(x + dx, low, z + dz, tint, 0.29, s + 0.25, 0);
        vertex(x + dx, high, z + dz, tint, 2.28, s + 0.25, 1);
        vertex(x - dx, high, z - dz, tint, 1.76, s, 1);
        idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const n = g.attributes.normal;
    for (let i = treesStart; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.45, 0.8, n.getZ(i) * 0.45);
    const m = new T.Mesh(g, material);
    m.position.set(cx, 0, -cz);
    scene.add(m);
  }
}
