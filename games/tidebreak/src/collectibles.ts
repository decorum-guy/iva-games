import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import url from './bonuses.glb?url';
import { powers, type Power } from './powers';
import { ease } from './race';

export const accents: Record<Power, string> = {
  peel: '#ffce32',
  pulse: '#4ae8ff',
  mega: '#ff802f',
  storm: '#b899ff',
  shield: '#4fffc3',
  nova: '#ff64bb',
};

export async function collectibles() {
  const { scene } = await new GLTFLoader().loadAsync(url);
  const materials = new Set<T.MeshStandardMaterial>();
  scene.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) materials.add(o.material);
  });
  for (const mat of materials) {
    // Retain the pigment in shadow on the night courses.
    if (mat.emissive.getHex() === 0) mat.emissive.copy(mat.color).multiplyScalar(0.16);
    mat.envMapIntensity = 0.83;
  }
  function model(key: Power | 'mystery') {
    const source = scene.getObjectByName(key);
    if (!source) throw Error('Missing collectible ' + key);
    return source.clone();
  }
  return model;
}
export type CollectibleFactory = Awaited<ReturnType<typeof collectibles>>;

// The garage uses its existing renderer, HDR target and antialiasing.
// The pedestal and light rig are local to the inspection view.
export function showroom(model: CollectibleFactory, environment: T.Texture) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(29, 1, 0.1, 35);
  scene.environment = environment;
  scene.environmentIntensity = 0.58;
  const items = powers.map((k) => model(k));
  const stage = new T.Group();
  scene.add(stage, ...items);
  const key = new T.DirectionalLight(0xfff0de, 2.52);
  key.position.set(-4, 5, 4);
  const edge = new T.DirectionalLight(0xbdeeff, 3.8);
  edge.position.set(1, 3, -3);
  const fill = new T.DirectionalLight(0xe4f6ff, 1.3);
  fill.position.set(4, 1, 3);
  scene.add(key, fill, edge, new T.HemisphereLight(0xcfdfff, 0x92768f, 1.42));
  const tint = new T.Color(),
    centre = new T.Vector2(),
    extent = new T.Vector2();
  const haze = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { tint: { value: tint }, centre: { value: centre }, extent: { value: extent } },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `varying vec2 p;
      uniform vec3 tint;
      uniform vec2 centre, extent;
      void main(){
        vec2 q=(p-centre)*extent;
        float r=length(q);
        vec3 c=vec3(.006,.014,.032)+vec3(.01,.021,.044)*exp(-r*r);
        c+=tint*(.24*exp(-r*r*5.)+.047*exp(-r*r*.8));
        float a=atan(q.y,q.x);
        float arc=1.-smoothstep(.0008,.003,abs(r-.746));
        float tick=step(.93,fract(a*15.279))*smoothstep(.724,.731,r)*(1.-smoothstep(.743,.748,r));
        c+=tint*(arc*.044+tick*.19);
        vec2 cell=fract(q*21.)-.5;
        c+=vec3(.031,.041,.067)*(1.-smoothstep(.011,.059,length(cell)))*smoothstep(.63,1.15,r);
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  );
  haze.frustumCulled = false;
  haze.renderOrder = -10;
  scene.add(haze);
  const rail = new T.MeshBasicMaterial({ color: 0xffffff });
  const rim = new T.MeshStandardMaterial({ color: 0x1a3248, roughness: 0.36, metalness: 0.68 });
  const pad = new T.MeshStandardMaterial({ color: 0x122338, roughness: 0.52, metalness: 0.49 });
  function slab(top: number, bottom: number, y: number, h: number, m: T.Material) {
    const obj = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 96), m);
    obj.position.y = y;
    stage.add(obj);
  }
  slab(1.34, 1.24, -1.354, 0.124, rim);
  slab(1.31, 1.33, -1.281, 0.025, rail);
  slab(1.27, 1.32, -1.224, 0.09, rim);
  slab(1.22, 1.25, -1.168, 0.041, pad);
  const track = new T.Mesh(new T.TorusGeometry(1.116, 0.011, 7, 90), rail);
  track.rotation.x = Math.PI / 2;
  track.position.y = -1.145;
  stage.add(track);
  const rotor = new T.Group();
  for (let i = 0; i < 4; i++) {
    const trace = new T.Mesh(new T.TorusGeometry(1.301, 0.014, 6, 24, 0.55), rail);
    trace.rotation.x = Math.PI * 0.5;
    trace.rotation.z = (Math.PI * i) / 2;
    rotor.add(trace);
  }
  rotor.position.y = -1.216;
  stage.add(rotor);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.2, 2.2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p; void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;void main(){gl_FragColor=vec4(.001,.002,.006,.9*(1.-smoothstep(.04,.48,length(p))));}`,
    }),
  );
  shadow.rotation.x = -Math.PI * 0.5;
  shadow.position.y = -1.142;
  stage.add(shadow);
  let current = -1,
    begin = 0;
  function show(index: number, angle: number, tilt: number, t: number, w: number, h: number) {
    if (current !== index) {
      current = index;
      begin = t;
      items.forEach((m, i) => (m.visible = i === index));
      tint.set(accents[powers[index]]);
      rail.color.copy(tint).multiplyScalar(1.72);
    }
    const portrait = w <= h;
    const diameter = portrait ? Math.min(0.594 * w, 0.254 * h) : Math.min(0.361 * w, 0.418 * h);
    const x = portrait ? 0.5 : 0.709,
      y = portrait ? 0.245 : 0.397;
    centre.set(x, 1 - y);
    extent.set(w / diameter, h / diameter);
    const dist = h / diameter / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 0.162 * dist, 0.987 * dist);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(w, h, (0.5 - x) * w, (0.5 - y) * h, w, h);
    camera.updateProjectionMatrix();
    const item = items[index],
      q = ease((t - begin) / 0.31);
    item.position.y = 0.044 * Math.sin(t * 2.35);
    item.rotation.set(
      tilt + 0.046 * Math.cos(t * 1.41),
      angle + 0.34 * Math.sin(t * 0.92) + (1 - q) * 1.13,
      0.052 * Math.cos(t * 1.92),
      'YXZ',
    );
    item.scale.setScalar(0.78 + 0.22 * q);
    rotor.rotation.y = t * 0.7;
  }
  return {
    scene,
    camera,
    show,
    dispose() {
      // Item resources are shared with the main scene.
      scene.remove(...items);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    },
  };
}
