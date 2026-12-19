import * as T from 'three';
import {
  W,
  H,
  air,
  lake,
  unknown,
  seal,
  gold,
  iron,
  basalt,
  heart,
  copper,
  coal,
  diamond,
  hues,
  cell,
  random,
  type Mine,
} from './mine';
import quarry from '../art/quarry_wall_02_diff_1k.webp';
import normal from '../art/quarry_wall_02_nor_gl_1k.webp';
import dark from '../art/dark_rock_diff_1k.webp';
import wet from '../art/dark_rock_nor_gl_1k.webp';
const loader = new T.TextureLoader();
const texture = (path: string, color = false) => {
  const t = loader.load(path);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  if (color) t.colorSpace = T.SRGBColorSpace;
  return t;
};
const vertexShader = `
varying vec3 vP,vN,vTint;
void main(){
 vP=position;vN=normal;vTint=color;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader = `
varying vec3 vP,vN,vTint;
uniform sampler2D rock,norm,wet,wall;
uniform vec3 lamp;
uniform vec2 beam;
uniform float time;
void main(){
 vec3 n=normalize(vN);
 vec3 tc=vP*.198;
 vec3 blend=pow(abs(n),vec3(3.));
 blend/=max(.0001,dot(blend,vec3(1.)));
 vec2 p=tc.xy+vec2(.13*tc.y,.11*tc.x);
 vec2 q=mat2(1.17,-.43,.57,1.12)*tc.xy;
 vec2 x=tc.zy*vec2(1.3,1.),y=tc.xz*vec2(1.,1.35);
 float depth=smoothstep(-.86,.03,vP.z);
 vec3 a=texture2D(rock,p).rgb*blend.z+texture2D(rock,x).rgb*blend.x+texture2D(rock,y).rgb*blend.y;
 vec3 b=texture2D(wall,q).rgb*blend.z+texture2D(wall,x).rgb*blend.x+texture2D(wall,y).rgb*blend.y;
 float mixRock=.11+depth*.45;
 vec3 albedo=mix(b,a,mixRock)*vTint;
 vec3 nm=mix(texture2D(wet,q).rgb,texture2D(norm,p).rgb,mixRock)*2.-1.;
 vec3 nx=texture2D(norm,x).rgb*2.-1.;
 vec3 ny=texture2D(norm,y).rgb*2.-1.;
 n=normalize(n+vec3(nm.xy,0.)*blend.z*.87+vec3(0.,nx.yx)*blend.x+vec3(ny.x,0.,ny.y)*blend.y);
 vec3 eye=normalize(cameraPosition-vP);
 vec3 delta=lamp-vP;
 float dist=length(delta);
 vec3 l=normalize(delta);
 float cone=smoothstep(.72,.975,dot(beam,-normalize(delta.xy)));
 float attenuation=(1.1+cone*3.1)/(1.+.62*dist*dist);
 vec3 sun=normalize(vec3(-.72,.87,.49));
 float below=smoothstep(-4.2,-1.3,vP.y);
 float sky=max(dot(n,sun),0.);
 float pocket=pow(max(0.,dot(n,normalize(vec3(.48,.23,.7)))),3.);
 vec3 k=vec3(.26,.39,.62)*(.72+.75*pocket)+vec3(1.62,1.24,.94)*sky*(below+.29);
 k+=vec3(.37,.63,.85)*max(0.,dot(n,vec3(-.43,-.5,.4)));
 vec3 head=vec3(1.,.79,.49)*attenuation;
 vec3 c=albedo*(k+head*(.25+1.6*max(0.,dot(l,n))));
 float shine=pow(max(dot(n,normalize(l+eye)),0.),23.);
 c+=head*shine*(.04+.48*b.r);
 c+=vec3(.32,.44,.53)*pow(max(dot(n,normalize(eye+sun)),0.),17.)*(.03+.42*below);
 c*=.53+.47*depth;
 float ao=1.-.7*exp(-dot(delta.xy,delta.xy)*6.);
 c*=ao;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function terrain(scene: T.Scene) {
  const maps = [texture(quarry, true), texture(normal), texture(dark, true), texture(wet)];
  const material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    vertexColors: true,
    uniforms: {
      rock: { value: maps[0] },
      norm: { value: maps[1] },
      wall: { value: maps[2] },
      wet: { value: maps[3] },
      lamp: { value: new T.Vector3() },
      beam: { value: new T.Vector2() },
      time: { value: 0 },
    },
  });
  const face = new T.Mesh(new T.BufferGeometry(), material);
  face.frustumCulled = false;
  scene.add(face);
  // One continuous world-space waterline. The instance colour encodes the
  // open surface and the left/right contacts with the cut rock.
  const water = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: material.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 world,edges;
        varying vec2 local;
        void main(){
          local=uv;
          edges=instanceColor;
          world=(instanceMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
        }`,
      fragmentShader: `varying vec3 world,edges;
        varying vec2 local;
        uniform sampler2D wet,rock;
        uniform float time;
        uniform vec3 lamp;
        void main(){
          vec2 uv=world.xy;
          vec3 rip=texture2D(wet,uv*vec2(.13,.96)+vec2(time*.03,-time*.09)).rgb-.5;
          float d=distance(lamp.xy,uv);
          float wake=.037*sin(17.*d-4.*time)*exp(-d);
          float h=.74+.032*sin(uv.x*4.+time*1.6)+.012*sin(uv.x*12.-time*2.)+wake+.024*rip.x;
          float depth=edges.x>.5?h-local.y:1.;
          if(depth<0.)discard;
          float wall=min(edges.y>.5?local.x:1.,edges.z>.5?1.-local.x:1.);
          float edge=1.-smoothstep(.0,.08,wall+rip.x*.045);
          float spec=pow(max(0.,1.-abs(uv.x-lamp.x+.49*rip.x)*.91),4.)*exp(-abs(lamp.y-uv.y));
          vec3 echo=texture2D(rock,vec2(uv.x*.18,uv.y*-.18)+rip.xy*.12).rgb;
          float line=1.-smoothstep(.002,.032,depth);
          vec3 c=vec3(.007,.091,.13)+echo*vec3(.22,.62,.86);
          c+=vec3(.041,.44,.55)*exp(-depth*5.);
          c+=vec3(1.,.72,.34)*spec*(.46+rip.y)*1.57;
          c+=vec3(.52,.9,1.)*(line+.24*edge)*(.68+rip.x);
          float shine=pow(max(0.,sin(uv.y*94.+rip.x*19.+time*3.)),14.);
          c+=shine*(.066+.29*spec);
          gl_FragColor=vec4(c,(.56+line*.35)*(1.-.52*exp(-d*d*4.)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
    1400,
  );
  // Compile with instanceColor even if the opening view has no water.
  water.setColorAt(0, new T.Color());
  water.frustumCulled = false;
  scene.add(water);
  const gems = new Map<number, T.InstancedMesh>();
  const dummy = new T.Object3D();
  const palettes: Record<number, string[]> = {
    [coal]: ['#313844', '#797f8e'],
    [iron]: ['#c05227', '#f99858'],
    [copper]: ['#248b76', '#6ad9b0'],
    [gold]: ['#ee9513', '#ffda50'],
    [diamond]: ['#1dadda', '#a1faff'],
    [heart]: ['#c04cff', '#efd9ff'],
    [seal]: ['#59456b', '#886ca5'],
  };
  for (const t of [coal, iron, copper, gold, diamond, heart, seal, 12, 13, 14]) {
    const mat = new T.MeshStandardMaterial({
      metalness: t >= diamond ? 0.28 : t === gold ? 0.86 : 0.66,
      roughness: t >= diamond ? 0.13 : t === gold ? 0.24 : 0.43,
      emissive: hues[t],
      emissiveIntensity: t >= diamond && t !== seal ? 0.36 : t === gold ? 0.123 : 0.082,
    });
    const shape =
      t >= diamond && t !== seal
        ? new T.CylinderGeometry(0.008, 0.113, 0.52, 6)
        : new T.IcosahedronGeometry(0.148, 1);
    if (shape.type === 'IcosahedronGeometry') {
      const p = shape.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const v = new T.Vector3().fromBufferAttribute(p, k);
        v.multiplyScalar(
          0.85 + 0.25 * Math.sin(v.x * 34 + v.y * 58 + v.z * 42) + 0.13 * Math.cos(v.z * 63 + v.x * 13),
        );
        p.setXYZ(k, v.x, v.y, v.z);
      }
      shape.computeVertexNormals();
    }
    // The seams share the wall's coordinates, with iron staining in the
    // recesses. Keep the exposed faces reflective under the moving lamp.
    if (t < diamond) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'varying vec3 veinPos;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
        veinPos=(instanceMatrix*vec4(position,1.)).xyz;`,
          );
        shader.fragmentShader =
          'varying vec3 veinPos;\n' +
          shader.fragmentShader
            .replace(
              '#include <color_fragment>',
              `#include <color_fragment>
        vec2 st=veinPos.xy+veinPos.z*vec2(.21,.72);
        float quartz=texture2D(bumpMap,st*.92).r;
        float dust=texture2D(bumpMap,st*.25).g;
        float crust=smoothstep(.026,.191,quartz*.72+dust*.28);
        diffuseColor.rgb *= (.53+crust*1.66)*smoothstep(-.12,.15,veinPos.z);
        diffuseColor.rgb=mix(vec3(.105,.066,.044),diffuseColor.rgb,.83+.17*crust);`,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
        roughnessFactor+=.36*(1.-crust);`,
            );
      };
    }
    mat.envMapIntensity = t === gold ? 1.88 : 1.03;
    mat.bumpMap = maps[0];
    mat.bumpScale = 0.021;
    const obj = new T.InstancedMesh(shape, mat, 3400);
    obj.frustumCulled = false;
    scene.add(obj);
    gems.set(t, obj);
  }
  let cache = '';
  function draw(
    m: Mine,
    x: number,
    y: number,
    wide: number,
    high: number,
    dx: number,
    dy: number,
    clock: number,
    lx: number,
    ly: number,
  ) {
    material.uniforms.lamp.value.set(lx + dx * 0.44, -ly + dy * 0.44, 0.65);
    material.uniforms.beam.value.set(dx, dy);
    material.uniforms.time.value = clock;
    const left = Math.max(-1, Math.floor(x / 3) * 3 - Math.ceil(wide * 0.65) - 2),
      right = Math.min(W, left + Math.ceil(wide * 1.3) + 8);
    const top = Math.max(2, Math.floor(y / 3) * 3 - Math.ceil(high * 0.64) - 2),
      bottom = Math.min(H, Math.max(4, top + Math.ceil(high * 1.28) + 8));
    let key = [left, right, top, bottom].join('/');
    for (let j = top; j < bottom; j++)
      for (let i = left; i < right; i++) {
        const a = cell(i, j);
        key += String.fromCharCode(65 + (m.tiles[a] ?? 0) + 16 * (m.loose[a]?.at(-1) ?? 0));
      }
    if (cache === key) return;
    cache = key;
    const V = 7,
      cols = (right - left) * V,
      rows = (bottom - top) * V;
    const geom = new T.PlaneGeometry(right - left, bottom - top, cols, rows);
    const positions = geom.attributes.position,
      colors = new Float32Array(positions.count * 3);
    const hash = (a: number, b: number) => {
      let n = Math.imul(a, 1597334677) ^ Math.imul(b, 3812015801);
      n = Math.imul(n ^ (n >>> 16), 2246822507);
      return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
    };
    function empty(i: number, j: number) {
      const t = m.tiles[cell(i, j)];
      return t === air || t === lake || j < 2;
    }
    for (let k = 0; k < positions.count; k++) {
      const ix = (k % (cols + 1)) + left * V,
        iy = Math.floor(k / (cols + 1)) + top * V;
      const a = hash(ix, iy),
        b = hash(iy, ix + 58),
        u = ix / V - 0.5 + (a - 0.5) * 0.084,
        v = iy / V - 0.5 + (b - 0.5) * 0.084;
      const cx = Math.round(u),
        cy = Math.round(v);
      const inside = empty(cx, cy);
      let d = 0.5;
      for (let j = cy - 1; j <= cy + 1; j++)
        for (let i = cx - 1; i <= cx + 1; i++) {
          if (empty(i, j) !== inside)
            d = Math.min(
              d,
              Math.hypot(Math.max(0, Math.abs(i - u) - 0.5), Math.max(0, Math.abs(j - v) - 0.5)),
            );
        }
      const t = m.tiles[cell(cx, cy)],
        side = Math.max(0, Math.min(1, 0.5 + (inside ? -1 : 1) * d * 2.9));
      const depth = side * side * (3 - 2 * side);
      const z =
        -0.87 +
        depth * 1.08 +
        (a - 0.5) * 0.109 +
        0.04 * Math.sin(v * 5.2 + u * 1.8) +
        0.065 * Math.cos(v * 1.9 - u * 2.5);
      positions.setXYZ(k, u, -(v < 1.53 ? 1.52 + (b - 0.5) * 0.043 : v), z);
      const shade =
        (gems.has(t) ? 0.54 + 0.52 * d : 1) *
        (t === unknown ? 0.11 : t === basalt ? 0.52 : t === seal ? 0.32 : 1) *
        (0.86 + 0.24 * b);
      colors.set(
        [
          shade * (t === basalt ? 0.69 : 0.85),
          shade * (t === basalt ? 0.83 : 0.94),
          shade * (t === basalt ? 1.23 : 1.08),
        ],
        k * 3,
      );
    }
    geom.setAttribute('color', new T.BufferAttribute(colors, 3));
    geom.computeVertexNormals();
    face.geometry.dispose();
    face.geometry = geom;
    for (const o of gems.values()) o.count = 0;
    water.count = 0;
    for (let j = Math.max(2, top); j < bottom; j++)
      for (let i = Math.max(0, left); i < right; i++) {
        const a = cell(i, j),
          loose = m.loose[a]?.at(-1),
          t = loose ?? m.tiles[a];
        const obj = gems.get(t);
        if (m.tiles[a] === lake) {
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.position.set(i, -j, 0.52);
          water.setColorAt(
            water.count,
            new T.Color(
              Number(m.tiles[a - W] !== lake),
              Number(i === 0 || m.tiles[a - 1] !== lake),
              Number(i === W - 1 || m.tiles[a + 1] !== lake),
            ),
          );
          dummy.updateMatrix();
          water.setMatrixAt(water.count++, dummy.matrix);
        }
        if (!obj) continue;
        const rand = random((a + 1) * 48271),
          dir = 0.85 * (rand() - 0.5) + 0.28;
        const crystal = t === diamond || t === heart || t >= 12;
        const n = loose ? 6 : crystal ? 9 : t === seal ? 5 : 43;
        for (let k = 0; k < n && obj.count < 3400; k++) {
          const along = (rand() - 0.5) * (loose ? 0.42 : 0.84),
            scale = 0.28 + rand() * 0.73;
          const grit = k >= 23;
          dummy.position.set(
            i + along,
            -j + along * dir + (rand() - 0.5) * (grit ? 0.45 : 0.25) - (loose ? 0.23 : 0),
            loose ? 0.27 : 0.193 + (rand() - 0.5) * 0.142,
          );
          dummy.rotation.set(
            crystal ? 0.42 + rand() * 0.5 : rand() * 3,
            rand() * 3,
            crystal ? -along * 1.56 : rand() * 3,
          );
          dummy.scale.setScalar(scale * (loose ? 0.7 : grit ? 0.41 : 1));
          dummy.scale.y *= t >= 12 ? 1.58 : crystal ? 1.17 : 0.66;
          dummy.updateMatrix();
          obj.setMatrixAt(obj.count, dummy.matrix);
          obj.setColorAt(
            obj.count,
            new T.Color((palettes[t] ?? ['#ff2556', '#fff0e8'])[Number(rand() > 0.54)]).multiplyScalar(
              rand() * 0.7 + 0.72,
            ),
          );
          obj.count++;
        }
      }
    water.instanceMatrix.needsUpdate = true;
    if (water.instanceColor) water.instanceColor.needsUpdate = true;
    for (const o of gems.values()) {
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
  }
  return {
    draw,
    dispose() {
      for (const t of maps) t.dispose();
    },
  };
}
