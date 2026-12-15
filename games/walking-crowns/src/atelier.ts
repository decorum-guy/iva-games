import {
  AlwaysStencilFunc, NotEqualStencilFunc, ReplaceStencilOp, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry,
  DoubleSide, DynamicDrawUsage, Euler, ExtrudeGeometry, Group, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhongMaterial, PlaneGeometry, Quaternion, RingGeometry, Shape, SphereGeometry, TorusGeometry, Vector3,
  type ColorRepresentation,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const pi = Math.PI;
export const tau = pi * 2;
export const mix = (a: number, b: number, f: number) => a + (b - a) * f;
export const ease = (n: number) => n * n * (3 - 2 * n);
export const unit = (n: number) => Math.min(1, Math.max(0, n));
export const decay = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

const cursor = new Matrix4(), color = new Color(), up = new Vector3(0, 1, 0);
const euler = new Euler(), quaternion = new Quaternion(), vector = new Vector3();
function frame(m: Matrix4, x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0, parent?: Matrix4) {
  m.makeRotationFromEuler(euler.set(rx, ry, rz, 'YXZ'));
  m.setPosition(x, y, z);
  if (parent) m.premultiply(parent);
  return m;
}
export function pivot(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, parent?: Matrix4) {
  return frame(new Matrix4(), x, y, z, rx, ry, rz, parent);
}

function cedar() {
  const wood = new MeshPhongMaterial({specular:0x372214, shininess:18});
  wood.customProgramCacheKey=()=> 'inlaid-cedar';
  wood.onBeforeCompile=shader=>{
    shader.vertexShader = 'varying vec3 logPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n logPoint=vec3(position.x,position.z,instanceMatrix[3].z);');
    shader.fragmentShader='varying vec3 logPoint;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `
      #include <color_fragment>
      vec2 uv=logPoint.xy;
      float seed=logPoint.z;
      float grain=uv.y*5.7+seed*3.1+sin(uv.x*9.67+seed*3.131)*.283+sin(uv.x*26.+seed)*.117;
      float center=sin(seed*7.7)*.317;
      vec2 knot=vec2(uv.x-center,uv.y*.13+cos(seed)*.023);
      float stain=1.0-smoothstep(.011,.078,length(knot));
      float streak=.479+.516*sin(grain*5.+sin(.793*grain)+stain*3.);
      float fiber=smoothstep(.54,.91,streak)*(.77+.21*cos(uv.x*36.));
      vec3 wash=mix(vec3(.915,.85,.82),vec3(1.079,1.076,1.07),fiber);
      diffuseColor.rgb *= wash*(1.0-stain*.161);
      diffuseColor.rgb *= 1.0-.12*smoothstep(.368,.491,abs(uv.y));
      `);
  };
  return wood;
}

// Same three points as the cover, chased into the gold of the tour seal.
function embossing() {
  const shape=new Shape();
  shape.moveTo(-.55,.29);
  for(const [x,y] of [[-.27,.062],[0,.49],[.27,.062],[.55,.29],[.41,-.285],[-.41,-.285]])shape.lineTo(x,y);
  shape.closePath();
  return new ExtrudeGeometry(shape,{depth:.045,bevelThickness:.016,bevelSize:.018,bevelSegments:2})
    .rotateX(-pi/2);
}

function spotTexture() {
  const img = document.createElement('canvas');
  img.width = img.height = 96;
  const g = img.getContext('2d')!;
  const grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  for (const [stop, alpha] of [[0, 1], [.25, .89], [.55, .46], [.85, .09], [1, 0]]) {
    grad.addColorStop(stop, 'rgba(255,255,255,' + alpha + ')');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  return new CanvasTexture(img);
}

type Detail = { geom: BufferGeometry; material: Material; casts: boolean; receives: boolean };
/** Single painted mesh per moving part. The models are made in art/workshop.py. */
export class Atelier {
  private models = new Map<string, Detail>();
  private blob = spotTexture();
  get lightSpot() { return this.blob; }
  private chalk = new MeshPhongMaterial({ specular: 0x29221e, shininess: 21 });
  private paint = new MeshPhongMaterial({ vertexColors: true, specular: 0x453123, shininess: 26 });
  private metal = new MeshPhongMaterial({ vertexColors: true, specular: 0xffc674, shininess: 29 });
  private bright = new MeshBasicMaterial({ side: DoubleSide });
  private ground = new MeshBasicMaterial({ map: this.blob, opacity: .63, transparent: true, depthWrite: false });
  private mist = new MeshBasicMaterial({ map: this.blob, opacity: .53, transparent: true, depthWrite: false });
  private outline = new MeshBasicMaterial({ side: BackSide, depthWrite: false,
    stencilWrite:true, stencilRef:1, stencilFunc:NotEqualStencilFunc });
  private overlay = new MeshBasicMaterial({ depthTest: false, depthWrite: false, side: DoubleSide,
    transparent: true, opacity: .86 });
  private materials = new Set<Material>();
  constructor() {
    // Only the outside silhouette is outlined. In particular the coloured
    // reverse of a tile must never cover the pretzel or the brass window.
    for(const paint of [this.paint,this.metal]) {
      paint.stencilWrite=true;
      paint.stencilRef=1;
      paint.stencilFunc=AlwaysStencilFunc;
      paint.stencilZPass=ReplaceStencilOp;
    }
    this.add('box', new BoxGeometry());
    this.add('seal',embossing());
    this.add('cedar',new RoundedBoxGeometry(1,1,1,1,.042),cedar());
    this.add('round', new RoundedBoxGeometry(1, 1, 1, 1, .14));
    this.add('pill', new CapsuleGeometry(.33, .34, 3, 10));
    this.add('ball', new SphereGeometry(.5, 12, 8));
    this.add('bead', new SphereGeometry(.5, 7, 5));
    this.add('pole', new CylinderGeometry(.5, .5, 1, 10));
    this.add('post', new CylinderGeometry(.5, .5, 1, 16));
    this.add('cone', new ConeGeometry(.5, 1, 10));
    this.add('roof', new ConeGeometry(.5, 1, 6));
    this.add('loop', new TorusGeometry(.47, .03, 6, 32));
    this.add('flat', new PlaneGeometry().rotateX(-pi / 2), this.chalk, false);
    this.add('band', new RingGeometry(.4, .5, 48).rotateX(-pi / 2), this.bright, false, false);
    this.add('flare', new PlaneGeometry(), this.mist, false, false);
    this.add('lit', new BoxGeometry(), this.bright, false, false);
    this.add('spark', new SphereGeometry(.5, 8, 6), this.bright, false, false);
    this.add('shadow', new PlaneGeometry().rotateX(-pi / 2), this.ground, false, false);
    this.add('silk', new BoxGeometry(), this.overlay, false, false);
    this.add('stitch', new PlaneGeometry().rotateX(-pi / 2), this.overlay, false, false);
    this.add('pin', new RingGeometry(.29, .5, 18), this.overlay, false, false);
  }
  async load() {
    const file = new URL('../art/clockwork.glb', import.meta.url);
    const { scene } = await new GLTFLoader().loadAsync(file.href);
    const discarded = new Set<Material>();
    scene.traverse(node => {
      if (!(node instanceof Mesh)) return;
      const name = node.name;
      if (!node.geometry.attributes.color) throw new Error('Unpainted model ' + name);
      this.add(name, node.geometry, name === 'Carousel' || name === 'Pin' ? this.metal : this.paint);
      if (['Loaf', 'Cap', 'Dome', 'Tower', 'Bakery', 'Mill', 'Carousel'].includes(name)) {
        this.add('rim' + name, node.geometry, this.outline, false, false);
      }
      for (const m of [node.material].flat()) discarded.add(m);
    });
    discarded.forEach(m => m.dispose());
    return this;
  }
  add(name: string, geom: BufferGeometry, material: Material = this.chalk, casts = true, receives = true) {
    this.materials.add(material);
    this.models.set(name, { geom, material, casts, receives });
  }
  model(name: string) {
    if(name.startsWith('near-')&&!this.models.has(name)){
      const source=this.models.get(name.slice(5))!;
      const material=source.material.clone();
      // Keep the controlled automaton and the threatened tail readable
      // through a crossing street. Only their fragments get a depth bias,
      // never the shadow, the map position, the intercept or the input.
      material.customProgramCacheKey=()=> 'foreground-inlay';
      material.onBeforeCompile=shader=>{
        shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\n gl_Position.z -= 0.785 / max(1.0,gl_Position.w);');
      };
      if(material.stencilWrite)material.stencilRef=2;
      this.add(name,source.geom,material,source.casts,source.receives);
    }
    const part = this.models.get(name);
    if (!part) throw new Error('Missing part ' + name);
    return part;
  }
  dispose() {
    this.models.forEach(d => d.geom.dispose());
    this.materials.forEach(m => m.dispose());
    this.models.clear();
    this.blob.dispose();
  }
}

/** Pools are persistent. Filling the valley does not multiply the number of draw calls by the number of houses. */
export class Batches {
  readonly group = new Group();
  foreground = false;
  readonly models = new Map<string, InstancedMesh>();
  private kit: Atelier;
  constructor(kit: Atelier) { this.kit = kit; }

  private grow(name: string, last?: InstancedMesh) {
    const { geom, material, casts, receives } = this.kit.model(name);
    const mesh = new InstancedMesh(geom, material, last ? last.count * 2 : 16);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.castShadow = casts;
    mesh.receiveShadow = receives;
    mesh.setColorAt(0, color);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
    if (name.startsWith('rim')) mesh.renderOrder = 6;
    if (name.startsWith('near-')) mesh.renderOrder=name.startsWith('near-rim')?10:9;
    if (name === 'silk' || name === 'pin' || name === 'stitch') mesh.renderOrder = name === 'pin' ? 22 : 21;
    mesh.count = last?.count ?? 0;
    if (last) {
      mesh.instanceMatrix.array.set(last.instanceMatrix.array);
      mesh.instanceColor!.array.set(last.instanceColor!.array);
      this.group.remove(last);
      last.dispose();
    }
    this.models.set(name, mesh);
    this.group.add(mesh);
    return mesh;
  }
  draw(name: string, m: Matrix4, tint: ColorRepresentation = 0xffffff) {
    if (this.foreground && name !== 'shadow' && name !== 'band') name='near-'+name;
    let batch = this.models.get(name);
    if (!batch || batch.count >= batch.instanceMatrix.count) batch = this.grow(name, batch);
    batch.setMatrixAt(batch.count, m);
    batch.setColorAt(batch.count++, color.set(tint));
  }
  put(name: string, tint: ColorRepresentation, x: number, y: number, z: number,
    w: number, h = w, d = w, rx = 0, ry = 0, rz = 0, parent?: Matrix4) {
    frame(cursor, x, y, z, rx, ry, rz, parent);
    cursor.scale(vector.set(w, h, d));
    this.draw(name, cursor, tint);
  }
  rod(name: string, tint: ColorRepresentation, a: Vector3, b: Vector3, thickness = 1, parent?: Matrix4) {
    vector.subVectors(b, a);
    const h = vector.length();
    if (h < 1e-6) return;
    cursor.makeRotationFromQuaternion(quaternion.setFromUnitVectors(up, vector.normalize()));
    cursor.scale(vector.set(thickness, h, thickness));
    cursor.setPosition(vector.copy(a).lerp(b, name === 'Link' ? 0 : .5));
    if (parent) cursor.premultiply(parent);
    this.draw(name, cursor, tint);
  }
  clear() {
    this.models.forEach(mesh => { mesh.count = 0; });
  }
  finish() {
    this.models.forEach(mesh => {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }
    });
  }
  dispose() {
    this.models.forEach(mesh => mesh.dispose());
    this.models.clear();
    this.group.clear();
  }
}
