import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Batch } from './city';
import { hash } from './optics';
import { clamp, ease, LENGTH, river } from './race';

function stripe() {
  const texture = document.createElement('canvas');
  texture.width = 2048;
  texture.height = 384;
  const ctx = texture.getContext('2d')!;
  ctx.fillStyle = '#dfff26';
  ctx.fillRect(0, 0, 2048, 384);
  ctx.fillStyle = '#090e1b';
  ctx.font = 'italic 1000 370px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.setTransform(1.37, 0, -0.074, 1.15, 1053, 0);
  ctx.fillText('FINISH', 0, 345, 1390);
  const graphic = new T.CanvasTexture(texture);
  graphic.colorSpace = T.SRGBColorSpace;
  graphic.anisotropy = 8;
  return graphic;
}

function gantry() {
  const g = new Batch();
  const carbon = 0x121826,
    lime = 0xd4ff20,
    chrome = 0xc4d1e4;
  // Waterline, staggered outriggers and paired approach beacons.
  const check = 8,
    pulse = 9;
  g.quad([-19, 0.043, 2.4], [19, 0.043, 2.4], [19, 0.043, -2.4], [-19, 0.043, -2.4], 0, check, 32, 4);
  for (const side of [-1, 1]) {
    const x = side * 20.8;
    g.box(0, 0.067, side * 2.52, 38, 0.071, 0.235, lime, pulse);
    for (let j = 1; j <= 12; j++) {
      const a = side * 18.94,
        z = j * 10;
      g.box(a, 2.25, z, 0.53, 5, 0.64, carbon);
      g.box(a, 2.37, z + 0.33, 0.37, 4.52, 0.118, lime, pulse);
      if (j % 2 === 0) g.box(a, 4.9, z, 0.91, 0.26, 0.91, chrome, 2);
      g.box(side * 18.74, 0.22, z - 4.9, 0.26, 0.18, 9.6, lime, pulse);
    }
    g.box(x, 10.59, 0, 4.05, 22.94, 4.37, carbon);
    g.box(x, 7.53, 2.22, 3.54, 15.77, 0.24, chrome, check);
    g.quad(
      [x - 1.72, 0.12, 2.36],
      [x + 1.72, 0.12, 2.36],
      [x + 1.72, 15.6, 2.36],
      [x - 1.72, 15.6, 2.36],
      0,
      check,
      3,
      14,
    );
    g.box(x, 19.05, 2.4, 3.71, 5.46, 0.17, lime, pulse);
    for (const d of [-1, 1]) {
      g.box(x + d * 2, 11, 2.43, 0.41, 23, 0.46, lime, pulse);
      g.box(x + d * 1.63, 27.23, 0, 0.37, 14, 0.43, chrome);
      g.box(x + d * 1.62, 34.4, 0, 0.39, 3.32, 0.42, lime, pulse);
      g.beam([x - 1.86 * side, 10, d * 1.48], [side * 12, 15, d * 1.48], 0.7, 0.64, carbon);
      g.beam([x - 1.85 * side, 10.23, d * 1.86], [side * 12, 15.24, d * 1.86], 0.26, 0.21, lime, pulse);
    }
    for (let k = 0; k < 4; k++) {
      const y = 22 + k * 2.4;
      g.beam([x - 1.63, y, 0], [x + 1.63, y + 2.4, 0], 0.22, 0.25, chrome);
      g.beam([x + 1.63, y, 0], [x - 1.63, y + 2.4, 0], 0.22, 0.25, chrome);
    }
    for (const z of [-2, 2]) {
      const left = side * 16;
      g.quad(
        [left - 3, 13.85, z],
        [left + 3, 13.85, z],
        [left + 3, 19.87, z],
        [left - 3, 19.87, z],
        0,
        check,
        5,
        5,
      );
    }
    for (let x = -17; x < 18; x += 2) g.box(x, 13.26, side * 1.73, 0.86, 0.27, 0.25, chrome, 2);
  }
  g.box(0, 16.9, 0, 40, 7, 3.81, carbon);
  for (const y of [13.61, 20.23]) g.box(0, y, 0, 41, 0.25, 4.12, lime, pulse);
  return g;
}

export function marshal(material: T.Material) {
  const root = new T.Group();
  root.add(gantry().mesh(material));
  const sign = stripe();
  const face = new T.MeshBasicMaterial({ map: sign, color: new T.Color(1.36, 1.39, 1.36) });
  for (const d of [1, -1]) {
    const panel = new T.Mesh(new T.PlaneGeometry(25.46, 6.03), face);
    panel.position.set(0, 16.87, d * 2.016);
    panel.rotation.y = d === 1 ? 0 : Math.PI;
    root.add(panel);
  }
  const white = new T.MeshStandardMaterial({
    color: 0xf5f9fe,
    roughness: 0.36,
    metalness: 0.15,
    emissive: 0x394756,
  });
  const black = new T.MeshStandardMaterial({ color: 0x171c2b, roughness: 0.36, metalness: 0.46 });
  const yellow = new T.MeshPhysicalMaterial({ color: 0xf0ff25, emissive: 0x636e04, clearcoat: 1, roughness: 0.23 });
  const visor = new T.MeshPhysicalMaterial({
    color: 0x0b243d,
    metalness: 0.82,
    roughness: 0.094,
    clearcoat: 1,
    envMapIntensity: 2,
  });
  const leds = new T.MeshBasicMaterial({ color: new T.Color(0.2, 2.64, 4) });
  const ball = new T.SphereGeometry(1, 28, 16);
  function part(parent: T.Object3D, geometry: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) {
    const o = new T.Mesh(geometry, mat);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  function oval(p: T.Object3D, m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const o = part(p, ball, m, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function block(
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    b = 0.046,
  ) {
    return part(p, new RoundedBoxGeometry(w, h, d, 2, b), m, x, y, z);
  }
  const drone = new T.Group();
  root.add(drone);
  block(drone, black, 0, 0, 0, 1.74, 0.234, 1, 0.106);
  block(drone, yellow, 0, 0.076, 0, 1.52, 0.127, 0.985);
  block(drone, leds, 0, -0.026, 0.498, 1.13, 0.052, 0.024);
  const pilot = new T.Group();
  drone.add(pilot);
  for (const d of [-1, 1]) {
    for (const [y, m, r] of [
      [-0.12, black, 0.33],
      [-0.186, leds, 0.282],
      [-0.24, white, 0.226],
    ] as const) {
      part(drone, new T.CylinderGeometry(r, r * 0.88, 0.06, 24), m, d * 0.625, y, 0.013);
    }
    block(drone, white, d * 0.257, 0.259, 0.07, 0.309, 0.264, 0.51, 0.069);
    block(drone, black, d * 0.257, 0.169, 0.07, 0.322, 0.081, 0.528);
    block(drone, black, d * 0.222, 0.588, 0, 0.326, 0.644, 0.398, 0.129).rotation.z = d * 0.18;
    block(drone, yellow, d * 0.228, 0.513, 0.186, 0.259, 0.196, 0.112);
    block(drone, white, d * 0.248, 0.419, 0.03, 0.337, 0.114, 0.392);
  }
  oval(pilot, black, 0, 0.866, 0, 0.403, 0.296, 0.278);
  block(pilot, white, 0, 1.216, 0, 0.836, 0.726, 0.601, 0.203);
  block(pilot, yellow, 0, 1.236, 0.015, 0.871, 0.434, 0.623, 0.096);
  block(pilot, black, 0, 1.031, 0, 0.839, 0.113, 0.62);
  for (const d of [-1, 1]) {
    block(pilot, black, d * 0.259, 1.32, 0.319, 0.092, 0.393, 0.031);
    block(pilot, white, d * 0.259, 1.297, 0.338, 0.095, 0.073, 0.026);
  }
  block(pilot, black, 0, 1.287, 0.336, 0.236, 0.191, 0.043);
  block(pilot, leds, 0, 1.32, 0.362, 0.154, 0.034, 0.018);
  const head = new T.Group();
  pilot.add(head);
  head.position.set(0, 1.94, 0.035);
  oval(head, black, 0, -0.356, 0, 0.403, 0.171, 0.391);
  oval(head, white, 0, 0.033, 0, 0.61, 0.596, 0.596);
  oval(head, yellow, 0, 0.287, -0.012, 0.542, 0.364, 0.527);
  oval(head, black, 0, 0.021, 0.236, 0.61, 0.411, 0.489);
  oval(head, visor, 0, 0.034, 0.277, 0.588, 0.369, 0.482);
  block(head, yellow, 0, 0.365, 0.516, 1.047, 0.082, 0.351);
  for (const d of [-1, 1]) {
    oval(head, black, d * 0.593, 0, 0.067, 0.088, 0.212, 0.231);
    oval(head, yellow, d * 0.66, 0.011, 0.078, 0.05, 0.163, 0.173);
    oval(head, leds, d * 0.141, 0.041, 0.737, 0.038, 0.098, 0.021);
  }
  // Port arm holds the pole. Sleeve, glove, pole and cloth share its pivot.
  const arm = new T.Group();
  pilot.add(arm);
  arm.position.set(-0.379, 1.415, 0);
  oval(arm, black, -0.356, 0, 0.034, 0.45, 0.147, 0.179);
  oval(arm, white, -0.202, 0, 0, 0.293, 0.191, 0.206);
  block(arm, yellow, -0.538, 0, 0.046, 0.169, 0.291, 0.343);
  oval(arm, white, -0.769, 0, 0.083, 0.194, 0.197, 0.191);
  const staff = new T.Group();
  arm.add(staff);
  staff.position.set(-0.812, 0, 0.134);
  block(staff, black, 0, 0.691, 0, 0.065, 2.301, 0.068);
  oval(staff, yellow, 0, 1.849, 0, 0.081, 0.081, 0.081);
  for (let j = 0; j < 3; j++) block(staff, black, 0.02, -0.087 + j * 0.071, 0.081, 0.141, 0.051, 0.113);
  oval(pilot, white, 0.49, 1.283, 0.021, 0.202, 0.298, 0.188).rotation.z = 0.34;
  oval(pilot, black, 0.532, 1.134, 0.179, 0.172, 0.143, 0.305).rotation.x = 0.19;
  oval(pilot, white, 0.407, 1.155, 0.365, 0.152, 0.151, 0.177);
  const fabric = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
    varying vec2 coord;
    varying float fold;
    uniform float clock;
    void main(){
      coord=uv;
      float w=1.-uv.x;
      float phase=w*9.-clock*10.+uv.y*1.48;
      fold=cos(phase);
      vec3 p=position;
      p.y+=w*(.141*sin(phase*.66)-.056);
      p.z+=w*(.29*sin(phase)+.07*sin(phase*2.18));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
     varying vec2 coord;
     varying float fold;
     void main(){
       vec2 q=floor(coord*vec2(8.,5.));
       float c=mod(q.x+q.y,2.);
       gl_FragColor=vec4(mix(vec3(.006,.009,.021),vec3(1.36,1.41,1.45),c)*(.883+.222*fold),1.);
     }`,
  });
  fabric.forceSinglePass = true;
  part(staff, new T.PlaneGeometry(2.134, 1.31, 38, 12), fabric, -1.067, 1.153, 0);
  const rnd = hash(726);
  const confetti = new T.InstancedMesh(
    new T.PlaneGeometry(0.136, 0.308),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    620,
  );
  const chips = Array.from({ length: confetti.count }, (_, i) => {
    confetti.setColorAt(i, new T.Color([0xdcff25, 0xffffff, 0x04deff, 0xff5726, 0xffde4a][i % 5]));
    return [rnd(), rnd(), rnd(), rnd()];
  });
  root.add(confetti);
  confetti.frustumCulled = false;
  const transform = new T.Object3D();
  function update(track: number, s: number, x: number, t: number, pass: number) {
    root.visible = s > LENGTH - 615 && s < LENGTH + 44;
    if (!root.visible) return;
    root.position.set(river(LENGTH, track), 0, -LENGTH);
    const wave = Math.sin(t * 5.7);
    drone.visible = s > LENGTH - 300;
    drone.scale.setScalar(1.94);
    drone.position.set(clamp(x + 3.28, -14.5, 16.7), 4.3 + 0.227 * Math.sin(t * 3.47), -8.55);
    drone.rotation.set(
      0.03 * Math.cos(t * 2.63),
      -0.19 - 0.21 * ease((s - LENGTH + 40) / 41),
      0.055 * Math.sin(t * 3.3),
    );
    head.rotation.set(0.154 + 0.088 * Math.sin(5.7 * t), -0.094 + 0.118 * Math.sin(t * 3.71), -0.094 * wave);
    pilot.rotation.z = 0.058 * wave;
    arm.rotation.z = -0.143 - 0.351 * wave;
    staff.rotation.z = 0.438 + 0.113 * wave;
    fabric.uniforms.clock.value = t;
    confetti.visible = s > LENGTH - 60;
    if (confetti.visible) {
      const time = ease((s - LENGTH + 60) / 61) * 0.52 + pass;
      chips.forEach(([a, b, c, d], i) => {
        const q = Math.max(0, time - a * 0.46);
        const side = i % 2 ? 1 : -1;
        transform.position.set(
          side * (18 - (8 + c * 18) * q),
          3 + q * (11 + 11 * b) - 10.88 * q * q,
          4 - 15 * d + q * (12 * a - 5.8),
        );
        transform.rotation.set(a * 6 + q * 7, b * 6 + q * 9, c * 8 + q * 5);
        transform.updateMatrix();
        confetti.setMatrixAt(i, transform.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    root,
    update,
    dispose: () => {
      sign.dispose();
      confetti.dispose();
    },
  };
}
