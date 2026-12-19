import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { randomness } from './sky';

const turn = Math.PI * 2;
const gold = 0xfcc46e,
  slate = 0x202838,
  ice = 0xc5d9d9;

// Paint seams, solar cells and the little creases of metallised film in UV space.
function foil() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!,
    r = randomness();
  ctx.fillStyle = '#ffcb6e';
  ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 4; col++) {
      const x = col * 128,
        y = row * 64;
      ctx.fillStyle = 'rgba(62,23,3,' + r() * 0.24 + ')';
      ctx.fillRect(x, y, 128, 64);
      for (let n = 0; n < 40; n++) {
        ctx.beginPath();
        const xx = x + r() * 128,
          yy = y + r() * 64;
        ctx.moveTo(xx, yy);
        ctx.lineTo(xx + 1, yy + 1);
        ctx.lineTo(x + r() * 128, y + r() * 64);
        ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.26)' : 'rgba(104,48,29,.19)';
        ctx.fill();
      }
      ctx.strokeStyle = '#7d4a19';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 128, 64);
      ctx.strokeStyle = '#fff9bc';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3, y + 3, 122, 58);
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function lens() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [x, a] of [
    [0, 1],
    [0.08, 0.72],
    [0.24, 0.34],
    [0.5, 0.11],
    [1, 0],
  ])
    g.addColorStop(x, 'rgba(255,255,255,' + a + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
function mirror() {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const r = randomness(),
    N = 16,
    M = 10;
  for (let y = 0; y <= N; y++)
    for (let x = 0; x <= M; x++) {
      const h = y / N,
        t = x / M,
        w = (0.2 + h * 0.74) * 0.222;
      const inset = h > 0.9 ? (h - 0.9) * Math.abs(t - 0.5) : 0;
      pos.push(
        w * (t * 2 - 1),
        h * 0.74 - inset,
        h * h * 0.12 +
          0.009 * (r() - 0.5) -
          Math.sin(t * Math.PI) * 0.035 +
          Math.cos(4 * Math.PI * t) * 0.003,
      );
      uv.push(t, h);
      const k = y * (M + 1) + x;
      if (x < M && y < N) idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// Static hardware is merged by paint. Moving hinges retain their actual centres.
function assemble(
  build: (
    push: (
      g: T.BufferGeometry,
      x: number,
      y: number,
      z: number,
      colour: number,
      rz?: number,
      rx?: number,
    ) => void,
  ) => void,
) {
  const records: T.BufferGeometry[] = [];
  build((geo, x, y, z, colour, rz = 0, rx = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    const tone = new T.Color(colour),
      rgb = [];
    for (let k = 0; k < g.attributes.position.count; k++) rgb.push(tone.r, tone.g, tone.b);
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, y, z);
    records.push(g);
  });
  const g = mergeGeometries(records);
  records.forEach((x) => x.dispose());
  return g;
}
export function equipment() {
  const shell = assemble((push) => {
    for (let j = 0; j < 7; j++) {
      const radius = [0.18, 0.21, 0.185, 0.16, 0.13, 0.09, 0.07][j];
      push(
        new T.CylinderGeometry(radius, radius, 0.06, 40),
        0,
        0,
        -0.12 + j * 0.06,
        [slate, ice, gold, slate, ice, gold, slate][j],
        0,
        turn / 4,
      );
    }
    for (let j = 0; j < 24; j++) {
      const a = (turn * j) / 24;
      push(
        new T.BoxGeometry(0.019, 0.065, 0.09),
        0.16 * Math.sin(a),
        0.16 * Math.cos(a),
        0.035,
        j % 3 ? slate : ice,
        -a,
      );
      push(new T.BoxGeometry(0.006, 0.045, 0.02), 0.185 * Math.sin(a), 0.185 * Math.cos(a), 0.09, gold, -a);
    }
    for (let n = 0; n < 3; n++) {
      const a = (n * turn) / 3,
        post = new T.CylinderGeometry(0.008, 0.008, 0.42, 8).rotateX(-0.36);
      push(post, 0.084 * Math.sin(a), 0.084 * Math.cos(a), 0.265, ice, -a, turn / 4);
    }
    push(new T.CylinderGeometry(0.075, 0.054, 0.1, 18), 0, 0, 0.444, slate, 0, turn / 4);
    push(new T.TorusGeometry(0.081, 0.008, 8, 36), 0, 0, 0.414, gold);
    push(new T.TorusGeometry(0.159, 0.011, 8, 36), 0, 0, 0.105, gold);
    push(new T.TorusGeometry(0.235, 0.008, 6, 36), 0, 0, -0.08, ice);
  });
  const brace = assemble((push) => {
    push(new T.BoxGeometry(0.075, 0.09, 0.06), 0, 0.005, -0.014, slate);
    push(new T.BoxGeometry(0.088, 0.032, 0.066), 0, 0.004, -0.014, ice);
    push(new T.BoxGeometry(0.024, 0.037, 0.069), 0, 0.004, -0.014, gold);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const h = (i + 0.5) / 5;
        push(
          new T.BoxGeometry(0.008, 0.154, 0.012),
          sign * (0.2 + h * 0.74) * 0.222,
          h * 0.74,
          h * h * 0.12,
          ice,
          -sign * 0.208,
          h * 0.32,
        );
        push(
          new T.BoxGeometry(0.012, 0.029, 0.016),
          sign * (0.2 + h * 0.74) * 0.222,
          h * 0.74,
          h * h * 0.12,
          slate,
          -sign * 0.208,
          h * 0.32,
        );
      }
      push(new T.BoxGeometry(0.024, 0.055, 0.025), sign * 0.193, 0.68, 0.103, ice);
      push(new T.BoxGeometry(0.018, 0.014, 0.026), sign * 0.193, 0.69, 0.103, slate);
    }
    push(new T.BoxGeometry(0.016, 0.71, 0.011), 0, 0.36, 0.016, slate, 0, 0.151);
    push(new T.BoxGeometry(0.39, 0.012, 0.014), 0, 0.702, 0.104, slate);
    push(new T.BoxGeometry(0.4, 0.006, 0.014), 0, 0.698, 0.112, gold);
  });
  const blank = new T.CylinderGeometry(0.8, 1, 0.21, 12).rotateX(turn / 4);
  const sail = mirror(),
    film = foil(),
    halo = lens();
  const alloy = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.81, roughness: 0.3 });
  const cloth = new T.MeshStandardMaterial({
    map: film,
    metalness: 0.81,
    roughness: 0.35,
    roughnessMap: film,
    bumpMap: film,
    bumpScale: 0.007,
    side: T.DoubleSide,
  });
  const dot = new T.SphereGeometry(0.052, 20, 12);
  const line = new T.TorusGeometry(0.21, 0.006, 6, 56);
  const ghost = new T.MeshStandardMaterial({ color: 0x183246, metalness: 0.3, roughness: 0.4 });
  function craft(detailed: boolean) {
    const root = new T.Group();
    const colour = new T.MeshBasicMaterial({ color: 0xffffff }),
      light = new T.SpriteMaterial({
        map: halo,
        color: 0xffe6a2,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      });
    const hub = new T.Mesh(shell, alloy);
    const glow = new T.Sprite(light);
    glow.position.z = 0.54;
    const iris = new T.Mesh(dot, colour);
    iris.position.z = 0.505;
    const trim = new T.Mesh(line, colour);
    trim.position.z = 0.08;
    root.add(hub, trim, iris, glow);
    const petals = Array.from({ length: 12 }, (_, i) => {
      const g = new T.Group(),
        hinge = new T.Group();
      g.rotation.z = (i * turn) / 12;
      hinge.position.y = 0.2;
      g.add(hinge);
      hinge.add(new T.Mesh(sail, cloth));
      if (detailed) hinge.add(new T.Mesh(brace, alloy));
      root.add(g);
      return hinge;
    });
    let angle = -1.24;
    function pose(
      open: boolean,
      wings: number,
      heat: number,
      t: number,
      power: number,
      tone: string,
      dt: number,
    ) {
      const target = open ? -0.08 : -1.24;
      angle += Math.min(1, dt * 4.6) * (target - angle);
      petals.forEach((g, i) => {
        g.visible = i % 4 === 0 || (wings >= 2 && i % 2 === 0) || (wings >= 3 && i % 4 === 1) || wings >= 4;
        g.rotation.x = angle + Math.sin(t * 1.05 + i * 0.02) * 0.014;
      });
      colour.color.set(heat > 85 ? '#ff4924' : tone);
      light.color.copy(colour.color);
      glow.scale.setScalar(0.51 + Math.min(1.7, power * 0.43) + 0.055 * Math.cos(t * 2.7));
      light.opacity = power > 0 ? 0.85 : 0.22;
    }
    return {
      root,
      pose,
      dispose() {
        colour.dispose();
        light.dispose();
      },
    };
  }
  return {
    craft,
    blank,
    ghost,
    dispose() {
      for (const part of [shell, brace, blank, sail, film, halo, alloy, cloth, dot, line, ghost])
        part.dispose();
    },
  };
}
