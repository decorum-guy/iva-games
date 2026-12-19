import * as T from 'three';
import { clamp, dist, offset } from './roads';
import { specs, type Race } from './race';

// World-space spray. A coarse drop falls back to the ground while aerosol
// expands in the wake. Carry the spawn position across frames and camera cuts.
export function spray(scene: T.Scene) {
  const capacity = 2048;
  const geometry = new T.BufferGeometry();
  const origin = new T.BufferAttribute(new Float32Array(3 * capacity), 3);
  const velocity = new T.BufferAttribute(new Float32Array(3 * capacity), 3);
  const launch = new T.BufferAttribute(new Float32Array(3 * capacity).fill(-10), 3);
  for (const [name, data] of Object.entries({ position: origin, velocity, launch }))
    geometry.setAttribute(name, data.setUsage(T.DynamicDrawUsage));
  const now = { value: 0 },
    pixels = { value: 1 };
  const mist = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { now, pixels },
      depthWrite: false,
      transparent: true,
      vertexShader: `
    uniform float now,pixels;
    attribute vec3 velocity, launch;
    varying float alpha,size;
    void main(){
      float t=now-launch.x;
      float amount=launch.y;
      size=launch.z;
      float fine=step(.49,size);
      vec3 p=position+velocity*(1.-exp(-t*3.4))*.294;
      p.y-=(1.-fine)*4.905*t*t;
      vec4 view=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*view;
      float life=.31+fine*.34;
      float rad=mix(.029+t*.061,.14+.98*t,fine);
      float diameter=pixels*rad/max(.1,-view.z);
      gl_PointSize=clamp(diameter,1.,128.);
      alpha=amount*(1.-smoothstep(.017,life,t))*min(1.,diameter)*mix(.48,.088,fine);
      alpha*=smoothstep(0.,.67,-view.z);
      if(t<0. || t>life || p.y<position.y-.04)gl_Position=vec4(2.,2.,2.,1.);
    }`,
      fragmentShader: `
      varying float alpha,size;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float fade=max(0.,1.-dot(uv,uv));
        vec3 col=mix(vec3(.79,.88,.94),vec3(.69,.76,.81),step(.49,size));
        gl_FragColor=vec4(col,alpha*fade*fade);
      }`,
    }),
  );
  mist.frustumCulled = false;
  mist.renderOrder = 5;
  scene.add(mist);
  let emitted = 0,
    previous = 0,
    until = 0;
  let seed = 3416;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function draw(r: Race, reset: boolean, enabled: boolean, pixelHeight: number) {
    mist.visible = false;
    const time = r.time;
    if (reset || !enabled || time < previous) {
      if (emitted) {
        launch.array.fill(-10);
        launch.needsUpdate = true;
      }
      previous = time;
      emitted = 0;
      until = 0;
      seed = 3416;
      return;
    }
    const start = Math.max(Math.floor(previous * 90), Math.floor(time * 90) - 8);
    previous = time;
    const last = emitted;
    for (const c of r.grid) {
      if (c.finish || c.v < 4 || c.ghost || dist(c, r.grid[0]) > 66) continue;
      const spec = specs[c.model],
        sin = Math.sin(c.a),
        cos = Math.cos(c.a);
      for (let j = 0; j < 4; j++) {
        const side = j % 2 ? 1 : -1;
        const force = clamp((c.v - 4) / 28) * c.wet[j];
        if (force < 0.025) continue;
        for (let tick = start + 1; tick <= Math.floor(time * 90); tick++) {
          const age = time - tick / 90;
          const at = offset(
            c,
            (j < 2 ? 1 : -1) * spec.base * 0.5 - c.v * age - 0.13,
            side * (spec.width * 0.408 + 0.084),
          );
          for (let k = 0; k < 2; k++) {
            const along = c.v * (0.086 + rand() * 0.21);
            const out = side * (0.21 + rand() * 0.075 * c.v) + c.side * 0.37;
            const i = emitted++ % capacity;
            origin.setXYZ(i, at.x + rand() * 0.13 - 0.065, c.y + 0.066, -at.z + rand() * 0.12 - 0.06);
            velocity.setXYZ(
              i,
              along * sin + out * cos,
              (0.68 + rand() * 2.58) * (0.42 + 0.75 * force),
              -along * cos + out * sin,
            );
            launch.setXYZ(i, tick / 90, force * (0.74 + 0.46 * rand()), k);
          }
        }
      }
    }
    if (last !== emitted) {
      launch.needsUpdate = origin.needsUpdate = velocity.needsUpdate = true;
      geometry.setDrawRange(0, Math.min(capacity, emitted));
      until = time + 0.66;
    }
    now.value = time;
    pixels.value = pixelHeight;
    mist.visible = time < until;
  }
  return Object.assign(draw, {
    hide() {
      mist.visible = false;
    },
  });
}
