import * as T from 'three';
import { Batch, rgb, tau } from './artFloats';
import { block, canvasTexture, rand } from './artPalette';
import { X, Y, colors, tail, HZ, type State } from './engine';

function contact() {
  const map = canvasTexture(96, 96, (c) => {
    const f = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    f.addColorStop(0, '#10051ee6');
    f.addColorStop(0.55, '#0e06177c');
    f.addColorStop(1, '#0e0a1300');
    c.fillStyle = f;
    c.fillRect(0, 0, 96, 96);
  });
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
}
function stamp(scene: T.Scene, g: T.BufferGeometry, material: T.Material, max: number) {
  const m = new T.InstancedMesh(g, material, max);
  m.count = 0;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(m);
  return m;
}
const { sin, cos } = Math;
const random = rand(481);
const variety = Array.from({ length: 2048 }, () => random());
function limb(arm: boolean) {
  const b = new Batch();
  b.add(new T.CylinderGeometry(0.074, 0.057, 0.27, 6), arm ? '#57233c' : '#322449', 0, -0.125, 0);
  b.add(new T.CylinderGeometry(0.059, 0.053, 0.27, 6), arm ? '#963753' : '#1c1738', 0, -0.39, 0);
  if (arm) {
    b.add(new T.CylinderGeometry(0.066, 0.081, 0.065, 7), '#fbb84a', 0, -0.47, 0);
    b.bead('#fff1dd', 0.012, -0.574, 0, 0.082, 0.113, 0.079, -0.4, 8);
  } else {
    b.bead('#201033', 0.04, -0.54, 0, 0.143, 0.078, 0.088, 0, 8);
    b.box('#b98651', 0.096, -0.506, 0, 0.043, 0.042, 0.174);
  }
  return b.bake();
}
export type Shot = 'play' | 'map' | 'menu' | 'close';
export function revelers(scene: T.Scene) {
  const gold = '#ffc56a';
  const face = new Batch();
  face.bead('#d99972', 0.02, 1.42, 0, 0.203, 0.232, 0.185, 0, 12);
  face.bead('#47213a', -0.063, 1.47, 0, 0.195, 0.214, 0.202, 0, 10);
  face.bead('#351731', -0.112, 1.36, 0, 0.113, 0.142, 0.117, 0, 8);
  face.bead('#311638', 0.209, 1.347, 0, 0.017, 0.013, 0.043, 0, 6);
  face.bead('#c57251', 0.226, 1.399, 0, 0.045, 0.043, 0.035, 0, 7);
  for (const s of [-1, 1]) {
    face.bead(gold, 0.181, 1.464, 0.093 * s, 0.063, 0.078, 0.106, 0, 8);
    face.bead('#1a1834', 0.232, 1.458, 0.08 * s, 0.026, 0.046, 0.039, 0, 8);
    face.bead('#ffffff', 0.255, 1.476, 0.081 * s, 0.008, 0.013, 0.014, 0, 6);
    face.bead(gold, 0.052, 1.351, 0.195 * s, 0.022, 0.054, 0.021, 0, 6);
    face.bead(gold, 0, 1.134, 0.236 * s, 0.136, 0.078, 0.112, 0, 8);
  }
  face.add(new T.CylinderGeometry(0.313, 0.254, 0.1, 10), '#8f402c', 0, 0.572, 0);
  face.add(new T.CylinderGeometry(0.313, 0.322, 0.032, 10), gold, 0, 0.536, 0);
  face.add(new T.CylinderGeometry(0.176, 0.251, 0.079, 10), '#fff3d4', 0, 1.21, 0);
  face.box(gold, 0.2, 0.966, 0, 0.073, 0.43, 0.042);
  face.box('#ffdc82', 0.193, 1.08, 0, 0.08, 0.029, 0.264);
  face.box('#ffdc82', 0.208, 0.98, 0, 0.071, 0.029, 0.271);
  face.box('#ffdc82', 0.218, 0.874, 0, 0.073, 0.029, 0.28);
  face.add(new T.CylinderGeometry(0.23, 0.248, 0.085, 10), '#452133', 0, 0.834, 0);
  face.box(gold, 0.249, 0.834, 0, 0.043, 0.078, 0.1);
  const hats = new Batch(),
    gown = new Batch();
  hats.add(new T.CylinderGeometry(0.201, 0.172, 0.31, 12), '#231832', 0, 1.735, 0);
  hats.add(new T.CylinderGeometry(0.267, 0.27, 0.042, 12), '#26152b', 0, 1.59, 0);
  hats.add(new T.CylinderGeometry(0.19, 0.187, 0.055, 12), gold, 0, 1.644, 0);
  hats.bead('#fff0c3', -0.067, 1.869, -0.188, 0.07, 0.217, 0.045, 0.58, 8);
  hats.bead('#bb2044', 0.049, 1.721, -0.191, 0.046, 0.113, 0.032, 0.2, 8);
  hats.bead(gold, 0.096, 1.671, -0.154, 0.039, 0.045, 0.034, 0, 7);
  gown.add(new T.CylinderGeometry(0.19, 0.442, 0.581, 12), '#b43757', 0, 0.475, 0);
  for (const f of [0.196, 0.245, 0.473]) {
    const radius = 0.444 - (f - 0.19) * 0.43;
    gown.add(new T.CylinderGeometry(radius, radius + 0.013, 0.033, 12), gold, 0, f, 0);
  }
  gown.bead('#361632', -0.113, 1.587, 0, 0.195, 0.157, 0.222, 0, 12);
  gown.bead('#381436', -0.171, 1.723, 0, 0.121, 0.128, 0.139, 0, 10);
  gown.add(new T.CylinderGeometry(0.219, 0.225, 0.042, 10), gold, 0, 1.61, 0);
  for (let i = 0; i < 5; i++) {
    const angle = (i - 2) * 0.4;
    const x = 0.146 * cos(angle),
      z = 0.186 * sin(angle);
    gown.bead(i % 2 ? '#fd4872' : '#ffce98', x, 1.688, z, 0.047, 0.093, 0.055, 0, 7);
  }
  const clothes = new Batch();
  clothes.add(new T.CylinderGeometry(0.219, 0.264, 0.58, 10), 'white', 0, 0.852, 0);
  clothes.add(new T.CylinderGeometry(0.224, 0.164, 0.25, 10), 'white', 0, 1.048, 0);
  clothes.add(new T.CylinderGeometry(0.219, 0.318, 0.266, 10), 'white', 0, 0.688, 0);
  const clothMat = new T.MeshLambertMaterial({ vertexColors: true });
  const crowd = stamp(scene, clothes.bake(), clothMat, 2048);
  const heads = stamp(scene, face.bake(), clothMat, 2048);
  const plumes = stamp(scene, hats.bake(), clothMat, 2048);
  const dresses = stamp(scene, gown.bake(), clothMat, 2048);
  const feet = stamp(scene, limb(false), clothMat, 4096);
  const arms = stamp(scene, limb(true), clothMat, 4096);
  const far = new Batch();
  far.bead('#e7c7ad', 0, 1.459, 0, 0.214, 0.218, 0.193, 0, 6);
  far.add(new T.CylinderGeometry(0.224, 0.219, 0.303, 6), '#2b1838', 0, 1.72, 0);
  far.add(new T.CylinderGeometry(0.274, 0.276, 0.055, 6), '#ffe4b2', 0, 1.604, 0);
  far.add(new T.CylinderGeometry(0.201, 0.325, 0.76, 6), '#f0e2d6', 0, 0.846, 0);
  far.box('#361f3f', 0, 0.29, 0, 0.14, 0.56, 0.272);
  far.box('#fff2d6', 0, 1.249, 0, 0.264, 0.084, 0.646);
  const distant = stamp(scene, far.bake(), clothMat, 2048);
  const shadows = stamp(scene, new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), contact(), 2176);
  const ribbons = stamp(
    scene,
    new T.PlaneGeometry(0.093, 0.235),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    1440,
  );
  const sparks = stamp(
    scene,
    new T.OctahedronGeometry(0.119),
    new T.MeshBasicMaterial({ blending: T.AdditiveBlending, transparent: true, depthWrite: false }),
    1200,
  );
  const lamps = stamp(scene, new T.OctahedronGeometry(0.15), new T.MeshBasicMaterial(), 512);
  const v = new T.Object3D(),
    palette = colors.map(rgb);
  const neutral = ['#a53552', '#174891', '#51367d', '#a56743', '#d38547', '#87245f', '#25545e'].map(rgb);
  const flash = ['#ffd761', '#ffe7c0', '#ff647b', '#50ffff', '#fff8ae'].map((c) =>
    rgb(c).multiplyScalar(1.7),
  );
  const instances = [crowd, heads, feet, arms, plumes, dresses, distant, shadows, lamps, ribbons, sparks];
  return {
    shadows,
    update(
      s: State,
      view: Shot,
      t: number,
      centerX: number,
      centerZ: number,
      radius: number,
      actor: T.Vector3[],
      strength: number[],
    ) {
      for (const mesh of instances) mesh.count = 0;
      function put(mesh: T.InstancedMesh, col?: T.Color) {
        if (mesh.count >= mesh.instanceMatrix.count) return;
        if (col) mesh.setColorAt(mesh.count, col);
        v.updateMatrix();
        mesh.setMatrixAt(mesh.count++, v.matrix);
      }
      function shade(x: number, z: number, width: number, depth: number, angle = 0) {
        v.position.set(x, 0.018, z);
        v.rotation.set(0, angle, 0);
        v.scale.set(width, 1, depth);
        put(shadows);
      }

      function fan(x: number, z: number, angle: number, id: number, k: number, moving: number) {
        const size = 0.82 + variety[k % 2048] * 0.22,
          phase = t * 10 + variety[(k + 320) % 2048] * tau;
        const rise = size * (0.05 * Math.abs(sin(phase)) * moving + 0.012 * cos(phase * 0.37));
        const stride = 0.73 * moving * sin(phase);
        const maxWave = id >= 0 ? strength[id] : 0.3;
        const color = id < 0 ? neutral[k % 7] : palette[id];
        const nearby =
          view === 'menu' || view === 'close'
            ? Math.hypot(x - centerX, z - centerZ) < 14
            : view !== 'map' && Math.hypot(x - centerX, z - centerZ) < 7;
        shade(x, z, 1.06, 0.87);
        v.rotation.set(0, angle + 0.061 * sin(phase * 0.218), 0);
        v.scale.setScalar(size);
        v.position.set(x, rise, z);
        if (!nearby) {
          put(distant, color);
        } else {
          put(crowd, color);
          put(heads);
          put(k % 5 < 2 ? dresses : plumes);
          for (const side of [-1, 1]) {
            v.position.set(x + sin(angle) * 0.1 * side, 0.6 * size + rise, z + cos(angle) * 0.1 * side);
            v.rotation.z = stride * side;
            put(feet);
            v.position.set(x + sin(angle) * 0.269 * side, 1.13 * size + rise, z + cos(angle) * 0.269 * side);
            v.rotation.z = 0.18 - stride * side * 0.78 + maxWave * (0.75 + 0.42 * sin(phase * 0.46));
            put(arms);
          }
        }
        if (id >= 0 && k % 3 === 0) {
          v.position.set(x + sin(angle) * 0.28, 1.97 * size + rise, z + cos(angle) * 0.28);
          v.scale.set(0.77, 1.72, 0.77);
          put(lamps, flash[k % 2]);
        }
      }
      for (const a of s.sites) {
        const cx = X(a.id) * block,
          cz = Y(a.id) * block;
        if (Math.hypot(cx - centerX, cz - centerZ) > radius + 6) continue;
        for (let j = 0; j < Math.min(32, a.fans); j++) {
          const theta =
            (Math.floor(j / 5) % 4) * tau * 0.25 + 0.388 + (j % 5) * 0.198 + 0.017 * cos(t + 0.12 * j);
          const r = (j < 20 ? 4.34 : 5.33) + variety[38 * a.id + j] * 0.25;
          fan(cx + cos(theta) * r, cz + sin(theta) * r, Math.PI - theta, -1, 38 * a.id + j, 0.17);
        }
      }
      for (const p of s.players) {
        const o = actor[p.id],
          pulse = strength[p.id];
        if (!o || Math.hypot(o.x - centerX, o.z - centerZ) > radius + block * 2.7) continue;
        if (view === 'menu' && p.id > 1) continue;
        shade(o.x, o.z, 8.3, 4.7);
        // The authority records a knot every tenth of a block. Sample equal
        // distances on this polyline, rather than snapping all marchers forward
        // when a new knot arrives. The first, not-yet-reached knot is skipped.
        const track = p.trail.slice(0, tail(p));
        if (track[0] && Math.hypot(track[0][0] * block - o.x, track[0][1] * block - o.z) < 1.07)
          track.shift();
        let x = o.x,
          z = o.z,
          along = 0;
        let nextX = 0,
          nextZ = 0,
          heading = 0,
          length = 0,
          j = 0;
        const active = p.target >= 0 && (X(p.target) !== p.x || Y(p.target) !== p.y);
        const stride = active ? 0.92 : 0.13;
        for (let k = 0; k < p.crowd; k++) {
          const d = 1.07 + Math.floor(k / 3) * 1.28;
          while (along + length < d) {
            if (length) {
              x = nextX;
              z = nextZ;
              along += length;
            }
            const knot = track[j++];
            if (knot) {
              nextX = knot[0] * block;
              nextZ = knot[1] * block;
              heading = Math.atan2(nextZ - z, x - nextX);
              length = Math.hypot(nextX - x, nextZ - z);
            } else {
              // A newly assembled audience joins from the empty lane at the
              // plaza, not from beyond the waterfront.
              if (!track.length) heading = x < block ? Math.PI : 0;
              length = block * 0.1;
              nextX = x - cos(heading) * length;
              nextZ = z + sin(heading) * length;
              if (
                nextX < -0.3 * block ||
                nextZ < -0.3 * block ||
                nextX > 4.3 * block ||
                nextZ > 4.3 * block
              ) {
                heading += Math.PI;
                nextX = x - cos(heading) * length;
                nextZ = z + sin(heading) * length;
              }
            }
          }
          const side = ((k % 3) - 1) * 1.02 + 0.065 * sin(k + t) + 0.43;
          fan(
            x - (d - along) * cos(heading) + sin(heading) * side,
            z + (d - along) * sin(heading) + cos(heading) * side,
            heading,
            p.id,
            k,
            stride,
          );
        }
        if (view === 'map' || pulse <= 0) continue;
        // Ballistic launch, followed by slow flutter as the paper falls.
        const count = view === 'menu' ? 185 : 130;
        for (let j = 0; j < count; j++) {
          const q = variety[j + 100] * tau,
            u = (t * 0.44 + variety[j]) % 1,
            range = (2.8 + variety[200 + j] * 5.6) * u;
          const h = 3 + u * (8 + 10 * variety[j + 110]) - 23 * u * u;
          if (h < 0) continue;
          v.position.set(o.x + cos(q) * range + 0.23 * cos(t * 4 + j), h, o.z + sin(q) * range);
          v.scale.setScalar(pulse);
          v.rotation.set(t * 9 + j, t * 6 + q, 9 * q);
          put(ribbons, flash[j % 5]);
        }
      }
      // The longer cooldown identifies the paid finale performance. Every
      // client sees the same sequence and spark fronts from the score clock.
      if (view !== 'map' && view !== 'menu')
        for (const venue of s.sites) {
          const seconds = 120 - (venue.until - s.tick) / HZ;
          if (seconds < 0 || seconds > 4.5) continue;
          for (let j = 0; j < 4; j++) {
            const age = seconds - 0.5 * j;
            if (age < 0 || age > 2.8) continue;
            const x = X(venue.id) * block + (j % 2 ? 1 : -1) * (2.2 + variety[j] * 2.1);
            const z = Y(venue.id) * block - 3.1 + variety[j + 10] * 2;
            for (let i = 0; i < 56; i++) {
              const a = (i / 56) * tau,
                rad = age * (1.9 + variety[i] * 1.6);
              const height = 3.12 + age * 7 - 3.36 * age * age + sin(a) * rad;
              if (height < 0.1) continue;
              const frac = 1 - age / 3;
              const spin = variety[i + 32] * tau;
              v.position.set(x + cos(a) * rad * cos(spin), height, z + cos(a) * rad * sin(spin));
              v.rotation.set(a, spin, a);
              v.scale.set(frac, frac * 1.35, frac);
              put(sparks, flash[(j + venue.id) % 5]);
            }
          }
        }
      for (const mesh of instances) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}
