import * as T from 'three';
import { islands } from './islands';
import { coastline, balloon } from './coast';
import { hash, shared } from './optics';
import { river, yaw, LAP, courses } from './race';

type P = [number, number, number];

const vector = (v: P) => new T.Vector3(...v);
const black = 0x192331,
  gunmetal = 0x354355,
  cream = 0xc4c6bf,
  brass = 0xfd6221,
  red = 0xcc301e,
  ice = 0x60f6ff;
const sides = [-1, 1];
const glass = 1,
  lamp = 2,
  sign = 3,
  road = 4,
  checker = 5,
  arrows = 6;
const ads = [
  ['TIDEBREAK', 'INTERNATIONAL HYDRO SERIES', '101620', 'f24b23'],
  ['ORBIT', 'SYNTHETIC DRIVE', 'ef451c', 'ffffff'],
  ['ASPECT', 'MOTION LABS', '121a24', '42eaff'],
  ['07  /  EAST', 'NORTH CHANNEL', 'ecf0ea', '14171e'],
  ['N O V A', 'RACING   TECHNOLOGY', '092755', 'f4ffff'],
  ['KIRIN    未来', 'CENTRAL MARINA', '16151e', 'f7bd4d'],
  ['HYDRA', 'MARINE ENGINEERING', 'fafaf1', 'e12b19'],
  ['>>>   BOOST', 'ENERGY TRANSFER', 'ff9c12', '021324'],
  ['SKYLINE', 'THIRD DISTRICT', '283140', 'ffeddb'],
  ['MIRAI  /  9', 'TIDAL GENERATION', '560d35', 'ff91ab'],
  ['IVΛ', 'IVA GAMES   /   RACE DIVISION', '111726', 'eeff52'],
  ['FINISH', 'TIDEBREAK   /   01', 'db3016', 'ffffff'],
];
function atlas() {
  const el = document.createElement('canvas');
  el.width = 1024;
  el.height = ads.length * 190;
  const c = el.getContext('2d')!;
  ads.forEach(([label, small, base, accent], i) => {
    c.save();
    c.translate(0, i * 190);
    c.fillStyle = '#' + base;
    c.fillRect(0, 0, 1024, 190);
    c.fillStyle = '#' + accent;
    for (let k = 0; k < 4; k++) {
      const left = 18 + k * 32;
      c.beginPath();
      c.moveTo(left, 169);
      c.lineTo(left + 49, 22);
      c.lineTo(left + 67, 22);
      c.lineTo(left + 18, 169);
      c.fill();
    }
    c.font = 'italic 1000 118px Helvetica Neue, Arial, sans-serif';
    c.textAlign = 'center';
    c.fillText(label, 584, 115, 794);
    c.font = 'bold 30px monospace';
    c.fillText(small, 583, 158);
    c.restore();
  });
  const m = new T.CanvasTexture(el);
  m.anisotropy = 8;
  m.colorSpace = T.SRGBColorSpace;
  return m;
}

// City surfaces carry unwrapped metre coordinates and a material family.
// Far office interiors stay on the GPU. Piers, beams, balcony ledges, cranes
// and roof services still have physical depth and their own silhouettes.
export class Batch {
  pos: number[] = [];
  normals: number[] = [];
  uv: number[] = [];
  paint: number[] = [];
  index: number[] = [];
  private offset = new T.Vector3();
  private sine = 0;
  private cosine = 1;
  align(x: number, y: number, z: number, angle = 0) {
    this.offset.set(x, y, z);
    this.sine = Math.sin(angle);
    this.cosine = Math.cos(angle);
  }
  bank(s: number, track = 0) {
    this.align(river(s, track), 0, -s, yaw(s, track));
  }
  quad(a: P, b: P, c: P, d: P, col: number, kind = 0, width = 0, height = 0) {
    const pa = vector(a),
      pb = vector(b),
      pc = vector(c),
      pd = vector(d);
    const n = pb.clone().sub(pa).cross(pd.clone().sub(pa)).normalize();
    const w = width || pa.distanceTo(pb),
      h = height || pd.distanceTo(pa);
    const co = this.cosine,
      si = this.sine;
    const start = this.pos.length / 3;
    const r = (col >> 16) / 255,
      g = ((col >> 8) & 255) / 255,
      bl = (col & 255) / 255;
    for (const p of [pa, pb, pc, pd]) {
      this.pos.push(
        this.offset.x + p.x * co + p.z * si,
        this.offset.y + p.y,
        this.offset.z - p.x * si + p.z * co,
      );
      this.normals.push(co * n.x + si * n.z, n.y, co * n.z - si * n.x);
      this.paint.push(r * r, g * g, bl * bl, kind);
    }
    this.uv.push(0, 0, w, 0, w, h, 0, h);
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: number, kind = 0) {
    const l = x - w * 0.5,
      r = x + w * 0.5,
      a = y - h * 0.5,
      b = y + h * 0.5,
      f = z + d * 0.5,
      k = z - d * 0.5;
    this.quad([l, a, f], [r, a, f], [r, b, f], [l, b, f], col, kind);
    this.quad([r, a, k], [l, a, k], [l, b, k], [r, b, k], col, kind);
    this.quad([r, a, f], [r, a, k], [r, b, k], [r, b, f], col, kind);
    this.quad([l, a, k], [l, a, f], [l, b, f], [l, b, k], col, kind);
    this.quad([l, b, f], [r, b, f], [r, b, k], [l, b, k], col, kind === glass ? 0 : kind);
    this.quad([r, a, f], [l, a, f], [l, a, k], [r, a, k], col, kind === glass ? 0 : kind);
  }
  beam(from: P, to: P, w: number, h: number, col: number, kind = 0) {
    const a = vector(from),
      b = vector(to),
      d = b.clone().sub(a).normalize();
    const x = d
      .clone()
      .cross(Math.abs(d.y) > 0.97 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0))
      .normalize()
      .multiplyScalar(w * 0.5);
    const y = d
      .clone()
      .cross(x)
      .normalize()
      .multiplyScalar(h * 0.5);
    const corners = (p: T.Vector3) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([i, j]) => p.clone().addScaledVector(x, i).addScaledVector(y, j).toArray() as P);
    const aa = corners(a),
      bb = corners(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(aa[i], aa[j], bb[j], bb[i], col, kind);
    }
  }
  board(x: number, y: number, z: number, w: number, h: number, ad: number, side = 0) {
    const u = side ? 0 : 1,
      v = side;
    const edge = (a: number, b: number): P => [x + a * u * w, y + b * h, z + a * v * w];
    this.quad(edge(-0.5, -0.5), edge(0.5, -0.5), edge(0.5, 0.5), edge(-0.5, 0.5), ad, sign, 1, 1);
  }
  mesh(material: T.Material) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('paint', new T.Float32BufferAttribute(this.paint, 4));
    geo.setIndex(this.index);
    return new T.Mesh(geo, material);
  }
}

export function cityPaint(uniforms: Record<string, T.IUniform>) {
  const signs = atlas();
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...uniforms, signs: { value: signs } },
    vertexShader: `
    attribute vec4 paint;
    varying vec4 pigment;
    varying vec2 tex;
    varying vec3 p,n;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      n=mat3(modelMatrix)*normal;
      pigment=paint;tex=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:
      shared +
      `
    varying vec4 pigment;
    varying vec2 tex;
    varying vec3 p,n;
    uniform sampler2D signs;
    void main(){
      if(p.y<-.18)discard;
      vec3 normal=normalize(n),eye=normalize(cameraPosition-p);
      vec3 R=reflect(-eye,normal);
      float facing=max(0.,dot(normal,sun));
      float side=normal.x*.5+.5;
      float floorShade=.52+.48*smoothstep(-1.,28.,p.y);
      float occlusion=.31+.69*smoothstep(.35,.68,noise(vec2((p.z+.64*p.x)*.028,p.y*.009+3.46))+.006*p.y);
      float direct=facing*occlusion*(1.-storm);
      vec3 sunset=vec3(1.47,.844,.472);
      vec3 light=(mix(vec3(.34,.43,.57),vec3(.113,.184,.284),storm)*(.77+.24*normal.y)+sunset*direct)*floorShade;
      vec3 albedo=pigment.rgb;
      float kind=pigment.w;
      vec3 color=light*albedo;
      if(kind>9.5){
        vec3 N=normalize(cross(dFdx(p),dFdy(p)));
        float key=max(0.,dot(N,sun));
        float sky=.65+.35*N.y;
        vec2 face=vec2(p.x+p.z*.67,p.y+.074*p.x);
        float big=noise(face*.122)+.47*noise(face*.41)+.215*noise(face*1.36);
        float fine=noise(face*3.93)+.45*noise(face*11.41);
        float rim=1.-abs(dot(N,eye));
        if(kind<10.5){
          float layers=sin(p.y*2.7+1.5*big+.34*p.z+.088*p.x);
          float lines=.372+.39*big+.143*sky+.193*fine-.175*smoothstep(.72,1.,layers);
          float cleft=abs(noise(vec2(face.x*.36,face.y*.113)+.26*big)-.47);
          lines*=.66+.34*smoothstep(.023,.181,cleft);
          color=albedo*(vec3(.35,.422,.53)*sky+vec3(1.38,1.22,.91)*key)*lines;
          color=mix(color,vec3(.119,.224,.036)*(.51+key)*big,smoothstep(.88,1.17,big+.14*N.y)*smoothstep(8.,24.,p.y));
          color*=.47+.53*smoothstep(.18,1.45,p.y+.6*fine);
        }else if(kind<11.5){
          float spires=noise(face*vec2(.31,.031)+.081*big)+.46*noise(face*vec2(1.17,.091));
          float fissure=pow(1.-abs(2.*noise(face*.166+big*.22)-1.),23.);
          vec3 deep=mix(vec3(.006,.048,.161),vec3(.019,.476,.657),smoothstep(.42,1.32,spires));
          vec3 frost=mix(vec3(.121,.391,.61),vec3(.638,.771,1.16),.36*big+.35*fine);
          color=mix(deep,frost,smoothstep(.48,.91,N.y+.12*big));
          color*=.51+.7*key+.13*big;
          color+=vec3(.029,.491,.691)*(.5+.52*spires)*exp(-.51*abs(p.y-1.6));
          color+=vec3(.32,.54,.97)*(.27*fissure+.39*rim*rim);
          color+=pow(max(0.,dot(reflect(-eye,N),sun)),47.)*vec3(.85,1.13,1.4);
        }else if(kind<12.5)color=albedo*(.46+.33*fine+.47*big)*(.67+key);
        else{
          float bands=1.-.23*(1.-smoothstep(.0,.13,fract(p.y*.261+.091*big)))*step(.18,p.y);
          color=albedo*(vec3(.34,.463,.611)*sky+vec3(1.44,1.16,.85)*key)*(.74+.19*big+.105*fine)*(.43+.57*smoothstep(0.,9.,p.y));
          color*=mix(bands,1.,smoothstep(.0,.39,abs(N.y)));
        }
      }else if(kind<.5){
        float stains=.63+.28*noise(tex*vec2(1.51,.41))+.18*noise(tex*11.37);
        color*=stains;
        color+=.13*pow(max(0.,dot(R,sun)),24.)*occlusion*sunset;
      }else if(kind<1.5){
        vec2 panel=tex/vec2(2.58,3.54);
        float building=hash(floor(vec2(pigment.r*500.,pigment.g*561.)));
        vec2 cell=floor(panel);
        vec2 f=fract(panel);
        float id=hash(cell+floor(234.*building));
        float group=hash(vec2(floor(cell.x*.28),cell.y+building));
        float aa=clamp(fwidth(panel.x)+fwidth(panel.y),.008,.46);
        float bar=min(f.x,1.-f.x);
        float pane=smoothstep(.026-aa*.25,.026+aa*.65,bar)*smoothstep(.096,.096+aa,f.y);
        float blind=smoothstep(.75,.79,f.y+.13*id);
        float shine=pow(max(0.,dot(normalize(R+vec3((id-.5)*.084,0.,0.)),sun)),133.);
        vec3 sky=mix(vec3(.029,.053,.085),vec3(.51,.68,.88),.51+.46*R.y);
        sky*=.27+.79*noise(vec2(R.x+R.z,R.y)*8.26);
        sky+=sunset*shine*2.7*(1.-storm);
        vec3 room=vec3(.97,.54,.212)*step(.71+.16*(1.-storm),group*.63+.37*id);
        room+=vec3(.44,.77,1.)*step(.91,group*.2+id*.8);
        float shade=step(mod(f.x*5.,1.),.86);
        room*=mix(.45,1.3,blind)*(.64+.36*shade)*(.44+storm*2.22);
        vec3 paneColor=sky*(.087+albedo*.69)*(.6+.58*id)*floorShade*(1.-storm*.77)+room;
        paneColor+=albedo*light*blind*.19;
        color=mix(light*albedo*(.6+.5*building),paneColor,pane);
        color*=.736+.264*smoothstep(.076,.128,f.y+aa);
        color+=light*.17*(1.-smoothstep(.012,.039+aa,abs(f.y-.131)));
      }else if(kind<2.5){
        color=albedo*(2.3+1.84*storm);
      }else if(kind<3.5){
        float index=floor(255.*sqrt(albedo.b)+.5);
        vec2 uv=vec2(tex.x,1.-(index+1.-tex.y)/12.);
        color=texture2D(signs,uv).rgb*(1.55+storm*1.5);
      }else if(kind<4.5){
        color*=.52+.42*noise(tex*4.);
        color+=vec3(.013,.029,.052);
        color+=.022*noise(tex*66.);
        float crack=1.-smoothstep(.012,.065,abs(fract(tex.x*.194)-.5));
        color*=1.-.39*crack;
        color+=vec3(.008,.11,.14)*exp(-abs(p.y-1.7)*3.);
        color*=.46+.54*smoothstep(-.03,.96,p.y+.13*noise(p.xz));
      }else if(kind<5.5){
        float cell=mod(floor(tex.x*2.)+floor(tex.y*2.),2.);
        color=mix(vec3(.013),vec3(.88),cell);
       }else if(kind>7.5){
        float cell=mod(floor(tex.x)+floor(tex.y),2.);
        color=kind>8.5 ? albedo*(2.45+.84*sin(t*9.-p.y*.35)) : mix(vec3(.006,.009,.017),vec3(1.47),cell);
      }else{
        float d=fract(tex.y*.235+abs(tex.x-5.32)*.153-t*1.52);
        float edge=min(tex.x,10.64-tex.x);
        float seam=smoothstep(.04,.08,fract(tex.y*.83));
        color=light*albedo+vec3(.012,.029,.045)*seam;
        if(edge<.4) color=mix(vec3(.026),vec3(.42,.27,.12),step(.51,fract((tex.y+edge)*.87)));
        else if(d<.36) color=(kind>6.5?vec3(4.2,1.09,.009):vec3(.021,1.12,1.84))*(.92+.08*seam);
        else if(d>.86&&d<.934)color=kind>6.5?vec3(2.42,.258,.002):vec3(.02,.53,.74);
      }
      if(kind<5.5)color*=.41+.59*smoothstep(-.06,.64,p.y);
      gl_FragColor=vec4(fog(color,p),1.);
    }`,
  });
  return { material, signs };
}

function tower(
  g: Batch,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rand: () => number,
  near: boolean,
) {
  const tone = [0x566879, 0x69717a, 0x3c5664, 0x3e4a5b, 0x666d77, 0x788594, 0x354956, 0x738794][
    Math.floor(rand() * 8)
  ];
  const trim = rand() < 0.48 ? 0xc0bcb2 : 0x394857;
  const edge = x - Math.sign(x) * w * 0.5;
  const levels = rand() < 0.21 ? 3 : 1;
  for (let i = 0; i < levels; i++) {
    const k = 1 - i * 0.17;
    g.box(x, ((i + 0.5) * h) / levels, z, w * k, h / levels, d * k, tone, glass);
    g.box(x, ((i + 1) * h) / levels, z, w * k + 0.84, 1.16, d * k + 0.83, trim);
    if (near) {
      for (const s of sides) {
        for (const v of sides)
          g.box(
            x + s * w * k * 0.49,
            ((i + 0.5) * h) / levels,
            z + v * d * k * 0.49,
            1.05,
            h / levels,
            1.05,
            trim,
          );
      }
    }
  }
  g.box(x, h + 1.7, z, w * 0.55, 3.482, d * 0.5, gunmetal);
  if (rand() < 0.74) {
    const a = 3 + rand() * 19;
    g.box(x, h + a * 0.5, z, 0.425, a, 0.433, black);
    g.box(x, h + a, z, 0.63, 0.89, 0.652, 0xff320c, lamp);
  }
  if (!near) return;
  if (levels === 1) {
    const mode = rand();
    if (mode < 0.45) {
      for (let y = 4; y < h - 2; y += 7.08) g.box(x, y, z, w + 0.96, 0.48, d + 0.91, trim);
    } else {
      for (let j = 0; j <= 5; j++) {
        g.box(x + w * (j / 5 - 0.5), h * 0.5, z + d * 0.5, 0.34, h, 0.712, trim);
        g.box(edge, h * 0.5, z + d * (j / 5 - 0.5), 0.598, h, 0.51, trim);
      }
    }
    if (mode > 0.72) {
      for (let y = 3; y < h - 15; y += 14) {
        const dir = y % 28 < 14 ? 1 : -1;
        g.beam([edge, y, z + dir * d * 0.5], [edge, y + 14, z - dir * d * 0.5], 1.22, 1.13, cream);
      }
    }
    if (rand() < 0.72) g.box(edge, h * 0.5, z + d * 0.491, 0.55, h, 0.56, rand() < 0.5 ? ice : brass, lamp);
  }
  if (rand() < 0.76) {
    const y = 11 + rand() * 8;
    g.box(edge, y, z, 1.143, d * 0.282, d + 0.23, black);
    g.board(edge - Math.sign(x) * 0.68, y, z, d - 0.47, d * 0.25, Math.floor(rand() * 11), Math.sign(x));
  }
  if (rand() < 0.33) g.board(x, h * 0.6, z + d * 0.5 + 0.18, w * 0.93, w * 0.23, Math.floor(rand() * 10));
}

function bridge(g: Batch, s: number, big = false) {
  g.bank(s);
  const height = big ? 24 : 13;
  g.box(0, height, 0, 220, 1.88, 12, gunmetal);
  for (const z of [-5.98, 5.98]) {
    g.box(0, height - 0.92, z, 218, 0.56, 0.47, cream);
    g.box(0, height + 0.77, z, 215, 0.19, 0.31, 0xbbefff, lamp);
    for (let j = -10; j < 10; j++) {
      const x = j * 8;
      g.beam([x, height - 1, z], [x + 4, height + 2.52, z], 0.41, 0.4, black);
      g.beam([x + 4, height + 2.52, z], [x + 8, height - 1, z], 0.41, 0.4, black);
    }
    g.box(0, height + 2.6, z, 215, 0.45, 0.5, big ? red : black);
    for (let x = -70; x <= 70; x += 8) g.box(x, height + 2.95, z, 0.27, 0.39, 0.27, brass, lamp);
  }
  for (const x of [-21, 21]) {
    g.box(x, height * 0.5, 0, 3.24, height, 10, 0x838388);
    g.box(x, height - 2.9, 0, 5.24, 2.1, 11, 0x696970);
    g.box(x, 1, 0, 4.4, 2.2, 12, brass);
    if (!big) continue;
    g.box(x, 39, 0, 4.36, 78, 6.9, red);
    for (const z of [-3.6, 3.6]) {
      for (const dx of [-1.6, 1.6]) g.box(x + dx, 39, z, 0.27, 78, 0.4, 0xf26c32);
      for (let j = 0; j < 7; j++) {
        g.box(x, 29 + j * 7.2, z, 4.48, 0.61, 0.41, gunmetal);
      }
      for (const dir of [-1, 1]) {
        const end = x + dir * 11.74;
        for (let j = 1; j <= 7; j++) {
          g.beam([x, 47 + j * 4, z], [end + dir * 1.1 * j, height + 2, z], 0.152, 0.164, 0xcacdd3);
        }
      }
    }
    g.box(x, 78.36, 0, 1.9, 0.56, 2, 0xff3212, lamp);
  }
  if (big) {
    g.box(0, 67, 0, 44, 2.8, 4, red);
    g.box(0, 43, 0, 42, 1.8, 4, red);
  }
  g.box(0, height + 0.85, 6.21, 28, 5.76, 0.47, black);
  g.board(0, height + 0.85, 6.5, 27.7, 5.46, big ? 0 : 10);
  for (let x = -15; x <= 16; x += 5) {
    g.box(x, height - 1.09, 2.14, 2, 0.19, 0.38, ice, lamp);
    g.box(x, height - 1.09, -2.14, 2, 0.19, 0.38, ice, lamp);
  }
}

function crane(g: Batch, x: number, z: number) {
  const dir = -Math.sign(x);
  for (const s of sides) {
    g.beam([x + 3 * s, 0, z], [x + s, 31, z], 0.6, 0.6, brass);
    g.beam([x + s, 30, z], [x, 38, z], 0.52, 0.62, brass);
  }
  for (let i = 0; i < 10; i++) {
    const a = i / 10;
    g.beam(
      [x + (3 - 2 * a) * (i % 2 ? 1 : -1), i * 3, z],
      [x - (2.8 - 2 * a) * (i % 2 ? 1 : -1), i * 3 + 3, z],
      0.28,
      0.28,
      brass,
    );
  }
  for (let j = 0; j < 2; j++) g.box(x + dir * 5, 30 + j * 1.5, z, 37, 0.39, 1.33, brass);
  g.box(x - dir * 10, 30, z, 4, 3.42, 3.4, gunmetal);
  g.box(x + dir * 2, 28.6, z, 3.8, 2.26, 3.8, cream);
  g.box(x + dir * 2, 28.96, z, 3.98, 0.96, 3.94, black);
  for (const dx of [-10, 10, 22]) g.beam([x, 38, z], [x + dx * dir, 31.5, z], 0.084, 0.084, black);
  g.box(x + dir * 17, 25, z, 0.067, 11, 0.067, black);
  g.box(x + dir * 17, 19, z, 0.6, 0.81, 0.62, brass);
}
function commuter(material: T.Material) {
  const g = new Batch();
  for (let car = -3; car <= 3; car++) {
    const x = car * 16.85;
    g.box(x, 0, 0, 16.57, 3.54, 3.44, 0xf2f1e7);
    g.box(x, 1.94, 0, 12.4, 0.48, 2.38, gunmetal);
    g.box(x, -1.23, 0, 16.72, 0.34, 3.54, red);
    g.box(x, 0.18, 0, 16.61, 1.58, 3.51, black);
    for (let i = -5; i <= 5; i++) {
      const d = i * 1.41;
      g.box(x + d, 0.19, 1.77, 1.16, 1.17, 0.109, i % 2 ? 0xa4dbff : 0xffe6ab, lamp);
      if (Math.abs(i) === 4) g.box(x + d, -0.59, 1.7, 1.42, 2.24, 0.146, gunmetal);
    }
    for (const dir of [-1, 1]) g.box(x + dir * 6, -1.86, 0, 2.11, 0.8, 2.93, black);
  }
  return g.mesh(material);
}

export function district(uniforms: Record<string, T.IUniform>, track = 0) {
  const { obstacles, jumps, charges } = courses[track];
  const { material, signs } = cityPaint(uniforms);
  const chunks: { s: number; mesh: T.Mesh }[] = [];
  const rand = hash(230405);
  for (let start = -80; start < LAP - 80; start += 160) {
    const g = new Batch();
    if (track === 0) {
      for (const s of sides) {
        for (let j = 0; j < 3; j++) {
          const d = start + j * 53;
          g.align(river(d), 0, -d);
          const wharf = d < 270 || d > 2650 || (d > 600 && d < 805);
          const farX = (wharf ? 103 : 61) + rand() * 46;
          tower(g, s * farX, 0, 22 + rand() * 28, 58 + rand() * 170, 36 + rand() * 24, rand, false);
          tower(g, s * (farX + 56), -9, 38 + rand() * 41, 130 + rand() * 219, 36 + rand() * 36, rand, false);
          if (wharf) {
            tower(g, 61 * s, 0, 25, 11 + rand() * 32, 48, rand, true);
            if (rand() < 0.42) crane(g, 51 * s, 18);
          } else tower(g, s * (44 + rand() * 5.4), 0, 26, 38 + rand() * 102, 34 + rand() * 13, rand, true);
        }
        for (let j = 0; j < 8; j++) {
          const d = start + j * 20;
          g.bank(d);
          g.box(s * 24.6, 1.16, 0, 8.52, 3.24, 24.5, 0x555961, road);
          g.box(s * 20.17, 2.8, 0, 0.59, 0.22, 22.26, cream);
          g.box(s * 20.78, 3.84, 0, 0.088, 0.085, 22.94, cream);
          g.box(s * 20.78, 3.38, 0, 0.079, 0.081, 22.94, gunmetal);
          for (let k = 0; k < 6; k++) g.box(s * 20.78, 3.27, 3.6 * k - 9, 0.131, 1.13, 0.124, gunmetal);
          if (j % 2) {
            const hue = Math.floor(d / 20) % 3 === 0 ? red : gunmetal;
            g.box(s * 25.01, 4.35, 0, 3.71, 2.97, 11.91, hue);
            for (let k = 0; k < 11; k++) g.box(s * 23.14, 4.31, k - 5, 0.15, 2.91, 0.176, hue);
            g.box(s * 22.98, 4.43, 3.88, 0.16, 1.34, 0.86, cream);
            g.box(s * 23.14, 5.81, 0, 0.29, 0.17, 12, black);
          }
          g.box(s * 20.12, 1.7, 0, 0.834, 0.137, 22.3, j % 3 === 0 ? 0xff681f : ice, lamp);
          for (let k = 0; k < 4; k++) g.box(s * 19.97, 0.65, k * 5 - 7.5, 0.49, 1.56, 1.21, black);
          if (j % 2 === 0) {
            g.box(s * 20.768, 6.378, 0, 0.153, 7.44, 0.15, gunmetal);
            g.beam([s * 20.768, 10, 0], [s * 18.2, 10.48, 0], 0.176, 0.18, gunmetal);
            g.box(s * 18.13, 10.44, 0, 1.31, 0.123, 0.87, 0xffb05a, lamp);
            g.box(s * 20.96, 4.11, 4, 0.34, 2.33, 11.38, black);
            g.board(s * 20.74, 4.11, 4, 11.26, 2.18, Math.floor(rand() * 11), s);
          }
          if (d > 1320 && d < 1650) {
            g.box(s * 18.91, 7, 0, 0.88, 14, 1.61, gunmetal);
            g.box(s * 18.34, 6.8, 0, 0.26, 12, 0.46, j % 2 ? ice : 0xff385a, lamp);
            g.box(s * 10.1, 13.8, 0, 21.5, 1.3, 22.9, 0x222836);
            g.box(s * 10.1, 12.87, 0, 20.8, 0.29, 1.87, black);
            g.box(s * 10.1, 12.61, 0.12, 18.3, 0.24, 0.43, j % 2 ? ice : 0xff6642, lamp);
          }
        }
      }
      for (const s of [117, 557, 967, 1210, 1715, 2140, 2630, 2964]) {
        if (s >= start && s < start + 160) bridge(g, s, [117, 967, 2630].includes(s));
      }
    } else if (track >= 3) islands(g, start, track, rand);
    else coastline(g, start, track, rand);
    for (const pad of [...charges, ...jumps]) {
      if (pad.s < start || pad.s >= start + 160) continue;
      g.bank(pad.s, track);
      const x = pad.x;
      const jump = jumps.includes(pad);
      const h = jump ? 2.77 : 0.23,
        d = jump ? 19 : 14;
      g.quad(
        [x - 5.32, 0.08, d],
        [x + 5.32, 0.08, d],
        [x + 5.32, h, 0],
        [x - 5.32, h, 0],
        black,
        jump ? arrows : 7,
      );
      for (const sign of sides) {
        const edge = x + sign * 5.32;
        g.beam([edge, 0.08, d], [edge, h, 0], 0.37, 0.154, jump ? ice : 0xff9211, lamp);
        g.box(edge, h + 1.74, 0, 0.234, 3.87, 0.29, black);
        g.box(edge, h + 1.86, 0.178, 0.174, 3.34, 0.073, jump ? ice : 0xff9211, lamp);
        if (!jump) {
          for (let j = 0; j < 3; j++) {
            const y = 1.09 + j * 1.35;
            g.beam([edge - 0.66, y, 0], [edge, y + 0.56, 0], 0.224, 0.246, 0xff9a0a, 9);
            g.beam([edge + 0.66, y, 0], [edge, y + 0.56, 0], 0.224, 0.246, 0xff9a0a, 9);
          }
        }
        if (jump) g.quad([edge, -0.12, d], [edge, -0.12, 0], [edge, h, 0], [edge, 0.08, d], 0x383633);
      }
    }
    chunks.push({ s: start + 80, mesh: g.mesh(material) });
  }
  const blocks = obstacles
    .filter((p) => p.s < LAP)
    .map(({ s, x }) => {
      const g = new Batch();
      g.bank(s, track);
      for (let j = -1; j <= 1; j++) {
        g.box(x + j * 1.7, 0.67, 0, 1.68, 1.41, 1.8, brass);
        g.box(x + j * 1.7, 0.87, 0.94, 1.67, 0.63, 0.143, cream, checker);
        g.box(x + j * 1.7, 1.5, 0, 0.41, 0.26, 0.38, brass, lamp);
      }
      return { s, mesh: g.mesh(material) };
    });
  if (track !== 0) {
    const aerostats =
      track === 1
        ? [117, 161, 482, 706, 1128, 1278, 1521, 1990, 2467, 2720, 3025].map((s, i) => {
            const g = new Batch();
            balloon(g, [0xf94718, 0x0878ed, 0xffbb27][i % 3]);
            const mesh = g.mesh(material);
            chunks.push({ s, mesh });
            return { s, mesh };
          })
        : [];
    function animate(position: number, t: number) {
      for (const [i, { mesh, s }] of aerostats.entries()) {
        const offset = Math.round((position - s) / LAP) * LAP;
        mesh.visible = Math.abs(s + offset - position) < 680;
        mesh.position.set(
          river(s, track) + (i % 2 ? 13 : -13) + Math.sin(t * 0.154 + i) * 9,
          25 + 10 * (i % 3) + 3 * Math.sin(t * 0.23 + i),
          -s - offset,
        );
        mesh.rotation.set(0.053 * Math.sin(t * 0.235 + i), t * 0.084 + i, 0.094 * Math.cos(t * 0.393 + i));
      }
    }
    return { material, signs, chunks, blocks, animate };
  }
  const express = commuter(material);
  const trains = [117, 557, 967, 1210, 1715, 2140, 2630, 2964].map((s, i) => {
    const mesh = i ? express.clone() : express;
    const high = [117, 967, 2630].includes(s);
    mesh.rotation.y = yaw(s);
    mesh.position.y = high ? 28.35 : 17.35;
    chunks.push({ s, mesh });
    return { s, mesh };
  });
  function animate(position: number, t: number) {
    for (const [i, { s, mesh }] of trains.entries()) {
      // The leading carriage crosses before each pass. In the paddock,
      // ordinary timed service continues on the first viaduct.
      const local = position - Math.round((position - s) / LAP) * LAP;
      const offset = position > 0 ? (local - s + 52) * 0.64 : ((t * 25.4) % 420) - 160;
      const delta = (i % 2 ? -1 : 1) * offset;
      mesh.visible = Math.abs(delta) < 154 && Math.abs(local - s) < 330;
      mesh.position.x = river(s) + Math.cos(mesh.rotation.y) * delta;
      mesh.position.z = -s - (position - local) - Math.sin(mesh.rotation.y) * delta;
    }
  }
  return { material, signs, chunks, blocks, animate };
}
