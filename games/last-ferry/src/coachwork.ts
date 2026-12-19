import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { specs } from './race';

// One draw per reflected car. Reuse the actual shell, lamp and window meshes
// without re-entering the paint probe or the exhaust framebuffer pass.
export function reflectionBody(
  body: T.Group,
  model: number,
  brake: T.Material,
  running: T.Material,
  paint: T.Material,
  glass: T.Material,
  trim: T.Material,
  head: T.Material,
) {
  const sheets: T.BufferGeometry[] = [];
  const lights: number[] = [];
  let index = 0;
  function sheet(g: T.BufferGeometry, color: T.Color, emitting = false) {
    const n = g.getAttribute('normal'),
      colors = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      const light = emitting ? 1 : 0.39 + 0.33 * Math.abs(n.getY(i)) - 0.094 * n.getX(i);
      if (emitting && color.r > color.g * 4) lights.push(index + i);
      colors.set([color.r * light, color.g * light, color.b * light], i * 3);
    }
    index += n.count;
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    sheets.push(g);
  }
  for (const m of body.children) {
    if (!(m instanceof T.Mesh)) continue;
    const finish = m.material;
    if (finish === brake || finish === running)
      sheet(m.geometry.clone(), new T.Color(2.4, 0.043, 0.007), true);
    else if (finish === head) sheet(m.geometry.clone(), new T.Color(2.4, 2.1, 1.65), true);
    else if (finish === paint || finish === glass || finish === trim) sheet(m.geometry.clone(), finish.color);
  }
  const spec = specs[model];
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const tyre = new T.CylinderGeometry(0.339, 0.339, 0.25, 12);
      tyre.rotateZ(Math.PI / 2).translate(x * spec.width * 0.408, 0.339, (z * spec.base) / 2);
      sheet(tyre, new T.Color(0x171820));
    }
  const mesh = new T.Mesh(
    mergeGeometries(sheets),
    new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
  );
  mesh.visible = false;
  let lit = false;
  return {
    mesh,
    follow(group: T.Group, braking: boolean) {
      mesh.position.copy(group.position);
      mesh.position.y += body.position.y;
      mesh.quaternion.copy(group.quaternion).multiply(body.quaternion);
      if (lit !== braking) {
        const color = mesh.geometry.getAttribute('color');
        for (const i of lights) color.setX(i, braking ? 8.6 : 2.4);
        color.needsUpdate = true;
        lit = braking;
      }
    },
  };
}

function enamel(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new T.MeshStandardMaterial({
    map: texture,
    roughness: 0.36,
    alphaTest: 0.26,
    alphaToCoverage: true,
  });
  material.addEventListener('dispose', () => texture.dispose());
  return material;
}

export function registration(model: number, slot: number) {
  const plate = enamel(512, 128, (p) => {
    p.fillStyle = '#efeede';
    p.fillRect(0, 0, 512, 128);
    p.lineWidth = 4;
    p.strokeStyle = '#363733';
    p.strokeRect(4, 4, 504, 120);
    p.fillStyle = '#183663';
    p.fillRect(4, 4, 52, 120);
    p.fillStyle = '#f8c064';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      p.fillRect(28 + 15 * Math.cos(a), 30 + 15 * Math.sin(a), 5, 5);
    }
    p.fillStyle = '#eee';
    p.font = 'bold 33px sans-serif';
    p.fillText('IV', 14, 102);
    const number = [267, 408, 912][model],
      suffix = ['ZR', 'MS', 'YN', 'LO', 'VE', 'NX', 'AD'][slot];
    const label =
      ['VA', 'GM', 'SN'][model] + ' ' + (((number + 107 * slot - 100) % 900) + 100) + ' ' + suffix;
    p.font = 'bold 100px sans-serif';
    p.textAlign = 'center';
    p.fillStyle = '#fff';
    p.fillText(label, 285, 104, 403);
    p.fillStyle = '#10141d';
    p.fillText(label, 283, 101, 403);
    for (const x of [68, 494]) {
      p.beginPath();
      p.arc(x, 64, 5, 0, 2 * Math.PI);
      p.fill();
    }
  });
  const letters = enamel(640, 96, (p) => {
    p.textAlign = 'center';
    const name = specs[model].name.toUpperCase();
    p.font = 'bold 84px sans-serif';
    const light = p.createLinearGradient(0, 4, 0, 90);
    ['#f7fafb', '#afb7bc', '#efffff', '#8e9ba8', '#f2f8f8'].forEach((c, i) => light.addColorStop(i / 4, c));
    p.fillStyle = light;
    for (let i = 0; i < name.length; i++)
      p.fillText(name[i], 320 + (i - (name.length - 1) / 2) * (name.length > 4 ? 125 : 153), 80);
  });
  return { plate, letters };
}

// Integrate the visible arc of each spoke over a short shutter interval.
// The brake caliper and outside shoulder stay fixed relative to the hub.
export function wheelExposure(model: number) {
  const aperture = { value: 0 },
    spin = { value: 0 };
  const geometry = new T.RingGeometry(0.066, 0.235, 48);
  const material = new T.ShaderMaterial({
    uniforms: {
      aperture,
      spin,
      count: { value: [8, 5, 12][model] },
      width: { value: [0.044, 0.062, 0.025][model] },
    },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float spin,aperture,count,width;
    float integrated(float x,float duty){return floor(x)*duty+min(fract(x),duty);}
    void main(){
      float r=length(p);
      float a=atan(p.x,p.y);
      float duty=min(.88,count*width/(6.283185*r));
      float u=(a+spin+.087)*count/6.283185+.5*duty;
      float span=max(.005,aperture*count/6.283185);
      float coverage=(integrated(u+.5*span,duty)-integrated(u-.5*span,duty))/span;
      float rim=.72+.27*cos(a-1.6)+.06*cos(r*84.);
      vec3 rotor=mix(vec3(.103,.109,.119),vec3(.236,.224,.208),1.-smoothstep(.15,.20,r));
      vec3 alloy=vec3(.59,.62,.65)*rim;
      vec3 color=sqrt(mix(rotor*rotor,alloy*alloy,coverage));
      gl_FragColor=vec4(color,smoothstep(.15,.55,aperture)*.88);
    }`,
  });
  return {
    add(parent: T.Group, side: number) {
      const shutter = new T.Mesh(geometry, material);
      shutter.rotation.y = -Math.PI / 2;
      shutter.position.x = side * 0.185;
      parent.add(shutter);
      return shutter;
    },
    update(v: number, phase: number) {
      aperture.value = v / (0.339 * 115);
      spin.value = phase % (Math.PI * 2);
    },
  };
}
