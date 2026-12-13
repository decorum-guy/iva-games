import * as T from 'three';
import { LAP, courses, river, yaw, type Race } from './race';
import type { CollectibleFactory } from './collectibles';
import { powers, duration, size, slots } from './powers';

function label(text: string, width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 1000 ' + Math.floor(height * 0.92) + 'px Arial';
  ctx.lineWidth = height * 0.072;
  ctx.strokeStyle = '#121235';
  ctx.strokeText(text, width / 2, height * 0.54);
  ctx.fillStyle = '#fffecc';
  ctx.fillText(text, width / 2, height * 0.54);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
const light = (r: number, g: number, b: number) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
const loop = (radius: number, thickness: number, m: T.Material) =>
  new T.Mesh(new T.TorusGeometry(radius, thickness, 6, 40), m);
function at(node: T.Object3D, s: number, x: number, h: number, track: number) {
  const a = yaw(s, track);
  node.position.set(river(s, track) + x * Math.cos(a), h, -s - x * Math.sin(a));
  node.rotation.y = a;
}
export function arcade(model: CollectibleFactory) {
  const root = new T.Group();
  root.visible = false;
  const cyan = light(0.1, 2.4, 4),
    pink = light(3, 0.08, 1.66),
    gold = light(3, 1.62, 0.02),
    white = light(3, 3, 4);
  const lap = label('LAP   2 / 2', 1024, 176);
  const tile = new T.Group();
  const badge = model('mystery');
  badge.scale.setScalar(1.71);
  tile.add(badge, loop(1.83, 0.036, pink));
  const pool = loop(1.42, 0.095, cyan);
  pool.rotation.x = -Math.PI / 2;
  tile.add(pool);
  const tiles = slots.map(() => {
    const obj = tile.clone();
    root.add(obj);
    return obj;
  });
  const stripe = new T.Group();
  const banner = new T.Mesh(new T.BoxGeometry(25, 4, 0.9), light(0.012, 0.026, 0.067));
  const sign = new T.Mesh(
    new T.PlaneGeometry(21, 3.8),
    new T.MeshBasicMaterial({ map: lap, transparent: true }),
  );
  sign.position.z = 0.47;
  banner.add(sign);
  banner.position.y = 15;
  stripe.add(banner);
  for (const side of [-1, 1]) {
    const post = new T.Mesh(new T.BoxGeometry(0.42, 17, 1), cyan);
    post.position.set(side * 18.6, 8.5, 0);
    stripe.add(post);
    const bar = new T.Mesh(new T.BoxGeometry(8, 0.46, 0.88), pink);
    bar.position.set(side * 15.25, 15, 0);
    stripe.add(bar);
  }
  root.add(stripe);
  const fruit = new T.Group();
  const skin = model('peel');
  skin.position.y = 1.04;
  skin.scale.setScalar(1.49);
  fruit.add(skin);
  const buoy = loop(1.67, 0.069, gold);
  buoy.rotation.x = Math.PI / 2;
  buoy.position.y = 0.12;
  fruit.add(buoy);
  const fruitPool = Array.from({ length: 54 }, () => {
    const node = fruit.clone();
    root.add(node);
    return node;
  });
  const lightning = new T.Group();
  for (let j = 0; j < 3; j++) {
    const dir = j === 0 ? 0 : j === 1 ? -1 : 1;
    const points = Array.from(
      { length: 13 },
      (_, i) =>
        new T.Vector3(
          Math.sin(51 * i + j) * 1.44 + dir * i * 0.87,
          i * (dir ? 1.18 : 2.4),
          Math.cos(73 * i + j) * 1.12,
        ),
    );
    const path = new T.CurvePath<T.Vector3>();
    for (let i = 1; i < points.length; i++) path.add(new T.LineCurve3(points[i - 1], points[i]));
    const beam = new T.Mesh(new T.TubeGeometry(path, 36, dir ? 0.079 : 0.195, 5), dir ? cyan : white);
    lightning.add(beam);
    const aura = new T.Mesh(
      new T.TubeGeometry(path, 36, dir ? 0.24 : 0.58, 5),
      new T.MeshBasicMaterial({
        color: 0x814fff,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    lightning.add(aura);
  }
  const bubble = new T.Mesh(
    new T.SphereGeometry(1, 32, 20),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying vec3 n,v; void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 n,v;void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.);gl_FragColor=vec4(.08,1.57,2.91,.039+.89*rim);}`,
    }),
  );
  // A single draw call for airborne embers, falling petals or orbital dust.
  const seeds = new Float32Array(810 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = (i * 0.61803398875 + i * i * 0.0531) % 1;
  const dustGeometry = new T.BufferGeometry();
  dustGeometry.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const dust = new T.Points(
    dustGeometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, metres: { value: 0 }, world: { value: 0 } },
      vertexShader: `
      uniform float time,metres,world;
      varying float a;
      varying float rot;
      void main(){
        float z=mod(position.z*115.-metres,115.);
        float v=world==3.?3.6:world==4.?-1.91:.42;
        float y=mod(position.y*27.+time*v,27.);
        rot=time*2.7+position.z*58.;
        vec4 p=modelViewMatrix*vec4((position.x-.5)*68.+2.*sin(rot*.53),y,10.-z,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((world==4.?124.:67.)/max(1.,-p.z),1.,10.);
        a=(1.-smoothstep(68.,100.,z))*smoothstep(1.,5.,-p.z);
      }`,
      fragmentShader: `
      uniform float world;
      varying float a,rot;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p=mat2(cos(rot),sin(rot),-sin(rot),cos(rot))*p;
        float k=1.-smoothstep(.15,.49,length(p*vec2(1.,1.7)));
        vec3 c=world==3.?vec3(3.,.46,.017):world==4.?vec3(2.,.57,.82):vec3(.62,2.,2.);
        gl_FragColor=vec4(c,a*k);
      }`,
    }),
  );
  root.add(dust);
  dust.frustumCulled = false;
  const fx = Array.from({ length: 6 }, () => {
    const orb = bubble.clone(),
      bolt = lightning.clone(),
      blast = loop(1, 0.018, pink),
      waves = [loop(1, 0.023, cyan), loop(1, 0.034, gold)],
      group = new T.Group();
    const loot = powers.map((k) => model(k));
    group.add(orb, bolt, blast, ...waves, ...loot);
    root.add(group);
    blast.rotation.x = Math.PI / 2;
    return { group, orb, bolt, blast, waves, loot };
  });
  function update(r: Race, t: number, firstPerson: boolean) {
    root.visible = true;
    const s = r.racers[0].s;
    dust.visible = r.track >= 3;
    if (dust.visible) {
      at(dust, s, 0, 0, r.track);
      dust.material.uniforms.time.value = t;
      dust.material.uniforms.world.value = r.track;
      dust.material.uniforms.metres.value = s;
    }
    const box = courses[r.track].boxes.find((v) => v > s && v - s < 300);
    tiles.forEach((obj, i) => {
      obj.visible = box !== undefined;
      if (box === undefined) return;
      const h = 2.1 + 0.26 * Math.sin(t * 3 + i);
      at(obj, box, slots[i], h, r.track);
      obj.children[0].rotation.set(
        0.095 * Math.cos(t * 2),
        0.39 * Math.sin(t * 2 + i),
        0.13 * Math.sin(t * 3 + i),
      );
      obj.children[1].rotation.set(0.79 * Math.sin(t * 2), 0.25, t * 2 + i);
      obj.children[2].position.y = 0.17 - h;
    });
    stripe.visible = Math.abs(s - LAP) < 480;
    if (stripe.visible) at(stripe, LAP, 0, 0, r.track);
    let n = 0;
    for (const peel of r.peels) {
      if (n === fruitPool.length || peel.s < s - 14 || peel.s > s + 220) continue;
      const node = fruitPool[n++];
      node.visible = true;
      at(node, peel.s, peel.x, 0.16 + 0.1 * Math.sin(t * 6), r.track);
      node.rotation.y += t * 2;
    }
    while (n < fruitPool.length) fruitPool[n++].visible = false;
    fx.forEach(({ group, orb, bolt, blast, waves, loot }, i) => {
      const p = r.racers[i];
      group.visible =
        !!p &&
        p.s > s - 36 &&
        p.s < s + 260 &&
        !!(p.active || p.shock || p.ripple || p.rollTime || (i === 0 && p.item));
      if (!group.visible) return;
      at(group, p.s, p.x, p.height + 0.54, r.track);
      const big = size(p);
      // Only reveal the local reserve. Opponents show the selected power at activation.
      const elapsed = p.active ? duration[p.active] - p.left : 0;
      const reveal = p.active ? elapsed < 0.63 && p.active : i === 0 && p.rollTime <= 0 && p.item;
      loot.forEach((item, j) => {
        item.visible = reveal === powers[j] && !(firstPerson && i === 0);
        if (!item.visible) return;
        const q = Math.min(1, elapsed / 0.63);
        const scale = p.active ? (1 + 0.47 * Math.sin(q * Math.PI)) * (1 - q ** 3) : 1;
        item.scale.setScalar((i === 0 ? 0.73 : 0.97) * scale);
        const side = Math.min(3.14, 18.3 - p.x);
        item.position.set(
          i === 0 ? side : 0,
          (i === 0 ? 1.42 : 2.9) + q * 2.35 + 0.134 * Math.sin(t * 4.3),
          0.41,
        );
        item.rotation.set(0.08, 0.51 * Math.sin(2.5 * t) + q * 4, 0.1 * Math.sin(t * 3));
      });
      orb.visible = p.active === 'shield' || p.ripple > 0;
      orb.scale.set(3.21, 2.47, 5.25).multiplyScalar(big * (1 + 0.024 * Math.sin(t * 8)));
      bolt.visible = p.shock > 0 || (p.active === 'storm' && p.left > 0.84);
      bolt.rotation.y = Math.floor(t * 13) * 2.399;
      bolt.position.z = i === 0 && firstPerson ? -5 : 0;
      blast.visible = p.active === 'nova';
      blast.scale.setScalar(1 + 77 * (1 - p.left / 1.15));
      waves.forEach((wave, j) => {
        wave.visible = !!(
          (p.rollTime > 0 && p.rollTime <= 0.65) ||
          p.active === 'pulse' ||
          p.active === 'mega' ||
          p.ripple > 0 ||
          p.shock ||
          p.active === 'nova'
        );
        const q = (t * 1.62 + j * 0.5) % 1;
        wave.rotation.x = p.active === 'pulse' ? 0.19 : Math.PI * 0.5;
        wave.position.set(0, p.active === 'mega' ? q * 0.65 - 0.23 : 0, p.active === 'pulse' ? 2 + q * 7 : 0);
        wave.scale.setScalar(big * (2.15 + q * 1.93));
        wave.scale.z *= 0.6;
      });
    });
  }
  return {
    root,
    update,
    dispose() {
      lap.dispose();
    },
  };
}
