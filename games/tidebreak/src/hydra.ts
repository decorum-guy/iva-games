import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import url from './hydra.glb?url';

// The decals are projected in hull space, below the clearcoat. One atlas
// covers the race numbers, sponsor markings and diagonal trim on all boats.
function livery() {
  const panel = document.createElement('canvas');
  panel.width = 1536;
  panel.height = 1024;
  const c = panel.getContext('2d')!;
  c.textAlign = 'center';
  c.fillStyle = '#10141a';
  c.fillRect(0, 0, 1536, 256);
  for (let i = 0; i < 6; i++) {
    c.font = 'italic 1000 178px Arial, sans-serif';
    c.fillStyle = '#fcfcf5';
    c.fillText(['07', '23', '18', '31', '95', '46'][i], i * 256 + 128, 184, 227);
    c.fillStyle = '#efe548';
    c.fillRect(i * 256 + 32, 207, 192, 11);
  }
  c.fillStyle = '#10141a';
  c.fillRect(0, 256, 1536, 512);
  c.fillStyle = '#faf9f0';
  c.font = 'italic 1000 212px Helvetica Neue, Arial, sans-serif';
  c.fillText('H Y D R A', 755, 462, 1250);
  c.font = 'italic 1000 217px Arial, sans-serif';
  c.fillText('TIDEBREAK', 803, 723, 1360);
  c.font = 'italic 1000 208px Arial, sans-serif';
  c.fillText('RACING   //   IVA', 770, 973, 1492);
  const decal = new T.CanvasTexture(panel);
  decal.colorSpace = T.SRGBColorSpace;
  decal.anisotropy = 8;
  return decal;
}
function stripes(shell: T.MeshStandardMaterial, mark: T.Texture, index: number) {
  shell.onBeforeCompile = (shader) => {
    shader.uniforms.decals = { value: mark };
    shader.uniforms.number = { value: index };
    shader.vertexShader =
      'varying vec3 localHull;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n localHull=position;');
    shader.fragmentShader =
      `
     varying vec3 localHull;
     uniform sampler2D decals;
     uniform float number;
     void vinyl(inout vec3 paint,vec2 coord,float row){
       vec2 p=coord+.5;
       vec2 lookup=row==0.?vec2((p.x+number)/6.,1.-(1.-p.y)*.25):vec2(p.x,1.-(row+1.-p.y)*.25);
       vec4 print=texture2D(decals,lookup);
       if(all(lessThan(abs(coord),vec2(.497))))paint=mix(paint,print.rgb,print.a);
     }
   ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     float x=abs(localHull.x),y=localHull.y,z=localHull.z,side=sign(localHull.x);
     vec3 black=vec3(.008,.012,.02),white=vec3(.88,.9,.865);
     float line=z+.63*x-.22*y;
     if(x>1.31&&y<1.1){
       if(abs(line-1.08)<.171||abs(line-2.973)<.173)diffuseColor.rgb=black;
       if(abs(line-1.36)<.047||abs(line-3.261)<.056)diffuseColor.rgb=white;
       if(x>1.965&&z<.1)vinyl(diffuseColor.rgb,vec2(-side*(z+1.14)/1.69,(y-.551)/.235),1.);
       if(y>.71)vinyl(diffuseColor.rgb,vec2((localHull.x-side*1.704)/.655,(.935-z)/.896),0.);
       if(y>.78)vinyl(diffuseColor.rgb,vec2((localHull.x-side*1.708)/.669,(1.589-z)/.185),3.);
     }
     if(x>2.276&&y>.68){
       float edge=z-y*.77;
       diffuseColor.rgb=edge>1.64?black:diffuse;
       if(abs(edge-1.538)<.048)diffuseColor.rgb=white;
       vinyl(diffuseColor.rgb,vec2(-side*(z-2.776)/.634,(y-1.032)/.48),0.);
     }
     if(x<1.08&&z< -2.96){
       if(x<.078||abs(x-.18)<.022)diffuseColor.rgb=black;
       vinyl(diffuseColor.rgb,vec2(-localHull.x/.68,(z+3.523)/.822),0.);
     }
     if(y>.738&&x<.547&&z>1.2)vinyl(diffuseColor.rgb,vec2(localHull.x/.503,(2.038-z)/.251),1.);
   `,
      );
  };
}
export async function fleet() {
  const gltf = await new GLTFLoader().loadAsync(url);
  const original = gltf.scene;
  const mats = new Map<string, T.MeshStandardMaterial>();
  original.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const m = o.material as T.MeshStandardMaterial;
    o.castShadow = true;
    o.receiveShadow = true;
    m.side = T.DoubleSide;
    if (m.name === 'rosso' || m.name === 'glass' || m.name === 'ceramic') {
      m.roughness = m.name === 'glass' ? 0.075 : 0.21;
      const p = new T.MeshPhysicalMaterial();
      T.MeshStandardMaterial.prototype.copy.call(p, m);
      p.clearcoat = 1;
      p.clearcoatRoughness = 0.094;
      p.envMapIntensity = 1.38;
      o.material = p;
    }
    if (['ice', 'amber', 'stop'].includes(m.name)) {
      m.emissive.setHex({ ice: 0x50caff, amber: 0xff9f21, stop: 0xff1207 }[m.name as 'ice']);
      m.emissiveIntensity = m.name === 'stop' ? 6 : 4.7;
    }
    mats.set(m.name, o.material);
  });
  const mark = livery();
  const craft = ['#ff3013', '#005cdf', '#f4f4f1', '#f5ae09', '#00ad9a', '#6429dc'].map((color, index) => {
    const ship = original.clone(true);
    const shell = mats.get('rosso')!.clone();
    shell.color.set(color);
    stripes(shell, mark, index);
    ship.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'rosso') o.material = shell;
    });
    const tail = new T.Group();
    ship.add(tail);
    const pulse = { value: 0 },
      time = { value: 0 };
    const flame = new T.ShaderMaterial({
      uniforms: { pulse, time },
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
        varying vec2 tex;
        void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader: `
        varying vec2 tex;
        uniform float time,pulse;
        void main(){
          float strength=pow(max(0.,1.-tex.y),1.87)*(.69+.31*sin(tex.y*38.-time*32.));
          vec3 start=vec3(.01,.14,1.24);
          vec3 end=vec3(.12,.95,1.6);
          gl_FragColor=vec4(mix(start,end,pulse),strength*(.43+.75*pulse)*(.81+.19*cos(tex.x*100.53+time*11.)));
        }`,
    });
    const cone = new T.CylinderGeometry(0.056, 0.319, 1, 18, 1, true);
    cone.translate(0, 0.5, 0);
    cone.rotateX(Math.PI * 0.5);
    for (const s of [-1, 1]) {
      const fire = new T.Mesh(cone, flame);
      fire.position.set(1.71 * s, 0.58, 0);
      tail.add(fire);
    }
    tail.position.z = 3.539;
    return {
      ship,
      shell,
      index,
      update(t: number, boost: number) {
        time.value = t;
        pulse.value = boost;
        tail.scale.z = 0.22 + boost * (3.46 + 0.47 * Math.sin(t * 46));
      },
    };
  });
  return { craft, mats, mark };
}
