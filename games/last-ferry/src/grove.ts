import * as T from 'three';
import { offset, type Sample } from './roads';

type Place = (
  geometry: T.BufferGeometry,
  color: number,
  center: T.Vector3,
  w: number,
  h: number,
  d: number,
) => void;

// A bent cluster of branchlets. Different depths at the centre and at the
// tips keep the silhouette and lighting continuous when seen edge on.
export function foliage(random: () => number) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const stroke = (x: number, y: number, u: number, v: number, t: number) => {
    ctx.lineWidth = t;
    ctx.strokeStyle = '#55463a';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  };
  for (let i = 0; i < 23; i++) {
    const a = i * 2.4,
      reach = 104 + random() * 86;
    const tx = 256 + Math.cos(a) * reach,
      ty = 259 + Math.sin(a) * reach;
    const midX = (tx + 256) * 0.5 + random() * 47 - 24,
      midY = (ty + 295) * 0.5;
    // A branch joins a parent stem, never a radial fan of black lines.
    const jointX = 255 + Math.cos(a * 4.3) * 28;
    const jointY = 248 + Math.sin(a * 1.65) * 39;
    stroke(jointX, jointY, midX, midY, 1.35);
    stroke(midX, midY, tx, ty, 1.75);
    for (let j = 0; j < 10; j++) {
      const dir = a + (j % 2 ? 1 : -1) * (0.37 + random()),
        t = -0.37 + (1.37 * j) / 9;
      const x = midX + (tx - midX) * t,
        y = midY + (ty - midY) * t;
      const dx = Math.cos(dir) * (23 + random() * 26),
        dy = Math.sin(dir) * (23 + random() * 26);
      stroke(x, y, x + dx, y + dy, 1);
      for (let n = 0; n < 17; n++) {
        const s = n / 17,
          side = n % 2 ? 1 : -1;
        const angle = dir + side * (0.55 + random() * 0.88);
        const px = x + dx * s + Math.cos(angle) * 8,
          py = y + dy * s + Math.sin(angle) * 9;
        const l = 7 + random() * 8,
          w = 2.1 + random() * 2.8;
        const tone = 23 + random() * 29 + 18 * s + 17 * (1 - py / 512);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        for (const k of [-1, 1]) {
          ctx.fillStyle = 'hsl(' + (65 + random() * 21) + ',21%,' + (tone + k * 6) + '%)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(l * 0.29, k * w * 1.9, l, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }
  // Remove the hard rectangular edge of a cluster where a twig hits the atlas border.
  const blur = ctx.createRadialGradient(256, 256, 176, 256, 256, 256);
  blur.addColorStop(0, '#fff');
  blur.addColorStop(0.64, '#fffa');
  blur.addColorStop(1, '#fff0');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = blur;
  ctx.fillRect(0, 0, 512, 512);
  const spray = new T.CanvasTexture(c);
  spray.anisotropy = 4;
  spray.colorSpace = T.SRGBColorSpace;
  const leaves = new T.MeshLambertMaterial({
    map: spray,
    alphaTest: 0.22,
    alphaToCoverage: true,
    side: T.DoubleSide,
  });
  leaves.onBeforeCompile = (shader) => {
    // Light scattered through a leaf is green on the shaded side as well.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `
      #include <normal_fragment_begin>
      vec3 skyNormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
      // Orient towards the crown centre even when a leaf is viewed from behind.
      vec2 uvLeaf=(vMapUv-.5)*2.;
      vec3 crown=vec3(uvLeaf.x*.46,uvLeaf.y*.33,.41);
      normal=normalize(normal*.49+skyNormal*.86+crown*.27);
      float vein=smoothstep(.03,.53,texture2D(map,vMapUv).g);
      diffuseColor.rgb*=.72+.43*vein+.19*length(uvLeaf);
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      float backlit=pow(max(0.,dot(normalize(vViewPosition),-directionalLights[0].direction)),6.);
      outgoingLight+=diffuseColor.rgb*(.253+.85*backlit)*vec3(1.,.98,.61);
      // Thin blades and outer leaflets transmit more of the warm key.
      float membrane=vein*smoothstep(.22,.96,length(uvLeaf));
      outgoingLight+=diffuseColor.rgb*vec3(2.46,1.29,.34)*backlit*backlit*membrane;
      #include <opaque_fragment>
    `,
      );
  };
  leaves.addEventListener('dispose', () => spray.dispose());
  const leaf = new T.PlaneGeometry(1, 1, 3, 3);
  const p = leaf.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    p.setXYZ(i, x, y - 0.43 * x * x, 0.15 - 0.95 * x * x - 0.62 * y * y + 0.092 * Math.sin(x * 9 + y * 6));
  }
  leaf.computeVertexNormals();
  return { leaf, leaves };
}

export function growTrees(dummy: T.Object3D, put: Place, trunk: T.BufferGeometry, leaf: T.BufferGeometry) {
  let seed = 50719;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const up = new T.Vector3(0, 1, 0);
  return (p: Sample, x: number, forest = false) => {
    const side = Math.sign(x),
      poplar = !forest && rnd() < 0.18;
    const h = (forest ? 8.9 : 5.6) + rnd() * (forest ? 6.3 : 4.2);
    const radius = poplar ? 1.85 : (forest ? 4.7 : 3.8) + rnd() * 2.1;
    const lean = (rnd() - 0.1) * (forest ? 2.8 : 1.6);
    const color = [0x41372e, 0x625444, 0x544c43, 0x837565][Math.floor(rnd() * 4)];
    const palette = rnd() < 0.42 ? [0x546747, 0x77865a, 0xa2a164] : [0x38483a, 0x58714c, 0x84934f];
    const point = (d: number, s: number, y: number) => {
      const t = offset(p, s, x + d);
      return new T.Vector3(t.x, p.y + y, -t.z);
    };
    function limb(a: T.Vector3, b: T.Vector3, r: number) {
      dummy.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      put(trunk, color, a.clone().lerp(b, 0.5), r, a.distanceTo(b) + 0.37 * r, r);
    }
    function bough(center: T.Vector3, size: number, tint: number, a: number) {
      // Keep overhanging foliage above traffic even near the shoulder.
      const lateral = (center.x - p.x) * Math.cos(p.a) + (center.z + p.z) * Math.sin(p.a);
      center = center.clone();
      center.y = Math.max(center.y, p.y + Math.min(6.2, 11.3 - Math.abs(lateral)));
      dummy.rotation.set(-0.3 - rnd() * 1.2, a, (rnd() - 0.5) * 1.9, 'YXZ');
      put(leaf, tint, center, size * (0.79 + rnd() * 0.38), size * (poplar ? 1.31 : 1.02), size * 0.9);
    }
    const stem = [point(0, 0, -0.38)];
    const thick = (forest ? 0.51 : 0.41) + rnd() * 0.31;
    const sway = rnd() * 1.8 - 0.9;
    for (let j = 1; j <= 5; j++) {
      const t = j / 5;
      const v = point(-side * lean * t + (rnd() - 0.5) * t * 0.85, sway * t + (rnd() - 0.5) * t * 1.3, h * t);
      limb(stem[j - 1], v, thick * (1.12 - 0.16 * j));
      stem.push(v);
    }
    const bearing = rnd() * 6.28;
    const count = forest ? 12 : 9;
    for (let j = 0; j < count; j++) {
      const u = (j + rnd()) / count,
        level = 1.17 + 3.72 * u;
      const k = Math.floor(level),
        base = stem[k].clone().lerp(stem[k + 1], level - k);
      const a = bearing + 2.4 * j + rnd() * 0.75;
      const span =
        radius *
        (0.67 + 0.48 * rnd()) *
        (1 - 0.7 * u ** 5) *
        (0.68 + 0.32 * T.MathUtils.smoothstep(base.y - p.y, 1, 4.8));
      const dir = new T.Vector3(Math.cos(a), 0, Math.sin(a));
      const cross = new T.Vector3(-dir.z, 0, dir.x);
      const fork = base
        .clone()
        .addScaledVector(dir, span * 0.47)
        .addScaledVector(cross, rnd() - 0.5);
      fork.y += h * (0.095 + 0.116 * rnd());
      limb(base, fork, thick * (0.36 - 0.21 * u));
      for (const s of [-1, 1]) {
        const tip = fork
          .clone()
          .addScaledVector(dir, span * (0.24 + 0.33 * rnd()))
          .addScaledVector(cross, span * s * (0.15 + 0.27 * rnd()));
        tip.y += h * (rnd() * 0.16 + 0.014);
        limb(fork, tip, 0.061 + 0.055 * rnd());
        const scale = (poplar ? 2.32 : 3.18) + rnd() * 1.36;
        bough(tip, scale, palette[1], a + s);
        const outer = tip
          .clone()
          .addScaledVector(dir, 0.63)
          .addScaledVector(cross, 0.47 * s);
        outer.y += rnd() * 1.64 - 0.55;
        bough(outer, scale * 0.86, palette[2], a + s * 2.31);
      }
      bough(fork, 3.2 + rnd() * 1.8, palette[0], a);
    }
  };
}
