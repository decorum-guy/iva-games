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
    p.setXYZ(i, x, y - 0.43 * x * x, 0.12 - 0.65 * x * x - 0.47 * y * y + 0.092 * Math.sin(x * 9 + y * 6));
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
    const palette = rnd() < 0.42 ? [0x4a5234, 0x697d43, 0x8a904a] : [0x334939, 0x4b6946, 0x728748];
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
        if (!forest) {
          const inner = tip.clone().lerp(fork, 0.33);
          inner.y -= 0.53;
          bough(inner, scale * 1.19, palette[0], a - s);
        }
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

// A spray of spruce branches and the dry meadow along the rock cuts.
// Both use the same alpha-tested silhouette for visible and shadow passes.
export function highland(dummy: T.Object3D, put: Place, trunk: T.BufferGeometry) {
  let seed = 8075;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const patch = (draw: (c: CanvasRenderingContext2D) => void) => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 512;
    const c = tile.getContext('2d')!;
    draw(c);
    const tex = new T.CanvasTexture(tile);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new T.MeshLambertMaterial({
      map: tex,
      alphaTest: 0.21,
      alphaToCoverage: true,
      side: T.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          `
       #include <normal_fragment_begin>
       vec3 sky=mat3(viewMatrix)*vec3(0.,1.,0.);
       normal=normalize(.57*normal+sky);
       diffuseColor.rgb*=.49+.67*vMapUv.y;
     `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       float transmission=pow(max(0.,dot(normalize(vViewPosition),-directionalLights[0].direction)),5.);
       outgoingLight+=diffuseColor.rgb*(.18+transmission*.91)*vec3(1.,.86,.52);
       #include <opaque_fragment>
     `,
        );
    };
    mat.addEventListener('dispose', () => tex.dispose());
    return mat;
  };
  const needles = patch((c) => {
    c.lineCap = 'round';
    const twig = (x: number, y: number, u: number, v: number, t: number, tone: string) => {
      c.strokeStyle = tone;
      c.lineWidth = t;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
    };
    twig(256, 510, 256, 34, 6, '#67533d');
    for (let j = 0; j < 39; j++) {
      const side = j % 2 ? 1 : -1,
        t = j / 39;
      const y = 493 - 427 * t,
        x = 256 + Math.sin(j) * 4;
      const dx = side * (166 - 146 * t * t) * (0.68 + rnd() * 0.45),
        dy = -18 - (1 - t) * (61 + 97 * rnd());
      twig(x, y, x + dx, y + dy, 3, '#544c3c');
      for (let k = 0; k < 19; k++) {
        const q = (k + rnd()) / 19,
          px = x + dx * q,
          py = y + dy * q;
        const a = Math.atan2(dy, dx) + (k % 2 ? 1 : -1) * (0.33 + rnd() * 0.67);
        const len = (20 + rnd() * 46) * (1 - q * 0.55);
        const u = len * Math.cos(a),
          v = len * Math.sin(a);
        twig(px, py, px + u, py + v, 3.8, '#807f65');
        const tone = 29 + rnd() * 24 + q * 19;
        for (let n = 0; n < 21; n++) {
          const f = n / 21,
            s = a + (n % 2 ? 1 : -1) * (0.33 + rnd() * 0.97);
          const l = 7 + rnd() * 12;
          const bx = px + u * f,
            by = py + v * f;
          twig(
            bx,
            by,
            bx + l * Math.cos(s),
            by + l * Math.sin(s),
            2.6,
            'hsl(80,13%,' + (tone + f * 16) + '%)',
          );
        }
      }
    }
  });
  const straw = patch((c) => {
    for (let j = 0; j < 348; j++) {
      const base = 90 + rnd() * 332,
        dx = rnd() * 136 - 68;
      const y = 488 - (0.35 + 0.65 * Math.sin((Math.PI * (base - 90)) / 332)) * (63 + 401 * rnd() ** 2);
      c.fillStyle = 'hsl(' + (42 + rnd() * 36) + ',28%,' + (39 + 48 * rnd()) + '%)';
      c.beginPath();
      c.moveTo(base, 512);
      c.quadraticCurveTo(base + dx * 0.44, y, base + dx, y);
      c.quadraticCurveTo(base + dx * 0.38, y + 24, base + 7, 512);
      c.fill();
      if (y < 191 && j % 3 === 0) {
        c.fillStyle = '#ffe1a0';
        for (let n = 0; n < 9; n++) c.fillRect(base + dx + Math.sin(n) * 5, y + 2 * n - 17, 5, 6);
      }
    }
  });
  // Rotate the planes around their stems. The lowered tips and cupped
  // cross-section keep the boughs visible horizontally and from below.
  const spray = new T.PlaneGeometry(1, 1, 4, 4);
  const pos = spray.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j),
      z = pos.getY(j) + 0.5;
    pos.setXYZ(j, x, -0.27 * Math.sin(z * 1.78) - 0.52 * Math.abs(x) + 0.18 * z ** 4, z);
  }
  spray.computeVertexNormals();
  const tuft = new T.PlaneGeometry(1, 1, 2, 2);
  const blades = tuft.attributes.position;
  for (let j = 0; j < blades.count; j++)
    blades.setZ(j, 0.17 * Math.cos(blades.getX(j) * 8) + blades.getY(j) * 0.25);
  tuft.computeVertexNormals();
  function fir(p: Sample, x: number) {
    const h = 12 + rnd() * 10,
      r = 1.84 + rnd() * 2.13;
    const v = offset(p, 0, x);
    function center(y: number) {
      return new T.Vector3(v.x + y * 0.028, p.y + y, -v.z - y * 0.019);
    }
    const crown = 0.18 + rnd() * 0.28;
    const cols = rnd() < 0.48 ? [0x314036, 0x405c48, 0x778960] : [0x303d31, 0x536638, 0x8c9252];
    const up = new T.Vector3(0, 1, 0);
    const log = (a: T.Vector3, b: T.Vector3, w: number, tone: number) => {
      dummy.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
      put(trunk, tone, a.clone().lerp(b, 0.5), w, a.distanceTo(b) + 0.03, w);
    };
    for (let j = 0; j < 5; j++) {
      log(
        center(j * h * 0.2 - 0.29),
        center((j + 1) * h * 0.2),
        0.61 - 0.116 * j,
        j < 2 ? 0x503b2e : 0x814f36,
      );
    }
    const start = rnd() * Math.PI;
    for (let n = 0; n < 65; n++) {
      const t = (n + rnd()) / 65;
      const a = start + n * 2.39 + rnd() * 0.63;
      const z = center(h * (crown + (1 - crown) * t));
      const s = r * (1.12 - 0.93 * t ** 1.54) * (0.77 + rnd() * 0.47);
      if (n < 15) {
        const tip = z.clone().add(new T.Vector3(Math.sin(a) * s * 0.69, -0.19 * s, Math.cos(a) * s * 0.69));
        log(z, tip, 0.086, 0x523c2b);
      }
      const lift = 0.12 + rnd() * 0.25 - t ** 5 * 0.93;
      dummy.rotation.set(lift, a, rnd() * 0.81 - 0.42, 'YXZ');
      put(spray, cols[t + rnd() * 0.39 > 0.99 ? 2 : rnd() < 0.29 ? 0 : 1], z, s * 1.12, s, s);
    }
    for (let j = 0; j < 7; j++) {
      dummy.rotation.set(-1.32, start + j * 2.4, 0.15, 'YXZ');
      put(spray, cols[2], center(h - 0.51), 0.83, 0.77, 1.34);
    }
  }
  function verge(p: Sample, k: number) {
    for (let n = 0; n < 4; n++) {
      const m = offset(p, rnd() * 4 - 2, k * (8.38 + rnd() * 0.94));
      const h = 0.29 + rnd() ** 2 * 0.91;
      const tone = [0xb68b51, 0xa69548, 0x697331, 0x728049][Math.floor(rnd() * 4)];
      for (let i = 0; i < 2; i++) {
        dummy.rotation.set(rnd() * 0.36, p.a + i * 1.58 + rnd() * 0.61, rnd() * 0.23 - 0.11, 'YXZ');
        put(tuft, tone, new T.Vector3(m.x, p.y + h * 0.31, -m.z), 1.71, h, h * 0.91);
      }
    }
  }
  return { needles, straw, spray, tuft, fir, verge };
}
