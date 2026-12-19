import * as T from 'three';
import { Batch, tau } from './artFloats';
import { canvasTexture, rand, block } from './artPalette';

const { sin, cos } = Math;
const brass = '#e19742',
  patina = '#164266';
export function rooftops(node: T.Group, trim: Batch, lit: Batch, id: number, h: number, half: number) {
  const pitch = 1.65 + id * 0.2;
  const r = rand(640 + id);
  const texture = canvasTexture(512, 512, (c) => {
    c.fillStyle = ['#142247', '#372645', '#2a1743', '#25303a', '#17223c', '#4f2c37'][id];
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 18; i++)
      for (let j = 0; j < 20; j++) {
        const y = i * 29,
          x = j * 27;
        const gradient = c.createLinearGradient(x, y, x + 26, y);
        gradient.addColorStop(0, '#1b152cc9');
        gradient.addColorStop(0.21, '#c7ade844');
        gradient.addColorStop(0.43, '#705a8a53');
        gradient.addColorStop(1, '#13091896');
        c.fillStyle = gradient;
        c.fillRect(x, y, 27, 27);
        c.fillStyle = r() < 0.5 ? '#ff8b3011' : '#00b3f317';
        c.fillRect(x, y, 26, 27);
        c.fillStyle = '#120a1f96';
        c.fillRect(x, y, 26, 2);
      }
    const shade = c.createLinearGradient(0, 0, 0, 512);
    shade.addColorStop(0, '#210e2acc');
    shade.addColorStop(0.34, '#1c133000');
    shade.addColorStop(1, '#ef553618');
    c.fillStyle = shade;
    c.fillRect(0, 0, 512, 512);
  });
  const mat = new T.MeshStandardMaterial({ map: texture, roughness: 0.43, metalness: 0.18 });
  const roof = new T.BufferGeometry();
  const top = 2.86;
  roof.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-half, h + 0.23, half, half, h + 0.23, half, top, h + pitch, top, -top, h + pitch, top],
      3,
    ),
  );
  roof.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.7, 1, 0.3, 1], 2));
  roof.setIndex([0, 1, 2, 2, 3, 0]);
  roof.computeVertexNormals();
  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI * i) / 2;
    const m = new T.Mesh(roof, mat);
    m.rotation.y = angle;
    node.add(m);
    const banner = id % 3 === 0 ? '#ab183c' : id % 3 === 1 ? '#19396d' : '#127370';
    for (let j = 0; j < 10; j++) {
      const u = (j - 4.5) * 0.51;
      const x = u * cos(angle) + (half + 0.39) * sin(angle),
        z = -u * sin(angle) + (half + 0.39) * cos(angle);
      const color = j % 2 === 0 ? banner : '#f5cf9f';
      const a = new T.BoxGeometry(0.52, 0.12, 1.02).rotateX(0.43).rotateY(angle);
      trim.add(a, color, x, h * 0.49, z);
      trim.box(
        color,
        x + sin(angle) * 0.46,
        h * 0.49 - 0.32,
        z + cos(angle) * 0.46,
        0.51,
        0.28,
        0.1,
        0,
        angle,
      );
    }
    for (const dir of [-1, 1]) {
      const x = dir * 3.54 * cos(angle) + 4.78 * sin(angle),
        z = -dir * 3.54 * sin(angle) + 4.78 * cos(angle);
      trim.box('#653554', x, h + 0.91, z, 1.14, 1.84, 1.14);
      trim.add(new T.ConeGeometry(1.055, 1.4, 4), patina, x, h + 2.55, z, 0, Math.PI * 0.25);
      lit.box(
        '#ffa75b',
        x + sin(angle) * 0.575,
        h + 1.36,
        z + cos(angle) * 0.575,
        0.62,
        0.65,
        0.051,
        0,
        angle,
      );
      trim.box(
        '#693439',
        x + sin(angle) * 0.62,
        h + 1.36,
        z + cos(angle) * 0.62,
        0.075,
        0.65,
        0.05,
        0,
        angle,
      );
    }
  }
  for (const x of [1, -1])
    for (const z of [-1, 1]) {
      trim.cord(
        '#89593f',
        [
          [x * half, h + 0.24, z * half],
          [x * top, h + pitch, z * top],
        ],
        0.079,
        3,
      );
    }
  const cap = h + pitch;
  trim.box('#78505c', 0, cap, 0, 6, 0.22, 6);
  if (id % 3 === 1) {
    // Wrought-iron roof conservatory with a star-shaped skylight.
    trim.add(new T.CylinderGeometry(2.62, 2.77, 0.7, 8), patina, 0, cap + 0.32, 0);
    lit.add(new T.ConeGeometry(2.45, 1.85, 8), '#ffbd73', 0, cap + 1.57, 0);
    for (let j = 0; j < 8; j++) {
      const a = (j * tau) / 8;
      trim.cord(
        brass,
        [
          [0, cap + 2.58, 0],
          [cos(a) * 2.58, cap + 0.7, sin(a) * 2.58],
        ],
        0.109,
        3,
      );
    }
    trim.bead(patina, 0, cap + 2.53, 0, 0.49);
    trim.bead(brass, 0, cap + 2.95, 0, 0.21);
  }
  if (id % 3 === 2) {
    trim.add(new T.CylinderGeometry(2.51, 2.86, 0.42, 12), '#d3874b', 0, cap + 0.25, 0);
    trim.add(new T.CylinderGeometry(2.32, 2.42, 0.51, 12), '#201735', 0, cap + 0.29, 0);
    trim.bead(patina, 0, cap + 1.59, 0, 1.1, 1.92, 1.1);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      trim.bead(
        i % 2 ? '#38535a' : '#164144',
        1.72 * cos(a),
        cap + 1.01,
        1.72 * sin(a),
        0.633,
        0.91,
        0.633,
        0,
        8,
      );
      lit.bead('#ffa649', 1.34 * cos(a), cap + 1.79, 1.34 * sin(a), 0.118, 0.17, 0.118, 0, 6);
    }
    trim.add(new T.TorusGeometry(1.25, 0.12, 7, 24), brass, 0, cap + 2.37, 0, Math.PI / 2);
    trim.bead(brass, 0, cap + 3.46, 0, 0.36);
  }
}
function horizon() {
  const texture = canvasTexture(2048, 512, (c) => {
    const random = rand(794129);
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0c1027');
    g.addColorStop(0.51, '#2e366d');
    g.addColorStop(0.83, '#b67781');
    g.addColorStop(1, '#371940');
    c.fillStyle = g;
    c.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = '#f0d7b6';
      c.fillRect(random() * 2048, random() * 400, random() * 2, 1.3);
    }
    const moon = c.createRadialGradient(1035, 267, 7, 1035, 267, 104);
    moon.addColorStop(0, '#fff9ce');
    moon.addColorStop(0.22, '#fff8d8');
    moon.addColorStop(0.235, '#ffa7649f');
    moon.addColorStop(1, '#ffb16700');
    c.fillStyle = moon;
    c.fillRect(895, 140, 278, 234);
    for (let layer = 0; layer < 3; layer++) {
      const skyline = ['#705486', '#3b3561', '#211832'][layer],
        base = 344 + layer * 52;
      for (let x = 0; x < 2048; x += 25 + random() * 28) {
        const y = base - random() * 65,
          width = 30 + random() * 31;
        c.fillStyle = skyline;
        c.fillRect(x, y, width, 512 - y);
        if (random() < 0.18) {
          c.beginPath();
          c.arc(x + width / 2, y, width / 2, Math.PI, tau);
          c.fill();
          c.fillRect(x + width / 2 - 2, y - width * 0.82, 4, width);
        } else if (random() < 0.26) {
          c.fillRect(x + 5, y - 37, 20, 37);
          c.beginPath();
          c.moveTo(x, y - 37);
          c.lineTo(x + 14, y - 77);
          c.lineTo(x + 30, y - 37);
          c.closePath();
          c.fill();
        }
        for (let l = y + 5; l < 512; l += 14)
          for (let k = x + 5; k < x + width; k += 9) {
            c.fillStyle = random() < 0.42 ? '#ffc078a4' : '#19112a47';
            c.fillRect(k, l, 3.8, 6);
          }
      }
    }
  });
  const m = new T.Mesh(new T.PlaneGeometry(242, 60.5), new T.MeshBasicMaterial({ map: texture, fog: false }));
  m.position.set(52, 30, -61);
  return m;
}
export function outerDistrict(scene: T.Scene) {
  const city = horizon();
  scene.add(city);
  const group = new T.Group();
  const trim = new Batch(),
    lit = new Batch(),
    sails = new Batch();
  // Arched bridges mark the end of each avenue, above the waterline.
  for (let i = 0; i < 5; i++) {
    const x = i * block;
    for (const s of [-1, 1]) {
      const cx = x + s * 5;
      trim.box('#41324d', cx, 1.15, -19, 1.46, 2.3, 1.4);
      trim.box(brass, cx, 2.2, -19, 1.65, 0.18, 1.65);
      trim.bead('#2c1e39', cx, 2.9, -19, 0.44, 0.74, 0.44);
      lit.bead('#ffb656', cx, 3.29, -19, 0.36, 0.67, 0.36);
      trim.box('#4e3a58', x + s * 3.6, 0.76, -19, 2, 0.15, 0.41, 0);
    }
    for (let k = 0; k < 12; k++) trim.box('#512939', x - 4.4 + k * 0.8, 0.43, -19, 0.15, 0.98, 0.15);
    trim.box(brass, x, 1, -19, 9.3, 0.15, 0.35);
    // Low gondola: black hull, brass edging, curved ferro and striped pole.
    const z = -24 - (i % 3) * 1.8;
    trim.bead('#131024', x, 0, z, 5.6, 0.51, 1.21, 0, 16);
    for (const s of [-1, 1]) {
      trim.cord(
        brass,
        [
          [x - 5.77, 1.43, z],
          [x - 3.1, 0.48, z + 0.88 * s],
          [x, 0.44, z + 1.22 * s],
          [x + 3, 0.52, z + 0.88 * s],
          [x + 5.88, 1.56, z],
        ],
        0.09,
      );
    }
    for (let j = 0; j < 9; j++)
      trim.add(
        new T.CylinderGeometry(0.13, 0.13, 0.42, 6),
        j % 2 ? '#f4cd9d' : '#b42d49',
        x - 4.15,
        0.42 * j,
        z,
      );
    lit.bead('#ffac52', x - 4.15, 3.57, z, 0.22, 0.46, 0.22);
  }
  for (let j = 0; j < 4; j++) {
    const bridge = new T.Group();
    if (j === 0) {
      bridge.add(new T.Mesh(trim.bake(), new T.MeshStandardMaterial({ vertexColors: true })));
      bridge.add(new T.Mesh(lit.bake(), new T.MeshBasicMaterial({ vertexColors: true, fog: false })));
    } else bridge.add(group.children[0].children[0].clone(), group.children[0].children[1].clone());
    bridge.rotation.y = (j * Math.PI) / 2;
    bridge.position.set(j === 2 || j === 3 ? 108 : 0, 0, j === 1 || j === 2 ? 108 : 0);
    group.add(bridge);
  }
  scene.add(group);
  const garland = new Batch();
  for (const [z, y] of [
    [43, 7.19],
    [37, 8.71],
    [18, 10.69],
  ]) {
    const chain = Array.from({ length: 31 }, (_, i) => [
      47 + (i * 14) / 30,
      y + 1.37 * ((i - 15) / 15) ** 2,
      z,
    ]);
    sails.cord('#452530', chain, 0.031, 32);
    for (const [i, [x, h, d]] of chain.entries()) {
      garland.bead(i % 2 ? '#ffe593' : '#ff995e', x, h - 0.088, d, 0.089, 0.126, 0.089, 0, 6);
      if (i % 3 === 0) {
        const g = new T.ConeGeometry(0.38, 0.84, 3).rotateX(Math.PI).rotateY(-0.44 + i * 0.048);
        sails.add(g, i % 2 ? '#dd3853' : '#1c8592', x, h - 0.55, d);
      }
    }
  }
  const banners = new T.Group();
  banners.add(new T.Mesh(sails.bake(), new T.MeshStandardMaterial({ vertexColors: true })));
  banners.add(new T.Mesh(garland.bake(), new T.MeshBasicMaterial({ vertexColors: true, fog: false })));
  scene.add(banners);
  return { city, banners };
}
