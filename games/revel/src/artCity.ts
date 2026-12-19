import * as T from 'three';
import { rooftops } from './artDistrict';
import { Batch, tau } from './artFloats';
import { block, rand, canvasTexture } from './artPalette';
export function palaceEnvironment() {
  const map = canvasTexture(512, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    for (const [step, color] of [
      [0, '#1d2242'],
      [0.18, '#7898de'],
      [0.45, '#3b3063'],
      [0.53, '#bf7975'],
      [0.59, '#27173c'],
      [1, '#181426'],
    ] as const)
      g.addColorStop(step, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#fffbec';
    c.fillRect(36, 12, 60, 78);
    c.fillRect(427, 65, 58, 68);
    c.fillStyle = '#f9c280';
    c.fillRect(130, 100, 58, 50);
    c.fillStyle = '#d5efff';
    c.fillRect(250, 11, 45, 91);
    for (let i = 0; i < 32; i++) {
      c.fillStyle = i % 3 ? '#ffc68b' : '#9bc7ff';
      c.fillRect(16 * i, 108 + Math.sin(i) * 10, 7, 30);
    }
  });
  map.mapping = T.EquirectangularReflectionMapping;
  return map;
}
// Paint each palazzo as a high resolution plate. Raised stonework, gutters,
// balconies, pennants and caps are modeled separately for the parallax.
function gallery(id: number) {
  return canvasTexture(1024, 512, (c) => {
    const r = rand(5939 + id);
    const plaster = ['#7b413d', '#735273', '#524a77', '#46677a', '#742e46', '#705544'][id];
    c.fillStyle = plaster;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 512; i += 18)
      for (let j = -(i % 36); j < 1024; j += 67) {
        c.strokeStyle = '#120e292b';
        c.strokeRect(j, i, 67, 18);
        c.fillStyle = r() < 0.5 ? '#ff8c7512' : '#1809230f';
        c.fillRect(j, i, 67, 18);
      }
    function arch(x: number, y: number, w: number, h: number, bright: boolean) {
      c.save();
      c.translate(x, y);
      const path = (p: number) => {
        c.beginPath();
        c.moveTo(-w - p, h);
        c.lineTo(-w - p, w);
        c.arc(0, w, w + p, Math.PI, tau);
        c.lineTo(w + p, h);
        c.closePath();
      };
      for (const [p, col] of [
        [9, '#301328'],
        [7, '#c5814e'],
        [4, '#814a42'],
        [2, '#db9e68'],
      ] as const) {
        path(p);
        c.fillStyle = col;
        c.fill();
      }
      path(0);
      c.clip();
      const f = c.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, bright ? '#fe9237' : '#343047');
      f.addColorStop(0.52, bright ? '#fff5b4' : '#3e2f52');
      f.addColorStop(1, bright ? '#f78335' : '#201837');
      c.fillStyle = f;
      c.fillRect(-w, 0, w * 2, h);
      if (h > 160) {
        for (const sign of [-1, 1]) {
          c.save();
          c.scale(sign, 1);
          for (let i = 0; i < 7; i++) {
            c.fillStyle = i % 2 ? '#8f2137' : '#551328';
            c.beginPath();
            c.moveTo(-w, -2);
            c.lineTo(i * 7, -2);
            c.quadraticCurveTo(-w * 0.86, h * 0.52, -w + i * 5, h);
            c.lineTo(-w, h);
            c.fill();
          }
          c.restore();
        }
      }
      c.strokeStyle = '#2e1325';
      c.lineWidth = 4;
      for (let j = 0; j < 12; j++) {
        c.beginPath();
        c.moveTo(0, w);
        c.lineTo(w * Math.cos((tau * j) / 24), w - w * Math.sin((tau * j) / 24));
        c.stroke();
      }
      for (let j = -1; j < 2; j++) {
        c.fillStyle = '#311929';
        c.fillRect(j * 0.5 * w - 2, w, 4, h);
      }
      c.fillRect(-w, w, w * 2, 5);
      c.fillRect(-w, h * 0.77, w * 2, 4);
      c.restore();
    }
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.5) * 1024) / 6;
      arch(x, 247, 59, 248, r() < 0.85);
      arch(x - 32, 32, 25, 132, r() < 0.68);
      arch(x + 32, 32, 25, 132, r() < 0.68);
      for (const y of [162, 469])
        for (let j = -7; j <= 7; j++) {
          c.fillStyle = '#23122b';
          c.fillRect(x + j * 9, y, 4, 36);
          c.fillStyle = '#dc965c';
          c.fillRect(x + j * 9, y, 2, 35);
        }
      c.fillStyle = '#492437';
      c.fillRect(x - 67, 161, 134, 6);
      if ((i + id) % 3 === 1) {
        c.fillStyle = id % 2 ? '#871334' : '#114559';
        c.fillRect(x - 55, 142, 110, 86);
        c.beginPath();
        c.arc(x, 215, 55, 0, Math.PI);
        c.fill();
        c.strokeStyle = '#ffd786';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, 215, 49, 0, Math.PI);
        c.stroke();
        c.beginPath();
        for (let j = 0; j < 16; j++) {
          const rad = j % 2 ? 11 : 35;
          c.lineTo(x + Math.cos((j * tau) / 16) * rad, 208 + Math.sin((j * tau) / 16) * rad);
        }
        c.closePath();
        c.stroke();
      }
    }
    const vignette = c.createLinearGradient(0, 0, 0, 512);
    vignette.addColorStop(0, '#130918aa');
    vignette.addColorStop(0.33, '#160d1700');
    vignette.addColorStop(0.46, '#30162655');
    vignette.addColorStop(0.66, '#30162600');
    vignette.addColorStop(1, '#1a102288');
    c.fillStyle = vignette;
    c.fillRect(0, 0, 1024, 512);
    for (let j = 0; j < 15000; j++) {
      c.fillStyle = j % 2 ? '#ffe9ba16' : '#11072116';
      c.fillRect(r() * 1024, r() * 512, r() * 3, r() * 4);
    }
  });
}
function building(id: number) {
  const node = new T.Group();
  const trim = new Batch(),
    lit = new Batch(),
    decor = new Batch(),
    glow: T.Vector3[] = [];
  const h = 5.85 + id * 0.41,
    size = block * 0.51,
    half = size * 0.5;
  const sandstone = '#945962',
    stone = '#52344b',
    bronze = '#c68a4b',
    dark = '#22172b';
  const face = new T.PlaneGeometry(size, h);
  const mat = new T.MeshBasicMaterial({ map: gallery(id) });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const wall = new T.Mesh(face, mat);
    wall.rotation.y = a;
    wall.position.set(Math.sin(a) * half, h / 2, Math.cos(a) * half);
    node.add(wall);
    const pos = (u: number, y: number, f: number) =>
      [u * Math.cos(a) + Math.sin(a) * (half + f), y, -u * Math.sin(a) + Math.cos(a) * (half + f)] as const;
    for (let j = 0; j < 6; j++) {
      const u = size * (j / 6 - 0.5);
      const [x, y, z] = pos(u, h * 0.32, 0.035);
      trim.box(sandstone, x, y, z, 0.22, h * 0.64, 0.22);
      trim.box(stone, x, 0.27, z, 0.36, 0.54, 0.36);
      trim.box(bronze, x, h * 0.4, z, 0.33, 0.15, 0.33);
      if (j % 2 !== 0) continue;
      const [lx, ly, lz] = pos(u, h * 0.49, 0.32);
      trim.box(bronze, lx, ly, lz, 0.31, 0.045, 0.3);
      trim.box('#462333', lx, ly - 0.445, lz, 0.31, 0.055, 0.31);
      trim.bead(bronze, lx, ly - 0.526, lz, 0.054, 0.092, 0.054, 0, 6);
      lit.bead('#ffd177', lx, ly - 0.22, lz, 0.127, 0.225, 0.127, 0, 8);
      glow.push(new T.Vector3(lx, ly - 0.22, lz));
    }
    for (const [j, frac] of [0.18, 0.52, 0.79].entries()) {
      const [x, y, z] = pos(size * (frac - 0.5), h * 0.61, 0.32);
      decor.box(j % 2 ? '#133e5a' : '#811839', x, y, z, 1.08, 1.47, 0.07, 0, a);
      decor.box(bronze, x, y - 0.66, z, 1.13, 0.052, 0.09, 0, a);
      for (const sign of [-1, 1]) {
        const [px, py, pz] = pos(size * (frac - 0.5) + 0.46 * sign, h * 0.61, 0.38);
        decor.box(bronze, px, py, pz, 0.042, 1.37, 0.05, 0, a);
      }
      const [px, py, pz] = pos(size * (frac - 0.5), h * 0.61, 0.39);
      decor.add(new T.TorusGeometry(0.24, 0.027, 4, 12), bronze, px, py, pz, 0, a);
      decor.box(bronze, px, py, pz, 0.14, 0.54, 0.04, 0, a);
    }
  }
  for (const [j, level] of [0, 0.607, 0.641, 0.934, 0.99, 1.02].entries()) {
    const width = size + [0.7, 0.45, 0.81, 0.24, 0.63, 0.94][j];
    trim.box(
      [dark, stone, sandstone, dark, sandstone, bronze][j],
      0,
      h * level,
      0,
      width,
      j === 0 ? 0.37 : 0.16,
      width,
    );
  }
  // Lead hip roof over the arcade, individually framed clerestory and finials.
  rooftops(node, trim, lit, id, h, half);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      const f = half - 0.37;
      trim.box(stone, x * f, h * 0.5, z * f, 1.03, h, 1.03);
      trim.add(new T.ConeGeometry(0.68, 1.27, 8), bronze, x * f, h + 0.76, z * f);
      lit.bead('#ffcc7c', x * f, h + 1.5, z * f, 0.097);
      // Warm garlands hang between the corners of the arcade.
      const wire = Array.from({ length: 7 }, (_, i) => [
        (i / 6) * f * x,
        h + 0.74 - 0.62 * Math.cos(((i / 6) * Math.PI) / 2),
        z * f,
      ]);
      for (const pts of [wire, wire.map(([a, b, c]) => [c, b, a])]) {
        trim.cord(dark, pts, 0.028, 8);
        for (const [a, b, c] of pts.slice(1)) lit.bead('#ffb85e', a, b - 0.085, c, 0.083, 0.12, 0.083, 0, 6);
      }
    }
  if (id % 3 === 0) {
    trim.add(new T.CylinderGeometry(1.71, 1.79, 1.2, 12), sandstone, 0, h + 2.64, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      lit.box('#ffa75b', 1.72 * Math.sin(a), h + 2.68, 1.72 * Math.cos(a), 0.33, 0.68, 0.18, 0, a);
    }
    trim.bead('#305569', 0, h + 3.26, 0, 1.97, 2.38, 1.97, 0, 24);
    trim.add(new T.ConeGeometry(0.32, 1.91, 8), bronze, 0, h + 5.73, 0);
    lit.bead('#ffe3a2', 0, h + 6.65, 0, 0.129);
  }
  node.add(
    new T.Mesh(
      trim.bake(),
      new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.22, roughness: 0.49 }),
    ),
  );
  node.add(new T.Mesh(decor.bake(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.81 })));
  node.add(new T.Mesh(lit.bake(), new T.MeshBasicMaterial({ vertexColors: true, fog: false })));
  return { node, glow };
}
export function makeCity(scene: T.Scene) {
  const models = Array.from({ length: 6 }, (_, i) => building(i));
  const lots: T.Group[] = [],
    lights: T.Vector3[] = [];
  const r = rand(23347);
  for (let iy = -1; iy < 5; iy++)
    for (let ix = -1; ix < 5; ix++) {
      const model = models[Math.floor(r() * 6)],
        m = model.node.clone();
      m.position.set((ix + 0.5) * block, 0, (iy + 0.5) * block);
      scene.add(m);
      lots.push(m);
      for (const p of model.glow) lights.push(p.clone().add(m.position));
    }
  const geo = new T.BufferGeometry().setFromPoints(lights);
  const dots = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { f: { value: 1 } },
      vertexShader: `
      uniform float f;
      void main(){
       vec4 pos=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*pos;gl_Position.z-=.002;gl_PointSize=1.56*f*projectionMatrix[1][1]/max(.1,-pos.z);
      }`,
      fragmentShader: `
     void main(){float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(1.,.48,.19,.61*pow(max(0.,1.-r),3.));}`,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(dots);
  return { lots, dots };
}
// A seamless, seeded paving texture. R and G store the normal slope;
// B carries the wetness and rough mortar gaps for the reflection pass.
function paving() {
  const map = canvasTexture(512, 512, (c) => {
    const r = rand(3301),
      image = c.createImageData(512, 512),
      d = image.data;
    const shade = Float32Array.from({ length: 1024 }, () => r());
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const i = (y * 512 + x) * 4;
        const row = Math.floor(y / 16);
        const offset = (row % 2) * 16;
        const tile = shade[row * 16 + (Math.floor((x + offset) / 32) % 16)];
        const dx = ((x + offset) % 32) - 15.5 + (r() - 0.5) * 0.8,
          dy = (y % 16) - 7.5 + (r() - 0.5) * 0.8;
        const edge =
          Math.max(Math.abs(dx) - 14, Math.abs(dy) - 6) +
          Math.max(0, Math.abs(dx) + Math.abs(dy) - 19) * 0.36;
        d[i] =
          128 + Math.sign(dx) * Math.max(0, Math.abs(dx) - 12) * 22 + (r() - 0.5) * 37 + (tile - 0.5) * 17;
        d[i + 1] =
          128 + Math.sign(dy) * Math.max(0, Math.abs(dy) - 5) * 25 + (r() - 0.5) * 37 + (tile - 0.5) * 17;
        d[i + 2] = Math.max(0, Math.min(1, 1.14 - edge * 0.49)) * (103 + tile * 102 + r() * 29);
        d[i + 3] = 255;
      }
    c.putImageData(image, 0, 0);
  });
  map.colorSpace = T.NoColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
export function makeFloor(reflection: T.Texture) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(410, 410),
    new T.ShaderMaterial({
      uniforms: {
        pave: { value: paving() },
        mirror: { value: reflection },
        pitch: { value: block },
        clock: { value: 0 },
        amount: { value: 1 },
      },
      vertexShader: `
     varying vec3 space;varying vec4 clip;
     void main(){space=(modelMatrix*vec4(position,1.)).xyz;clip=projectionMatrix*viewMatrix*vec4(space,1.);gl_Position=clip;}`,
      fragmentShader: `
     varying vec3 space;varying vec4 clip;uniform sampler2D pave,mirror;uniform float pitch,amount,clock;
     float line(float d,float w){return 1.-smoothstep(w,w+fwidth(d),abs(d));}
     void main(){
       vec2 p=space.xz, tile=mod(p+pitch*.5,pitch)-pitch*.5;
       vec2 q=abs(tile);
       float road=min(q.x,q.y), r=length(q);
       float a=atan(tile.y,tile.x);
       vec3 cob=texture2D(pave,p/11.).rgb;
       vec2 slope=(cob.rg-.5)*.072;
       vec2 uv=clip.xy/clip.w*.5+.5;
       uv.y=1.-uv.y;
       vec3 echo=texture2D(mirror,uv+slope).rgb;
       float cold=.5+.5*sin(p.x*1.11+p.y*.89+cos(.3*p.x)*4.);
       float puddle=.38+.38*cold;
       float vein=.28+.38*cob.b;
       float stones=(1.-smoothstep(.0,.48,cob.b));
       vec3 pavement=mix(vec3(.013,.029,.065),vec3(.059,.047,.089),cold)*(.29+cob.b);
       float lamp=exp(-length(q-vec2(6.51))*.58)+.65*exp(-abs(road-6.46)*.84);
       vec3 color=pavement+vec3(.28,.067,.028)*lamp;
       float seam=max(line(road-4.9,.05),line(road-5.22,.024));
       float ring=line(r-5.1,.081)+line(r-4.87,.033)+line(r-4.58,.033)+line(r-3.85-.24*cos(a*16.),.024);
       float spoke=line(r*(.8+.2*cos(a*8.))-2.3,.047);
       float trim=mix(clamp(spoke+ring,0.,1.),seam,smoothstep(5.3,5.55,r));
       color+=vec3(.37,.19,.095)*trim;
       color+=echo*vein*(.53+puddle)*amount;
       color*=1.-stones*.74;
       color+=.03*max(0.,cob.r-.5);
       float ext=max(abs(p.x-54.),abs(p.y-54.))-74.55;
       if(ext>0.){
         vec2 swell=vec2(sin(p.x*.68+p.y*6.+clock),cos(p.x*.91+p.y*13.+clock*.56))*.007+slope*.37;
         vec3 ripples=texture2D(mirror,uv+swell).rgb;
         color=vec3(.009,.027,.063)+ripples*.47*amount+vec3(.02,.031,.067)*max(0.,swell.x*58.);
         color+=vec3(.09,.27,.25)*exp(-ext*1.1);
         color*=1.-smoothstep(4.,38.,ext);
       }
       gl_FragColor=vec4(color,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    }),
  );
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.set(block * 2, 0, block * 2);
  return mesh;
}
