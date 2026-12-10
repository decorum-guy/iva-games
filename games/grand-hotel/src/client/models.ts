import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { GameId } from '../types';
import { batchRigidMeshes } from './rigid-batching';
import { createHotelSurface, type HotelSurface } from './material-surfaces';

/** Original, code-authored production geometry for Grand Hotel. No downloaded models. */
export const HOTEL_PALETTE = {
  ink: '#09121b',
  charcoal: '#19212c',
  teal: '#234c4f',
  jade: '#49746c',
  wine: '#581e35',
  velvet: '#792942',
  gold: '#b98c47',
  lightGold: '#e7bb72',
  ivory: '#ded4b9',
  white: '#f5e8cf',
  wood: '#3c272b',
  red: '#d34c5e',
};

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  shadow: THREE.Mesh;
  ring: THREE.Mesh;
}

type Point = [number, number, number];

export class HotelArt {
  private readonly materials = new Map<string, THREE.Material>();
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly textures = new Set<THREE.Texture>();
  private readonly surfaces = new Map<HotelSurface, ReturnType<typeof createHotelSurface>>();
  readonly palette = HOTEL_PALETTE;

  mat(color: string, metal = 0, rough = 0.6, emissive = false): THREE.MeshStandardMaterial {
    const key = `${color}:${metal}:${rough}:${emissive}`;
    if (!this.materials.has(key))
      this.materials.set(
        key,
        new THREE.MeshStandardMaterial({
          color,
          metalness: metal,
          roughness: rough,
          ...(emissive ? { emissive: color, emissiveIntensity: 1.5 } : {}),
        }),
      );
    return this.materials.get(key) as THREE.MeshStandardMaterial;
  }
  private surface(kind: HotelSurface, color: string): THREE.MeshStandardMaterial {
    const key = `surface:${kind}:${color}`;
    if (!this.materials.has(key)) {
      let maps = this.surfaces.get(kind);
      if (!maps) {
        maps = createHotelSurface(kind);
        this.surfaces.set(kind, maps);
        this.textures.add(maps.color);
        this.textures.add(maps.relief);
      }
      this.materials.set(key, new THREE.MeshStandardMaterial({
        color, map: maps.color, bumpMap: maps.relief,
        bumpScale: kind === 'walnut' ? 0.022 : kind === 'wallpaper' ? 0.035 : 0.008,
        roughness: kind === 'marble' ? 0.32 : kind === 'walnut' ? 0.58 : 0.91,
        metalness: 0,
      }));
    }
    return this.materials.get(key) as THREE.MeshStandardMaterial;
  }
  flat(color: string, opacity = 1): THREE.MeshBasicMaterial {
    const key = `flat:${color}:${opacity}`;
    if (!this.materials.has(key))
      this.materials.set(
        key,
        new THREE.MeshBasicMaterial({
          color,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity === 1,
          side: THREE.DoubleSide,
          // These materials are used on flat rings/planes, with no back-to-front layers.
          forceSinglePass: true,
        }),
      );
    return this.materials.get(key) as THREE.MeshBasicMaterial;
  }
  geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    if (!this.geometries.has(key)) this.geometries.set(key, make());
    return this.geometries.get(key)!;
  }
  mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: Point = [0, 0, 0],
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
  box(parent: THREE.Object3D, at: Point, size: Point, color: string, metal = 0): THREE.Mesh {
    const m = this.mesh(
      this.geo('box', () => new THREE.BoxGeometry(1, 1, 1)),
      this.mat(color, metal),
      at,
    );
    m.scale.set(...size);
    parent.add(m);
    return m;
  }
  private softBox(parent: THREE.Object3D, at: Point, size: Point, color: string, metal = 0): THREE.Mesh {
    const radius = Math.min(...size) * 0.12;
    const geometry = this.geo(`bevel:${size.join(':')}`, () => new RoundedBoxGeometry(...size, 2, radius));
    const mesh = this.mesh(geometry, this.mat(color, metal), at);
    parent.add(mesh);
    return mesh;
  }
  sphere(parent: THREE.Object3D, at: Point, size: Point, color: string, metal = 0): THREE.Mesh {
    const m = this.mesh(
      this.geo('sphere', () => new THREE.SphereGeometry(1, 16, 10)),
      this.mat(color, metal),
      at,
    );
    m.scale.set(...size);
    parent.add(m);
    return m;
  }
  cylinder(
    parent: THREE.Object3D,
    at: Point,
    r1: number,
    r2: number,
    height: number,
    color: string,
    metal = 0,
    sides = 16,
  ): THREE.Mesh {
    const k = `cylinder:${r1}:${r2}:${height}:${sides}`;
    const m = this.mesh(
      this.geo(k, () => new THREE.CylinderGeometry(r1, r2, height, sides)),
      this.mat(color, metal),
      at,
    );
    parent.add(m);
    return m;
  }
  torus(
    parent: THREE.Object3D,
    at: Point,
    radius: number,
    tube: number,
    color: string,
    metal = 0.6,
    arc = Math.PI * 2,
  ): THREE.Mesh {
    const k = `torus:${radius}:${tube}:${arc}`;
    const m = this.mesh(
      this.geo(k, () => new THREE.TorusGeometry(radius, tube, 6, 32, arc)),
      this.mat(color, metal),
      at,
    );
    parent.add(m);
    return m;
  }
  curve(
    parent: THREE.Object3D,
    points: Point[],
    radius: number,
    color: string,
    metal = 0.5,
  ): THREE.Mesh {
    const k = `curve:${points.flat().join(',')}:${radius}`;
    const m = this.mesh(
      this.geo(
        k,
        () =>
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
            18,
            radius,
            5,
            false,
          ),
      ),
      this.mat(color, metal),
    );
    parent.add(m);
    return m;
  }
  lathe(
    parent: THREE.Object3D,
    key: string,
    points: [number, number][],
    color: string,
    metal = 0,
    segments = 24,
  ): THREE.Mesh {
    const m = this.mesh(
      this.geo(
        `lathe:${key}`,
        () =>
          new THREE.LatheGeometry(
            points.map((p) => new THREE.Vector2(...p)),
            segments,
          ),
      ),
      this.mat(color, metal, metal ? 0.3 : 0.4),
    );
    parent.add(m);
    return m;
  }
  diamond(parent: THREE.Object3D, at: Point, size: Point, color: string): THREE.Mesh {
    const m = this.mesh(
      this.geo('octahedron', () => new THREE.OctahedronGeometry(1)),
      this.mat(color, 0.45, 0.18),
      at,
    );
    m.scale.set(...size);
    parent.add(m);
    return m;
  }
  label(
    text: string,
    color = HOTEL_PALETTE.ivory,
    background = '#101c26',
    width = 2,
  ): THREE.Sprite {
    const canvas = document.createElement('canvas');
    // Uploaded texture dimensions are immutable. Reserve the existing maximum
    // caption width, then crop its UVs to the current text's actual width.
    canvas.width = 740;
    canvas.height = 76;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.textures.add(texture);
    const material = new THREE.SpriteMaterial({
      map: texture,
      depthWrite: false,
      transparent: true,
      toneMapped: false,
    });
    this.materials.set(`label:${material.uuid}`, material);
    const s = new THREE.Sprite(material);
    s.renderOrder = 10;
    this.updateLabel(s, text, color, background, width);
    return s;
  }

  /** Cached, untextured hint: no Sprite texture lifecycle during localization. */
  createFilmHint(): THREE.Group {
    const group = new THREE.Group();
    group.renderOrder = 20;
    const plate = this.geo('film-hint:plate', () => {
      const shape = new THREE.Shape();
      for (const [x, y, angle] of [[0.18, 0.15, 0], [-0.18, 0.15, Math.PI / 2],
        [-0.18, -0.15, Math.PI], [0.18, -0.15, Math.PI * 1.5]])
        shape.absarc(x, y, 0.04, angle, angle + Math.PI / 2, false);
      shape.closePath();
      return new THREE.ShapeGeometry(shape, 6);
    });
    const star = this.geo('film-hint:star', () => {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const angle = Math.PI / 2 + i * Math.PI / 5, radius = i % 2 ? 0.062 : 0.14;
        const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
        if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
      }
      shape.closePath();
      return new THREE.ShapeGeometry(shape);
    });
    for (const [index, geometry] of [plate, star].entries()) {
      const key = `film-hint:${index}`;
      if (!this.materials.has(key)) this.materials.set(key, new THREE.MeshBasicMaterial({
        color: index ? HOTEL_PALETTE.lightGold : '#101c26', transparent: true,
        depthTest: false, depthWrite: false, toneMapped: false, fog: false,
      }));
      const mesh = new THREE.Mesh(geometry, this.materials.get(key)!);
      mesh.renderOrder = 20 + index;
      mesh.raycast = () => {};
      group.add(mesh);
    }
    return group;
  }

  /** Repaint an owned caption without replacing its Sprite, material or texture. */
  updateLabel(
    label: THREE.Sprite,
    text: string,
    color = HOTEL_PALETTE.ivory,
    background = '#101c26',
    width = 2,
  ): void {
    const texture = label.material.map as THREE.CanvasTexture;
    const canvas = texture.image as HTMLCanvasElement;
    const c = canvas.getContext('2d')!;
    const labelText = text.slice(0, 29);
    c.font = '600 40px Inter, sans-serif';
    const contentWidth = Math.ceil(Math.max(88, Math.min(canvas.width, c.measureText(labelText).width + 40)));
    // Preserve the original density and short-caption minimum while keeping
    // the backing canvas stable when a translated name grows or shrinks.
    const worldWidth = Math.max(width * 0.35, contentWidth / 200);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = background;
    c.beginPath();
    c.roundRect(3, 3, contentWidth - 6, canvas.height - 6, 10);
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(labelText, contentWidth / 2, canvas.height / 2, contentWidth - 32);
    texture.repeat.set(contentWidth / canvas.width, 1);
    texture.updateMatrix();
    texture.needsUpdate = true;
    label.scale.set(worldWidth, (worldWidth * canvas.height) / contentWidth, 1);
  }

  /** Labels are room/session-specific; dropping the Sprite alone would retain
   * its canvas texture in the shared art cache for the whole evening. */
  releaseLabel(label: THREE.Sprite): void {
    const material = label.material;
    if (material.map) {
      this.textures.delete(material.map);
      material.map.dispose();
    }
    for (const [key, cached] of this.materials) {
      if (cached === material) this.materials.delete(key);
    }
    material.dispose();
    label.removeFromParent();
  }

  /** Bake only static meshes into material batches; character joints and interaction roots remain intact. */
  batchStatic(group: THREE.Group, shallow = false): void {
    batchRigidMeshes(group, {
      shallow,
      protectedNames: new Set(['closed-goal', 'obscuring-curtain', 'stage-cue-mark']),
      materialCache: this.materials,
      geometryCache: this.geometries,
    });
  }

  createCharacter(color: string, seat = 0): CharacterRig {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const skin = ['#bd8767', '#c99977', '#8f5f47', '#e0b799', '#b07c5a', '#d5a583'][seat % 6];
    const hair = ['#24222b', '#683b2c', '#211d25', '#bc9865', '#34282c', '#2c262d'][seat % 6];
    const shirt = HOTEL_PALETTE.white,
      dark = '#20212d';
    // A continuous tapered jacket replaces the box chest / separate shoulder blob.
    // Its hem, shoulders and joints retain the original animated guest envelope.
    const coat = this.lathe(body, 'tailored-jacket', [
      [0.181, 0.59], [0.19, 0.62], [0.166, 0.78], [0.195, 0.94],
      [0.226, 1.035], [0.17, 1.075], [0.082, 1.095],
    ], color, 0, 16);
    coat.scale.z = 0.64;
    coat.material = this.mat(color);
    const shirtFront = this.softBox(body, [0, 0.925, 0.133], [0.145, 0.245, 0.023], shirt);
    shirtFront.rotation.x = -0.06;
    this.box(body, [0, 0.82, 0.128], [0.17, 0.37, 0.022], dark);
    this.softBox(body, [0, 1.025, 0.145], [0.15, 0.09, 0.025], shirt);
    const lapelLeft = this.softBox(body, [-0.097, 0.928, 0.15], [0.065, 0.27, 0.026], color);
    lapelLeft.rotation.z = -0.26;
    const lapelRight = this.softBox(body, [0.097, 0.928, 0.15], [0.065, 0.27, 0.026], color);
    lapelRight.rotation.z = 0.26;
    this.box(body, [0, 1.025, 0.17], [0.13, 0.055, 0.035], dark);
    this.sphere(body, [0, 1.023, 0.19], [0.025, 0.028, 0.018], HOTEL_PALETTE.lightGold, 0.4);
    for (let i = 0; i < 3; i++)
      this.sphere(
        body,
        [0.012, 0.89 - i * 0.075, 0.149],
        [0.013, 0.013, 0.009],
        HOTEL_PALETTE.lightGold,
        0.5,
      );
    this.box(body, [-0.14, 0.86, 0.149], [0.07, 0.022, 0.019], shirt);
    this.cylinder(body, [0, 1.15, 0], 0.067, 0.071, 0.17, skin);
    const head = new THREE.Group();
    head.position.set(0, 1.29, 0.012);
    body.add(head);
    this.sphere(head, [0, 0.07, 0], [0.165, 0.216, 0.147], skin);
    this.sphere(head, [0, -0.033, 0.033], [0.13, 0.13, 0.12], skin);
    this.sphere(head, [-0.168, 0.055, 0.003], [0.041, 0.065, 0.033], skin);
    this.sphere(head, [0.168, 0.055, 0.003], [0.041, 0.065, 0.033], skin);
    this.sphere(head, [0, 0.057, 0.15], [0.04, 0.055, 0.056], skin);
    for (const side of [-1, 1]) {
      this.sphere(head, [side * 0.064, 0.096, 0.135], [0.03, 0.014, 0.012], shirt);
      this.sphere(head, [side * 0.063, 0.095, 0.147], [0.01, 0.012, 0.006], dark);
      const brow = this.box(head, [side * 0.065, 0.139, 0.139], [0.07, 0.015, 0.015], hair);
      brow.rotation.z = side * -0.12;
    }
    this.box(head, [0, -0.019, 0.142], [0.061, 0.014, 0.013], '#763e3b');
    this.sphere(head, [0, 0.226, -0.025], [0.174, 0.095, 0.153], hair);
    this.sphere(head, [-0.131, 0.166, -0.01], [0.046, 0.09, 0.125], hair);
    this.sphere(head, [0.13, 0.167, -0.012], [0.04, 0.08, 0.117], hair);
    if (seat % 3 === 0) {
      this.cylinder(head, [0, 0.278, -0.01], 0.164, 0.18, 0.065, hair);
      this.cylinder(head, [0, 0.395, -0.01], 0.122, 0.139, 0.2, dark);
      this.cylinder(head, [0, 0.327, -0.01], 0.142, 0.142, 0.04, color);
    } else if (seat % 3 === 1) {
      for (let j = 0; j < 5; j++)
        this.sphere(
          head,
          [-0.12 + j * 0.056, 0.23 + Math.sin(j) * 0.025, 0.045],
          [0.068, 0.065, 0.1],
          hair,
        );
      this.sphere(head, [0.166, 0.04, -0.045], [0.055, 0.18, 0.11], hair);
    } else {
      this.sphere(head, [0.07, 0.225, 0.065], [0.13, 0.075, 0.115], hair);
      this.box(head, [0, 0.026, 0.166], [0.095, 0.019, 0.015], hair);
    }
    if (seat === 0 || seat === 4) {
      const monocle = this.torus(
        head,
        [0.067, 0.096, 0.163],
        0.04,
        0.005,
        HOTEL_PALETTE.lightGold,
        0.7,
      );
      monocle.scale.y = 0.85;
      this.curve(
        head,
        [
          [0.109, 0.082, 0.16],
          [0.15, -0.04, 0.14],
          [0.1, -0.13, 0.12],
        ],
        0.003,
        HOTEL_PALETTE.lightGold,
      );
    }
    const arm = (side: number) => {
      const group = new THREE.Group();
      group.position.set(side * 0.225, 1, 0);
      body.add(group);
      this.cylinder(group, [0, -0.155, 0], 0.064, 0.055, 0.31, color, 0, 10);
      this.sphere(group, [0, -0.302, 0.012], [0.058, 0.06, 0.06], color);
      this.cylinder(group, [0, -0.385, 0.025], 0.051, 0.046, 0.17, color, 0, 10);
      this.cylinder(group, [0, -0.472, 0.03], 0.049, 0.05, 0.045, shirt, 0, 10);
      this.sphere(group, [0, -0.522, 0.036], [0.05, 0.069, 0.041], skin);
      this.sphere(group, [side * -0.035, -0.505, 0.066], [0.023, 0.036, 0.025], skin);
      this.sphere(group, [side * 0.047, -0.439, 0.018], [0.009, 0.009, 0.008], HOTEL_PALETTE.lightGold);
      return group;
    };
    const leftArm = arm(-1),
      rightArm = arm(1);
    const leg = (side: number) => {
      const group = new THREE.Group();
      group.position.set(side * 0.105, 0.59, 0);
      body.add(group);
      this.cylinder(group, [0, -0.18, 0], 0.085, 0.065, 0.36, dark, 0, 10);
      this.cylinder(group, [0, -0.42, 0.005], 0.062, 0.055, 0.21, dark, 0, 10);
      this.sphere(group, [0, -0.535, 0.055], [0.08, 0.049, 0.139], '#171a22', 0.25);
      this.box(group, [0, -0.567, 0.035], [0.15, 0.035, 0.22], '#0d131d');
      return group;
    };
    const leftLeg = leg(-1),
      rightLeg = leg(1);
    const shadow = this.mesh(
      this.geo('shadow', () => new THREE.CircleGeometry(0.36, 28)),
      this.flat('#000000', 0.22),
      [0, 0.014, 0],
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.castShadow = false;
    root.add(shadow);
    const ring = this.mesh(
      this.geo('player-ring', () => new THREE.RingGeometry(0.36, 0.405, 40)),
      this.flat(color, 0.85),
      [0, 0.019, 0],
    );
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
    root.add(ring);
    root.userData.rig = { body, head, leftArm, rightArm, leftLeg, rightLeg };
    for (const part of [head, leftArm, rightArm, leftLeg, rightLeg]) this.batchStatic(part);
    this.batchStatic(body, true);
    return { root, body, head, leftArm, rightArm, leftLeg, rightLeg, shadow, ring };
  }

  createChandelier(): THREE.Group {
    const g = new THREE.Group();
    this.cylinder(g, [0, 0.28, 0], 0.06, 0.07, 0.95, HOTEL_PALETTE.gold, 0.8);
    this.sphere(g, [0, -0.1, 0], [0.14, 0.18, 0.14], HOTEL_PALETTE.gold, 0.7);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2,
        x = Math.sin(a),
        z = Math.cos(a);
      this.curve(
        g,
        [
          [0, 0.15, 0],
          [x * 0.5, -0.07, z * 0.5],
          [x * 0.85, 0.15, z * 0.85],
        ],
        0.033,
        HOTEL_PALETTE.gold,
        0.7,
      );
      this.cylinder(g, [x * 0.85, 0.24, z * 0.85], 0.12, 0.065, 0.12, HOTEL_PALETTE.gold, 0.7);
      this.cylinder(g, [x * 0.85, 0.39, z * 0.85], 0.043, 0.049, 0.22, HOTEL_PALETTE.ivory);
      const flame = this.sphere(
        g,
        [x * 0.85, 0.54, z * 0.85],
        [0.043, 0.085, 0.043],
        HOTEL_PALETTE.lightGold,
      );
      flame.material = this.mat('#ffd49a', 0, 0.3, true);
      for (let j = 0; j < 2; j++)
        this.diamond(
          g,
          [x * (0.36 + j * 0.25), -0.2 - j * 0.08, z * (0.36 + j * 0.25)],
          [0.046, 0.14, 0.046],
          '#9ac6be',
        );
    }
    this.diamond(g, [0, -0.38, 0], [0.12, 0.24, 0.12], HOTEL_PALETTE.ivory);
    return g;
  }
  createChair(): THREE.Group {
    const g = new THREE.Group();
    this.softBox(g, [0, 0.45, 0], [0.5, 0.12, 0.46], HOTEL_PALETTE.wine);
    this.box(g, [0, 0.84, -0.19], [0.49, 0.69, 0.11], HOTEL_PALETTE.gold, 0.5);
    this.softBox(g, [0, 0.85, -0.12], [0.39, 0.54, 0.065], HOTEL_PALETTE.velvet);
    for (const y of [0.71, 0.9, 1.06]) this.sphere(g, [0, y, -0.08], [0.018, 0.018, 0.009], HOTEL_PALETTE.gold, 0.6);
    for (const x of [-0.19, 0.19])
      for (const z of [-0.16, 0.16]) {
        const leg = this.box(g, [x, 0.23, z], [0.055, 0.44, 0.055], HOTEL_PALETTE.gold, 0.6);
        leg.rotation.z = x * -0.2;
      }
    for (const x of [-0.25, 0.25]) {
      this.box(g, [x, 0.65, 0], [0.045, 0.05, 0.4], HOTEL_PALETTE.gold, 0.6);
      this.box(g, [x, 0.55, 0.14], [0.04, 0.2, 0.04], HOTEL_PALETTE.gold, 0.6);
    }
    this.sphere(g, [0, 1.24, -0.2], [0.07, 0.07, 0.05], HOTEL_PALETTE.gold, 0.7);
    // Chairs also attach directly to memory-game guests, outside entity batching.
    this.batchStatic(g);
    return g;
  }
  createCup(color = HOTEL_PALETTE.ivory): THREE.Group {
    const g = new THREE.Group();
    this.lathe(
      g,
      'cup',
      [
        [0.08, 0],
        [0.15, 0.025],
        [0.18, 0.15],
        [0.19, 0.28],
        [0.175, 0.28],
        [0.165, 0.15],
        [0.13, 0.035],
        [0.08, 0.025],
      ],
      color,
    );
    const rim = this.torus(g, [0, 0.28, 0], 0.182, 0.009, HOTEL_PALETTE.gold);
    rim.rotation.x = Math.PI / 2;
    const handle = this.torus(
      g,
      [0.21, 0.155, 0],
      0.09,
      0.018,
      HOTEL_PALETTE.gold,
      0.65,
      Math.PI * 1.6,
    );
    handle.rotation.z = -Math.PI * 0.8;
    return g;
  }
  createPlate(): THREE.Group {
    const g = new THREE.Group();
    this.lathe(
      g,
      'plate',
      [
        [0, 0.02],
        [0.29, 0.02],
        [0.4, 0.065],
        [0.39, 0.09],
        [0.28, 0.045],
        [0, 0.045],
      ],
      HOTEL_PALETTE.ivory,
    );
    const rim = this.torus(g, [0, 0.078, 0], 0.365, 0.008, HOTEL_PALETTE.gold);
    rim.rotation.x = Math.PI / 2;
    return g;
  }
  createTeapot(color = HOTEL_PALETTE.ivory): THREE.Group {
    const g = new THREE.Group();
    this.lathe(
      g,
      'teapot',
      [
        [0.1, 0],
        [0.26, 0.04],
        [0.32, 0.21],
        [0.29, 0.39],
        [0.16, 0.48],
      ],
      color,
    );
    this.lathe(
      g,
      'teapot-lid',
      [
        [0, 0.5],
        [0.19, 0.49],
        [0.15, 0.535],
        [0, 0.56],
      ],
      HOTEL_PALETTE.gold,
      0.5,
    );
    this.sphere(g, [0, 0.585, 0], [0.046, 0.041, 0.046], HOTEL_PALETTE.gold, 0.6);
    const handle = this.torus(
      g,
      [-0.3, 0.28, 0],
      0.22,
      0.037,
      HOTEL_PALETTE.gold,
      0.7,
      Math.PI * 1.5,
    );
    handle.rotation.z = -Math.PI * 0.75;
    this.curve(
      g,
      [
        [0.22, 0.16, 0],
        [0.38, 0.21, 0],
        [0.44, 0.42, 0],
        [0.52, 0.45, 0],
      ],
      0.069,
      color,
      0,
    );
    return g;
  }
  createVase(color = HOTEL_PALETTE.teal): THREE.Group {
    const g = new THREE.Group();
    this.lathe(
      g,
      'vase',
      [
        [0.15, 0],
        [0.18, 0.04],
        [0.12, 0.14],
        [0.3, 0.4],
        [0.25, 0.58],
        [0.1, 0.71],
        [0.1, 0.86],
        [0.145, 0.9],
      ],
      color,
      0.25,
    );
    for (const y of [0.08, 0.79, 0.87]) {
      const t = this.torus(g, [0, y, 0], y < 0.2 ? 0.145 : 0.11, 0.012, HOTEL_PALETTE.gold);
      t.rotation.x = Math.PI / 2;
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4;
      this.curve(
        g,
        [
          [0, 0.65, 0],
          [Math.sin(a) * 0.12, 1.05, Math.cos(a) * 0.12],
          [Math.sin(a) * 0.2, 1.23, Math.cos(a) * 0.2],
        ],
        0.008,
        HOTEL_PALETTE.jade,
        0,
      );
      this.sphere(
        g,
        [Math.sin(a) * 0.2, 1.23, Math.cos(a) * 0.2],
        [0.09, 0.07, 0.075],
        i % 2 ? HOTEL_PALETTE.ivory : HOTEL_PALETTE.red,
      );
    }
    return g;
  }
  createClock(): THREE.Group {
    const g = new THREE.Group();
    this.box(g, [0, 0.1, 0], [0.7, 0.2, 0.32], HOTEL_PALETTE.wood);
    this.cylinder(g, [0, 0.53, 0], 0.3, 0.35, 0.65, HOTEL_PALETTE.wood, 0, 8);
    // Keep the dial in front of the case's 0.35-radius shell.
    const face = this.cylinder(g, [0, 0.62, 0.36], 0.27, 0.27, 0.035, HOTEL_PALETTE.ivory);
    face.rotation.x = Math.PI / 2;
    this.torus(g, [0, 0.62, 0.395], 0.275, 0.018, HOTEL_PALETTE.gold);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mark = this.box(
        g,
        [Math.sin(a) * 0.222, 0.62 + Math.cos(a) * 0.222, 0.409],
        [0.012, 0.035, 0.007],
        HOTEL_PALETTE.ink,
      );
      mark.rotation.z = -a;
    }
    const minute = this.box(g, [0, 0.7, 0.42], [0.018, 0.18, 0.012], HOTEL_PALETTE.ink);
    minute.name = 'minute-hand';
    const hour = this.box(g, [0.05, 0.65, 0.425], [0.12, 0.02, 0.012], HOTEL_PALETTE.ink);
    hour.rotation.z = 0.5;
    this.sphere(g, [0, 0.62, 0.438], [0.025, 0.025, 0.01], HOTEL_PALETTE.gold, 0.7);
    return g;
  }
  createSuitcase(): THREE.Group {
    const g = new THREE.Group();
    this.box(g, [0, 0.3, 0], [0.7, 0.53, 0.27], '#75513a');
    for (const x of [-0.23, 0.23])
      this.box(g, [x, 0.3, 0.143], [0.045, 0.53, 0.016], HOTEL_PALETTE.wood);
    this.curve(
      g,
      [
        [-0.12, 0.58, 0],
        [-0.1, 0.68, 0],
        [0.1, 0.68, 0],
        [0.12, 0.58, 0],
      ],
      0.025,
      HOTEL_PALETTE.gold,
    );
    for (const x of [-0.25, 0.25])
      this.box(g, [x, 0.51, 0.15], [0.09, 0.08, 0.025], HOTEL_PALETTE.gold, 0.7);
    this.box(g, [0.11, 0.29, 0.145], [0.17, 0.11, 0.01], HOTEL_PALETTE.ivory).rotation.z = -0.22;
    return g;
  }
  createGramophone(): THREE.Group {
    const g = new THREE.Group();
    this.box(g, [0, 0.12, 0], [0.62, 0.23, 0.47], HOTEL_PALETTE.wood);
    this.cylinder(g, [0, 0.25, 0], 0.22, 0.22, 0.03, HOTEL_PALETTE.ink, 0.2);
    this.cylinder(g, [0, 0.27, 0], 0.05, 0.05, 0.012, HOTEL_PALETTE.wine);
    this.curve(
      g,
      [
        [0.22, 0.26, -0.12],
        [0.29, 0.55, -0.12],
        [0.18, 0.64, -0.04],
      ],
      0.05,
      HOTEL_PALETTE.gold,
    );
    const horn = this.cylinder(
      g,
      [0.04, 0.74, 0.08],
      0.29,
      0.045,
      0.38,
      HOTEL_PALETTE.gold,
      0.7,
      16,
    );
    horn.rotation.x = 0.75;
    horn.rotation.z = 0.6;
    const mouth = this.cylinder(g, [-0.075, 0.875, 0.196], 0.25, 0.25, 0.015, HOTEL_PALETTE.wood);
    mouth.rotation.copy(horn.rotation);
    return g;
  }
  createMask(): THREE.Group {
    const g = new THREE.Group();
    this.sphere(g, [0, 0.52, 0], [0.32, 0.4, 0.13], HOTEL_PALETTE.ivory, 0.1);
    for (const x of [-0.12, 0.12])
      this.sphere(g, [x, 0.58, 0.122], [0.068, 0.045, 0.025], HOTEL_PALETTE.ink);
    this.sphere(g, [0, 0.3, 0.119], [0.09, 0.07, 0.025], HOTEL_PALETTE.wine);
    this.sphere(g, [0, 0.49, 0.16], [0.045, 0.08, 0.04], HOTEL_PALETTE.gold, 0.3);
    this.cylinder(g, [0, 0.15, -0.045], 0.025, 0.025, 0.3, HOTEL_PALETTE.gold, 0.6);
    return g;
  }
  createCandle(): THREE.Group {
    const g = new THREE.Group();
    this.lathe(
      g,
      'candlestick',
      [
        [0.2, 0],
        [0.2, 0.03],
        [0.1, 0.07],
        [0.055, 0.13],
        [0.045, 0.48],
        [0.11, 0.52],
        [0.12, 0.55],
      ],
      HOTEL_PALETTE.gold,
      0.7,
    );
    this.cylinder(g, [0, 0.75, 0], 0.065, 0.07, 0.4, HOTEL_PALETTE.ivory);
    const flame = this.sphere(g, [0, 1.015, 0], [0.045, 0.1, 0.045], HOTEL_PALETTE.lightGold);
    flame.material = this.mat('#ffd294', 0, 0.2, true);
    flame.name = 'flame';
    return g;
  }
  createPortrait(): THREE.Group {
    const g = new THREE.Group();
    this.box(g, [0, 0.65, 0], [0.88, 1.18, 0.1], HOTEL_PALETTE.gold, 0.6);
    this.box(g, [0, 0.65, 0.058], [0.77, 1.06, 0.025], HOTEL_PALETTE.ink);
    this.box(g, [0, 0.65, 0.075], [0.68, 0.97, 0.015], HOTEL_PALETTE.teal);
    this.sphere(g, [0, 0.5, 0.09], [0.22, 0.3, 0.02], HOTEL_PALETTE.wood);
    this.sphere(g, [0, 0.8, 0.105], [0.14, 0.19, 0.025], '#b18e6b');
    this.sphere(g, [0, 0.94, 0.12], [0.15, 0.07, 0.02], HOTEL_PALETTE.ink);
    for (const x of [-0.05, 0.05])
      this.sphere(g, [x, 0.84, 0.132], [0.016, 0.012, 0.01], HOTEL_PALETTE.ivory);
    this.box(g, [0, 0.48, 0.13], [0.05, 0.25, 0.02], HOTEL_PALETTE.gold);
    return g;
  }
  createUmbrella(): THREE.Group {
    const g = new THREE.Group();
    this.cylinder(g, [0, 0.57, 0], 0.014, 0.014, 1.1, HOTEL_PALETTE.gold, 0.6);
    this.curve(
      g,
      [
        [0, 0.12, 0],
        [0, 0, 0],
        [0.14, -0.02, 0],
        [0.17, 0.1, 0],
      ],
      0.024,
      HOTEL_PALETTE.wood,
    );
    const canopy = this.mesh(
      this.geo(
        'umbrella',
        () => new THREE.SphereGeometry(0.57, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.4),
      ),
      this.mat(HOTEL_PALETTE.wine),
      [0, 1.03, 0],
    );
    canopy.scale.y = 0.56;
    g.add(canopy);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.curve(
        g,
        [
          [0, 1.34, 0],
          [Math.sin(a) * 0.32, 1.27, Math.cos(a) * 0.32],
          [Math.sin(a) * 0.54, 1.12, Math.cos(a) * 0.54],
        ],
        0.008,
        HOTEL_PALETTE.gold,
      );
    }
    return g;
  }
  createCake(): THREE.Group {
    const g = this.createPlate();
    this.cylinder(g, [0, 0.17, 0], 0.32, 0.33, 0.22, HOTEL_PALETTE.ivory);
    this.cylinder(g, [0, 0.36, 0], 0.22, 0.23, 0.16, HOTEL_PALETTE.wine);
    this.cylinder(g, [0, 0.49, 0], 0.14, 0.15, 0.12, HOTEL_PALETTE.ivory);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      this.sphere(
        g,
        [Math.sin(a) * 0.265, 0.3, Math.cos(a) * 0.265],
        [0.035, 0.037, 0.035],
        HOTEL_PALETTE.red,
      );
    }
    this.cylinder(g, [0, 0.66, 0], 0.016, 0.016, 0.24, HOTEL_PALETTE.gold);
    const flame = this.sphere(g, [0, 0.81, 0], [0.024, 0.05, 0.024], HOTEL_PALETTE.lightGold);
    flame.material = this.mat('#ffcc8e', 0, 0.3, true);
    return g;
  }
  createFish(): THREE.Group {
    const g = new THREE.Group();
    this.sphere(g, [0, 0.44, 0], [0.37, 0.16, 0.12], '#88b3ab', 0.3);
    const tail = this.mesh(
      this.geo('fish-tail', () => new THREE.ConeGeometry(0.16, 0.28, 3)),
      this.mat(HOTEL_PALETTE.gold),
      [-0.4, 0.44, 0],
    );
    tail.rotation.z = -Math.PI / 2;
    g.add(tail);
    this.sphere(g, [0.23, 0.48, 0.111], [0.037, 0.037, 0.012], HOTEL_PALETTE.ivory);
    this.sphere(g, [0.236, 0.48, 0.124], [0.015, 0.017, 0.007], HOTEL_PALETTE.ink);
    const fin = this.mesh(
      this.geo('fish-fin', () => new THREE.ConeGeometry(0.1, 0.18, 3)),
      this.mat(HOTEL_PALETTE.teal),
      [0, 0.6, 0],
    );
    fin.scale.z = 0.2;
    g.add(fin);
    return g;
  }
  createHat(): THREE.Group {
    const g = new THREE.Group();
    this.cylinder(g, [0, 0.025, 0], 0.32, 0.32, 0.05, HOTEL_PALETTE.ink, 0.1);
    this.cylinder(g, [0, 0.23, 0], 0.2, 0.225, 0.38, HOTEL_PALETTE.ink, 0.1);
    this.cylinder(g, [0, 0.12, 0], 0.226, 0.226, 0.1, HOTEL_PALETTE.wine);
    return g;
  }
  createFlower(): THREE.Group {
    const g = new THREE.Group();
    this.curve(
      g,
      [
        [0, 0, 0],
        [0.05, 0.4, 0],
        [0, 0.75, 0],
      ],
      0.015,
      HOTEL_PALETTE.jade,
      0,
    );
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      this.sphere(
        g,
        [Math.sin(a) * 0.09, 0.75 + Math.cos(a) * 0.09, 0],
        [0.075, 0.085, 0.04],
        HOTEL_PALETTE.red,
      );
    }
    this.sphere(g, [0, 0.75, 0.035], [0.045, 0.045, 0.025], HOTEL_PALETTE.lightGold);
    return g;
  }

  private accent(model: THREE.Group, color?: string): THREE.Group {
    if (!color) return model;
    // Recolour the object's principal material, preserving brass, face and trim details.
    const first = model.children.find((c) => c instanceof THREE.Mesh) as THREE.Mesh | undefined;
    const source = first?.material;
    if (source instanceof THREE.MeshStandardMaterial)
      model.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material === source)
          child.material = this.mat(color, source.metalness, source.roughness);
      });
    return model;
  }
  createProp(
    kind: string,
    color?: string,
    options: { foregroundCutaway?: boolean } = {},
  ): THREE.Group {
    if (kind === 'vase') return this.createVase(color);
    if (kind === 'clock') return this.accent(this.createClock(), color);
    if (kind === 'gramophone') return this.accent(this.createGramophone(), color);
    if (kind === 'suitcase') return this.accent(this.createSuitcase(), color);
    if (kind === 'mask') return this.accent(this.createMask(), color);
    if (kind === 'candle') return this.accent(this.createCandle(), color);
    if (kind === 'portrait') return this.accent(this.createPortrait(), color);
    if (kind === 'chair') return this.accent(this.createChair(), color);
    if (kind === 'umbrella') {
      const umbrella = this.createUmbrella();
      if (color)
        umbrella.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material === this.mat(HOTEL_PALETTE.wine))
            child.material = this.mat(color);
        });
      return umbrella;
    }
    if (kind === 'cup') return this.createCup(color);
    if (kind === 'plate') return this.createPlate();
    if (kind === 'teapot') return this.createTeapot(color);
    if (kind === 'cake') return this.createCake();
    if (kind === 'fish') return this.createFish();
    if (kind === 'hat') return this.createHat();
    if (kind === 'flower') return this.createFlower();
    if (kind === 'chandelier') return this.createChandelier();
    const g = new THREE.Group();
    if (kind === 'mirror') {
      if (options.foregroundCutaway) {
        // A deliberate architectural section, not a transparent whole room.
        // The low polished band and full-height brass outline still identify
        // the mirror boundary without covering the guests behind it.
        this.box(g, [0, 0.105, 0], [1.05, 0.25, 0.1], HOTEL_PALETTE.gold, 0.65);
        this.box(g, [0, 0.11, 0.057], [1, 0.19, 0.025], '#73a8a2', 0.85);
        this.box(g, [0, 0.238, 0], [1.055, 0.022, 0.11], HOTEL_PALETTE.lightGold, 0.75);
        for (const x of [-0.514, 0.514])
          this.box(g, [x, 0.5, 0], [0.022, 1.04, 0.08], HOTEL_PALETTE.gold, 0.65);
        this.box(g, [0, 1.012, 0], [1.05, 0.016, 0.065], HOTEL_PALETTE.gold, 0.65);
        for (const x of [-0.32, 0.06, 0.34]) {
          const glint = this.box(g, [x, 0.11, 0.077], [0.045, 0.175, 0.006], '#b6d5c7', 0.8);
          glint.rotation.z = -0.26;
        }
      } else {
        this.box(g, [0, 0.5, 0], [1.05, 1.04, 0.1], HOTEL_PALETTE.gold, 0.65);
        this.box(g, [0, 0.51, 0.057], [0.9, 0.89, 0.025], '#73a8a2', 0.85);
        this.box(g, [-0.28, 0.51, 0.075], [0.025, 0.88, 0.015], HOTEL_PALETTE.lightGold, 0.8);
        this.box(g, [0.28, 0.51, 0.075], [0.025, 0.88, 0.015], HOTEL_PALETTE.lightGold, 0.8);
        const glint = this.box(g, [0.05, 0.56, 0.078], [0.2, 0.85, 0.006], '#b6d5c7', 0.8);
        glint.rotation.z = -0.26;
      }
    } else if (kind === 'pedestal') {
      this.softBox(g, [0, 0.055, 0], [0.65, 0.11, 0.65], HOTEL_PALETTE.wood);
      this.cylinder(g, [0, 0.37, 0], 0.22, 0.27, 0.55, HOTEL_PALETTE.teal, 0.2, 8);
      this.softBox(g, [0, 0.69, 0], [0.59, 0.13, 0.51], HOTEL_PALETTE.gold, 0.6);
      for (let i = 0; i < 3; i++)
        this.cylinder(
          g,
          [-0.16 + i * 0.16, 0.83, 0],
          0.045,
          0.045,
          0.15,
          HOTEL_PALETTE.lightGold,
          0.7,
        );
    } else if (kind === 'cover' || kind === 'crate' || kind === 'shadow-prop') {
      this.softBox(g, [0, 0.48, 0], [0.92, 0.96, 0.65], color ?? HOTEL_PALETTE.wine);
      for (const x of [-0.4, 0.4])
        this.box(g, [x, 0.5, 0.34], [0.035, 0.9, 0.025], HOTEL_PALETTE.gold, 0.55);
      this.box(g, [0, 0.9, 0.34], [0.82, 0.035, 0.025], HOTEL_PALETTE.gold, 0.55);
      const emblem = this.torus(g, [0, 0.5, 0.35], 0.19, 0.015, HOTEL_PALETTE.gold);
      emblem.scale.y = 1.35;
    } else if (kind === 'bullet' || kind === 'ball') {
      const r = kind === 'bullet' ? 0.085 : 0.19;
      this.sphere(
        g,
        [0, 0, 0],
        [r, r, r],
        color ?? HOTEL_PALETTE.ivory,
        kind === 'ball' ? 0.45 : 0,
      );
      if (kind === 'bullet')
        g.children.forEach((c) => {
          (c as THREE.Mesh).material = this.mat('#ffdb90', 0, 0.3, true);
        });
      else {
        const seam = this.torus(g, [0, 0, 0], 0.187, 0.008, HOTEL_PALETTE.gold);
        seam.rotation.y = 0.8;
      }
    } else if (kind === 'squad' || kind === 'actor' || kind === 'passenger') {
      const rig = this.createCharacter(color ?? HOTEL_PALETTE.ivory, kind === 'squad' ? 2 : 1);
      g.add(rig.root);
      g.userData.rig = rig;
      if (kind === 'squad') {
        rig.root.scale.setScalar(0.66);
        const baton = this.box(g, [0.23, 0.45, 0.13], [0.045, 0.5, 0.045], HOTEL_PALETTE.gold, 0.7);
        baton.rotation.z = 0.3;
      }
      if (kind === 'passenger') {
        const bag = this.createSuitcase();
        bag.scale.setScalar(0.42);
        bag.position.set(-0.3, 0.03, 0);
        g.add(bag);
        g.scale.setScalar(0.66);
      }
    } else if (kind === 'control-point' || kind === 'target') {
      this.cylinder(g, [0, 0.025, 0], 0.65, 0.68, 0.05, color ?? HOTEL_PALETTE.teal, 0.2, 48);
      const t = this.torus(g, [0, 0.065, 0], 0.6, 0.018, HOTEL_PALETTE.lightGold);
      t.rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        this.diamond(
          g,
          [Math.sin(a) * 0.45, 0.08, Math.cos(a) * 0.45],
          [0.07, 0.035, 0.07],
          HOTEL_PALETTE.gold,
        );
      }
      if (kind === 'control-point') {
        this.cylinder(g, [0, 0.4, 0], 0.018, 0.018, 0.8, HOTEL_PALETTE.gold, 0.6);
        this.box(g, [0.16, 0.69, 0], [0.3, 0.19, 0.025], color ?? HOTEL_PALETTE.wine);
      }
    } else if (kind === 'scenery' || kind === 'hazard' || kind === 'saw') {
      if (kind === 'saw') {
        // A horizontal cutting disc spins on a fixed vertical shaft. The
        // approaching chair meets the near edge of the disc, not its face.
        this.cylinder(g, [0, 0.08, 0], 0.31, 0.35, 0.16, HOTEL_PALETTE.charcoal, 0.35, 16);
        this.cylinder(g, [0, 0.55, 0], 0.075, 0.09, 0.96, '#6f777a', 0.75, 12);
        this.cylinder(g, [0, 0.98, 0], 0.18, 0.18, 0.12, HOTEL_PALETTE.charcoal, 0.5, 16);
        const wheel = new THREE.Group();
        wheel.name = 'saw-wheel';
        wheel.position.y = 1.05;
        g.add(wheel);
        this.cylinder(wheel, [0, 0, 0], 0.47, 0.47, 0.055, '#a4b0b2', 0.8, 32);
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          const tooth = this.box(
            wheel,
            [Math.sin(a) * 0.47, 0, Math.cos(a) * 0.47],
            [0.1, 0.05, 0.14],
            HOTEL_PALETTE.ivory,
            0.75,
          );
          tooth.rotation.y = a;
        }
        this.cylinder(wheel, [0, 0.05, 0], 0.085, 0.085, 0.035, HOTEL_PALETTE.gold, 0.7, 12);
        // One off-centre mark makes the spin visible even at a glance.
        this.box(wheel, [0.25, 0.038, 0], [0.17, 0.012, 0.055], HOTEL_PALETTE.red, 0.5);
      } else {
        this.box(g, [0, 0.3, 0], [0.96, 0.6, 0.96], HOTEL_PALETTE.charcoal, 0.3);
        for (const x of [-0.34, 0.34])
          this.box(g, [x, 0.3, 0.49], [0.09, 0.59, 0.02], HOTEL_PALETTE.gold, 0.6);
      }
    } else if (kind === 'hoop') {
      this.torus(g, [0, 0, 0], 0.5, 0.025, color ?? HOTEL_PALETTE.lightGold, 0.65);
      this.torus(g, [0, 0, 0], 0.46, 0.009, HOTEL_PALETTE.ivory, 0.4);
    } else if (
      kind === 'platform' ||
      kind === 'tile' ||
      kind === 'dance-tile' ||
      kind === 'dance-floor' ||
      kind === 'ballet-tile' ||
      kind === 'goal-tile' ||
      kind === 'hazard-tile' ||
      kind === 'trapdoor'
    ) {
      this.box(
        g,
        [0, -0.09, 0],
        [1, 0.18, 1],
        kind === 'trapdoor'
          ? HOTEL_PALETTE.wood
          : kind === 'hazard-tile'
            ? HOTEL_PALETTE.wine
            : HOTEL_PALETTE.teal,
        0.25,
      );
      for (const x of [-0.47, 0.47])
        this.box(g, [x, 0.006, 0], [0.025, 0.015, 0.95], HOTEL_PALETTE.gold, 0.65);
      for (const z of [-0.47, 0.47])
        this.box(g, [0, 0.006, z], [0.95, 0.015, 0.025], HOTEL_PALETTE.gold, 0.65);
      if (kind === 'trapdoor') {
        this.box(g, [0, 0.015, 0], [0.028, 0.022, 1], HOTEL_PALETTE.ink);
        this.torus(g, [0.15, 0.035, 0], 0.06, 0.008, HOTEL_PALETTE.gold).rotation.x = Math.PI / 2;
      }
      if (kind === 'goal-tile') {
        const t = this.torus(g, [0, 0.025, 0], 0.25, 0.025, HOTEL_PALETTE.lightGold);
        t.rotation.x = Math.PI / 2;
        this.diamond(g, [0, 0.045, 0], [0.13, 0.025, 0.13], HOTEL_PALETTE.ivory);
      }
      if (kind === 'hazard-tile') {
        for (const a of [-Math.PI / 4, Math.PI / 4]) {
          const cross = this.box(g, [0, 0.027, 0], [0.7, 0.025, 0.08], HOTEL_PALETTE.red);
          cross.rotation.y = a;
        }
      }
      if (kind === 'dance-floor') {
        this.box(g, [0, 0.02, 0], [0.035, 0.02, 0.88], HOTEL_PALETTE.gold, 0.7);
        for (const x of [-0.22, 0.22]) {
          const toe = this.diamond(g, [x, 0.04, -0.12], [0.11, 0.025, 0.16], HOTEL_PALETTE.ivory);
          toe.rotation.y = x < 0 ? -0.15 : 0.15;
        }
      }
    } else if (kind === 'cabin') {
      this.box(g, [0, 0.035, 0], [0.9, 0.12, 0.85], HOTEL_PALETTE.gold, 0.5);
      this.box(g, [0, 0.8, -0.38], [0.9, 1.6, 0.07], HOTEL_PALETTE.wine);
      for (const x of [-0.42, 0.42]) {
        this.box(g, [x, 0.8, 0], [0.045, 1.6, 0.83], HOTEL_PALETTE.gold, 0.7);
        this.box(g, [x * 0.75, 0.8, -0.33], [0.025, 1.48, 0.025], HOTEL_PALETTE.gold, 0.6);
      }
      this.box(g, [0, 1.59, 0], [0.95, 0.12, 0.9], HOTEL_PALETTE.gold, 0.6);
      this.box(g, [0, 0.81, -0.32], [0.6, 0.9, 0.025], HOTEL_PALETTE.wood);
      this.box(g, [0, 0.85, -0.29], [0.5, 0.78, 0.015], '#7d9c94', 0.6);
      this.sphere(g, [0, 1.43, -0.1], [0.08, 0.045, 0.08], HOTEL_PALETTE.ivory);
    } else if (kind === 'rail') {
      this.box(g, [0, 0.5, 0], [0.06, 1, 0.06], HOTEL_PALETTE.gold, 0.6);
    } else if (kind === 'floor') {
      this.box(g, [0, -0.04, 0], [1, 0.08, 1], HOTEL_PALETTE.wood);
      this.box(g, [0, 0.01, 0.47], [1, 0.025, 0.035], HOTEL_PALETTE.gold, 0.65);
    } else if (kind === 'paddle') {
      this.box(g, [0, 0.12, 0], [1, 0.24, 0.18], color ?? HOTEL_PALETTE.wine, 0.25);
      this.box(g, [0, 0.24, 0], [0.92, 0.04, 0.13], HOTEL_PALETTE.gold, 0.6);
    } else if (kind === 'goal') {
      this.box(g, [0, 0.02, 0], [1, 0.04, 0.1], color ?? HOTEL_PALETTE.gold, 0.4);
      for (const x of [-0.48, 0.48]) {
        this.box(g, [x, 0.27, 0], [0.045, 0.54, 0.16], HOTEL_PALETTE.gold, 0.6);
        this.diamond(g, [x, 0.59, 0], [0.05, 0.07, 0.05], color ?? HOTEL_PALETTE.gold);
      }
      const barrier = this.box(g, [0, 0.23, 0], [0.95, 0.46, 0.15], HOTEL_PALETTE.wood, 0.3);
      barrier.name = 'closed-goal';
      barrier.visible = false;
    } else if (kind === 'table') {
      this.cylinder(g, [0, -0.09, 0], 1, 1, 0.18, HOTEL_PALETTE.wood, 0.2, 64);
      this.cylinder(g, [0, 0.01, 0], 0.97, 0.97, 0.035, HOTEL_PALETTE.wine, 0, 64);
      const rim = this.torus(g, [0, 0.035, 0], 0.975, 0.012, HOTEL_PALETTE.gold);
      rim.rotation.x = Math.PI / 2;
    } else if (kind === 'gate') {
      for (const x of [-0.47, 0.47])
        this.box(g, [x, 0.65, 0], [0.07, 1.3, 0.1], HOTEL_PALETTE.gold, 0.7);
      for (let i = 0; i < 7; i++)
        this.box(g, [-0.42 + i * 0.14, 0.64, 0], [0.026, 1.25, 0.035], HOTEL_PALETTE.gold, 0.6);
      this.box(g, [0, 1.25, 0], [1, 0.06, 0.1], HOTEL_PALETTE.gold, 0.7);
    } else if (kind === 'curtain') {
      for (let i = 0; i < 12; i++)
        this.cylinder(g, [-0.48 + i * 0.087, 0.5, 0], 0.065, 0.065, 1, HOTEL_PALETTE.velvet, 0, 10);
      this.box(g, [0, 1.02, 0], [1.1, 0.06, 0.13], HOTEL_PALETTE.gold, 0.7);
    } else if (kind === 'spotlight' || kind === 'lamp') {
      this.cylinder(g, [0, 0.04, 0], 0.23, 0.26, 0.08, HOTEL_PALETTE.gold, 0.6);
      this.cylinder(g, [0, 0.67, 0], 0.025, 0.025, 1.3, HOTEL_PALETTE.gold, 0.6);
      const shade = this.cylinder(g, [0, 1.38, 0], 0.18, 0.32, 0.37, HOTEL_PALETTE.teal, 0.3, 12);
      shade.rotation.z = kind === 'spotlight' ? -0.7 : 0;
      const bulb = this.sphere(g, [0.09, 1.28, 0.12], [0.12, 0.09, 0.08], HOTEL_PALETTE.ivory);
      bulb.material = this.mat('#ffdca9', 0, 0.3, true);
    } else if (kind === 'screen') {
      this.box(g, [0, 0.5, 0], [1.06, 1.06, 0.06], HOTEL_PALETTE.gold, 0.6);
      this.box(g, [0, 0.5, 0.04], [0.96, 0.96, 0.015], HOTEL_PALETTE.ivory);
    } else if (kind === 'lever') {
      this.box(g, [0, 0.08, 0], [0.4, 0.16, 0.3], HOTEL_PALETTE.wood);
      const lever = this.cylinder(g, [0, 0.3, 0], 0.02, 0.02, 0.45, HOTEL_PALETTE.gold, 0.7);
      lever.rotation.x = -0.35;
      this.sphere(g, [0, 0.51, -0.08], [0.08, 0.08, 0.08], color ?? HOTEL_PALETTE.red, 0.2);
    } else if (kind === 'note') {
      this.diamond(g, [0, 0.08, 0], [0.14, 0.06, 0.14], color ?? HOTEL_PALETTE.lightGold);
    } else if (kind === 'shadow' || kind === 'projection') {
      const plane = this.mesh(
        this.geo('shadow-plane', () => new THREE.PlaneGeometry(1, 1)),
        this.flat('#0b1721', 0.8),
        [0, 0.5, 0],
      );
      g.add(plane);
    } else if (kind === 'moon') {
      const moon = this.cylinder(g, [0, 0.65, 0], 0.43, 0.43, 0.055, HOTEL_PALETTE.ivory);
      moon.rotation.x = Math.PI / 2;
      for (const [x, y, r] of [
        [-0.15, 0.8, 0.08],
        [0.18, 0.61, 0.055],
        [-0.03, 0.4, 0.045],
      ]) {
        const crater = this.torus(g, [x, y, 0.034], r, 0.008, HOTEL_PALETTE.gold);
        crater.scale.y = 0.8;
      }
      this.cylinder(g, [0, 0.17, 0], 0.015, 0.015, 0.34, HOTEL_PALETTE.gold, 0.6);
    } else if (kind === 'bell') {
      this.lathe(
        g,
        'bell',
        [
          [0.2, 0.15],
          [0.22, 0.18],
          [0.15, 0.26],
          [0.12, 0.44],
          [0.07, 0.51],
          [0, 0.53],
        ],
        HOTEL_PALETTE.gold,
        0.7,
      );
      this.torus(g, [0, 0.6, 0], 0.07, 0.012, HOTEL_PALETTE.gold);
      this.sphere(g, [0, 0.12, 0], [0.045, 0.05, 0.045], HOTEL_PALETTE.wood);
    } else {
      // Decorative plinth for an explicitly unknown prop; telemetry remains visible to dev tools.
      this.cylinder(g, [0, 0.12, 0], 0.27, 0.3, 0.24, color ?? HOTEL_PALETTE.teal, 0.3, 8);
      this.diamond(g, [0, 0.42, 0], [0.18, 0.22, 0.18], HOTEL_PALETTE.gold);
      g.userData.unknownKind = kind;
    }
    if (kind === 'saw') {
      const wheel = g.getObjectByName('saw-wheel');
      if (wheel instanceof THREE.Group) this.batchStatic(wheel);
    }
    return g;
  }

  private column(g: THREE.Group, x: number, z: number, height = 4): void {
    this.box(g, [x, 0.12, z], [0.62, 0.24, 0.62], HOTEL_PALETTE.charcoal, 0.2);
    this.cylinder(
      g,
      [x, height / 2 + 0.1, z],
      0.21,
      0.24,
      height - 0.2,
      HOTEL_PALETTE.teal,
      0.15,
      12,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      this.cylinder(
        g,
        [x + Math.sin(a) * 0.215, height / 2 + 0.13, z + Math.cos(a) * 0.215],
        0.013,
        0.013,
        height - 0.45,
        HOTEL_PALETTE.gold,
        0.55,
        6,
      );
    }
    this.box(g, [x, height, z], [0.57, 0.17, 0.57], HOTEL_PALETTE.gold, 0.6);
    this.box(g, [x, height + 0.12, z], [0.66, 0.1, 0.66], HOTEL_PALETTE.charcoal, 0.25);
  }
  private sconce(g: THREE.Group, x: number, y: number, z: number): void {
    this.box(g, [x, y, z], [0.3, 0.74, 0.08], HOTEL_PALETTE.gold, 0.6);
    this.box(g, [x, y, z + 0.06], [0.21, 0.56, 0.05], HOTEL_PALETTE.ivory);
    const luminous = this.box(g, [x, y, z + 0.1], [0.14, 0.44, 0.025], HOTEL_PALETTE.lightGold);
    luminous.material = this.mat('#ffcd8d', 0, 0.4, true);
    for (const dx of [-0.12, 0.12])
      this.box(g, [x + dx, y, z + 0.11], [0.025, 0.68, 0.03], HOTEL_PALETTE.gold, 0.7);
  }
  private fan(g: THREE.Group, x: number, y: number, z: number, scale = 1): void {
    const fan = new THREE.Group();
    fan.position.set(x, y, z);
    fan.scale.setScalar(scale);
    g.add(fan);
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 10;
      const ray = this.box(
        fan,
        [Math.sin(a) * 0.5, Math.cos(a) * 0.5, 0],
        [0.035, 0.98, 0.025],
        HOTEL_PALETTE.gold,
        0.7,
      );
      ray.rotation.z = -a;
    }
    this.torus(fan, [0, 0, 0], 0.98, 0.016, HOTEL_PALETTE.gold, 0.7, Math.PI).rotation.z = 0;
    this.sphere(fan, [0, 0, 0.01], [0.14, 0.14, 0.05], HOTEL_PALETTE.lightGold, 0.6);
  }
  private floor(g: THREE.Group, wood = false, pit = false): void {
    this.box(
      g,
      [0, pit ? -1.2 : -0.3, 0],
      [12.4, pit ? 0.24 : 0.5, 11.8],
      HOTEL_PALETTE.charcoal,
      0.1,
    );
    if (pit) {
      this.box(g, [0, -1.055, 0], [11.7, 0.04, 11.1], HOTEL_PALETTE.ink);
      return;
    }
    const geometry = this.geo('floor-tile', () => new THREE.BoxGeometry(1, 1, 1));
    for (let parity = 0; parity < 2; parity++) {
      const boards: { at: Point; size: Point; yaw: number }[] = [];
      if (wood) {
        // Basket-weave parquet. Hundreds of slats remain two instanced draws;
        // the little bevel/joints carry scale without a busy carpet overlay.
        const tile = 0.92;
        for (let x = 0; x < 12; x++) for (let z = 0; z < 12; z++) {
          const turned = (x + z) % 2 === 1;
          for (let slat = 0; slat < 3; slat++) {
            if ((x * 7 + z * 3 + slat) % 2 !== parity) continue;
            const offset = (slat - 1) * tile / 3;
            boards.push({
              at: [(x - 5.5) * tile + (turned ? 0 : offset), -0.015,
                (z - 5.5) * tile + (turned ? offset : 0)],
              size: [tile / 3 - 0.008, 0.03, tile - 0.012],
              yaw: turned ? Math.PI / 2 : 0,
            });
          }
        }
      } else {
        for (let x = 0; x < 11; x++) for (let z = 0; z < 11; z++) {
          if ((x + z) % 2 !== parity) continue;
          boards.push({ at: [(x - 5) * 1.04, -0.015, (z - 5) * 1.04],
            size: [1.025, 0.03, 1.025], yaw: ((x * 7 + z) % 4) * Math.PI / 2 });
        }
      }
      const instanced = new THREE.InstancedMesh(
        geometry,
        this.surface(wood ? 'walnut' : 'marble',
          wood ? (parity ? '#72533f' : '#604633') : parity ? '#253e3e' : '#a7ada0'),
        boards.length,
      );
      const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion();
      boards.forEach((board, i) => {
        quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), board.yaw);
        matrix.compose(new THREE.Vector3(...board.at), quaternion, new THREE.Vector3(...board.size));
        instanced.setMatrixAt(i, matrix);
        const shade = 0.9 + ((i * 37) % 17) / 100;
        instanced.setColorAt(i, new THREE.Color(shade, shade, shade));
      });
      instanced.receiveShadow = true;
      g.add(instanced);
    }
    // Walnut field border and fine brass inlay stop the tile grid at the walls.
    for (const x of [-5.66, 5.66]) {
      const board = this.box(g, [x, -0.015, 0], [0.24, 0.03, 11.55], HOTEL_PALETTE.wood);
      board.material = this.surface('walnut', '#594232');
    }
    for (const z of [-5.66, 5.66]) {
      const board = this.box(g, [0, -0.015, z], [11.55, 0.03, 0.24], HOTEL_PALETTE.wood);
      board.material = this.surface('walnut', '#594232');
    }
    for (const x of [-5.75, 5.75])
      this.box(g, [x, 0.005, 0], [0.04, 0.02, 11.6], HOTEL_PALETTE.gold, 0.6);
    for (const z of [-5.6, 5.6])
      this.box(g, [0, 0.005, z], [11.55, 0.02, 0.04], HOTEL_PALETTE.gold, 0.6);
  }
  createRoom(gameId: GameId): THREE.Group {
    const g = new THREE.Group();
    g.name = `hotel-room-${gameId}`;
    const theater = ['second-take', 'prompter', 'ballet', 'silent-cinema'].includes(gameId);
    const voidFloor = ['chandeliers', 'waltz', 'billiards', 'ballet'].includes(gameId);
    this.floor(g, theater || gameId === 'banquet', voidFloor);
    const backWall = this.box(
      g,
      [0, 2.45, -5.8],
      [12.25, 5, 0.28],
      theater ? HOTEL_PALETTE.wine : HOTEL_PALETTE.teal,
    );
    backWall.material = this.surface('wallpaper', theater ? '#713c47' : '#315d5a');
    // Recessed, framed wainscot and a layered cornice give the cutaway room
    // architectural depth. All parts stay behind the existing play boundary.
    for (let panel = 0; panel < 8; panel++) {
      const x = -5.25 + panel * 1.5;
      const inset = this.softBox(g, [x, 0.84, -5.61], [1.34, 1.18, 0.09], HOTEL_PALETTE.wood);
      inset.material = this.surface('walnut', '#48352d');
      for (const dx of [-0.62, 0.62])
        this.box(g, [x + dx, 0.84, -5.55], [0.025, 1.09, 0.018], HOTEL_PALETTE.gold, 0.6);
      for (const y of [0.31, 1.37])
        this.box(g, [x, y, -5.55], [1.25, 0.025, 0.018], HOTEL_PALETTE.gold, 0.6);
    }
    this.box(g, [0, 1.49, -5.54], [12.16, 0.11, 0.17], HOTEL_PALETTE.wood);
    this.box(g, [0, 1.56, -5.48], [12.16, 0.028, 0.075], HOTEL_PALETTE.gold, 0.65);
    for (const [y, depth] of [[4.49, 0.28], [4.58, 0.36], [4.66, 0.43]])
      this.box(g, [0, y, -5.64], [12.3, 0.095, depth], HOTEL_PALETTE.charcoal);
    this.box(g, [0, 0.25, -5.6], [12.2, 0.5, 0.1], HOTEL_PALETTE.wood);
    this.box(g, [-6.05, 1.08, -0.8], [0.22, 2.2, 9.9], HOTEL_PALETTE.charcoal);
    // The fixed gameplay camera looks from +X/+Z. Section the near wall at
    // skirting height, preserving an opaque teal/brass edge and the back corner.
    this.box(g, [6.05, 0.13, -0.8], [0.22, 0.3, 9.9], HOTEL_PALETTE.charcoal);
    this.box(g, [6.05, 0.295, -0.8], [0.27, 0.035, 9.9], HOTEL_PALETTE.gold, 0.65);
    this.box(g, [6.05, 1.08, -5], [0.22, 2.2, 1.5], HOTEL_PALETTE.charcoal);
    for (const y of [0.52, 3.95, 4.35])
      this.box(g, [0, y, -5.62], [12.2, 0.055, 0.055], HOTEL_PALETTE.gold, 0.65);
    for (const x of [-5.55, -3.15, 3.15, 5.55]) this.column(g, x, -5.38, 4.12);
    this.sconce(g, -4.35, 2.5, -5.56);
    this.sconce(g, 4.35, 2.5, -5.56);
    this.fan(g, 0, 3.45, -5.52, 1.5);
    for (const x of [-5.4, 5.4]) {
      const vase = this.createVase();
      vase.position.set(x, 0.05, -4.25);
      vase.scale.setScalar(1.3);
      g.add(vase);
    }
    if (theater) {
      if (gameId !== 'ballet') {
        // The existing wooden floor is at physical y=0. A raised decorative
        // deck would bury actor feet and the low trapdoor model.
        this.box(g, [0, 0.012, -1.66], [9.3, 0.024, 0.06], HOTEL_PALETTE.gold, 0.7);
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 7; i++) {
          const x = side * (3.9 + i * 0.16);
          this.cylinder(g, [x, 2.25, -4.9], 0.16, 0.19, 4.4, HOTEL_PALETTE.velvet, 0, 12);
        }
        this.curve(
          g,
          [
            [side * 3.8, 2.1, -4.75],
            [side * 4.22, 1.9, -4.6],
            [side * 4.8, 2.3, -4.75],
          ],
          0.06,
          HOTEL_PALETTE.gold,
          0.6,
        );
      }
      this.box(g, [0, 4.48, -4.92], [10.1, 0.28, 0.6], HOTEL_PALETTE.wine);
      for (let i = 0; i < 18; i++)
        this.sphere(g, [-4.7 + i * 0.55, 4.24, -4.65], [0.29, 0.2, 0.12], HOTEL_PALETTE.velvet);
      for (let i = 0; i < 11; i++) {
        const foot = this.sphere(
          g,
          [-4.25 + i * 0.85, 0.21, gameId === 'ballet' ? -4.7 : -1.54],
          [0.055, 0.06, 0.045],
          HOTEL_PALETTE.lightGold,
        );
        foot.material = this.mat('#ffd59b', 0, 0.3, true);
      }
      if (gameId === 'second-take') {
        for (const z of [-2, 0]) {
          this.box(g, [0, 0.63, z], [9.6, 0.14, 1.25], HOTEL_PALETTE.wood);
          this.box(g, [0, 0.71, z], [9.65, 0.035, 1.3], HOTEL_PALETTE.gold, 0.6);
          for (const x of [-4.1, 4.1])
            this.box(g, [x, 0.3, z], [0.2, 0.6, 0.7], HOTEL_PALETTE.charcoal);
        }
        this.box(g, [0, 0.025, 2.85], [9.7, 0.04, 0.15], HOTEL_PALETTE.wine);
        for (let i = 0; i < 12; i++) {
          const stripe = this.box(
            g,
            [-4.3 + i * 0.78, 0.05, 2.85],
            [0.25, 0.025, 0.15],
            HOTEL_PALETTE.gold,
          );
          stripe.rotation.y = 0.5;
        }
      }
      if (gameId === 'silent-cinema') {
        this.box(g, [0, 2.32, -5.47], [5.3, 2.95, 0.06], HOTEL_PALETTE.gold, 0.6);
        this.box(g, [0, 2.32, -5.42], [5.12, 2.78, 0.035], HOTEL_PALETTE.ivory);
        const camera = new THREE.Group();
        camera.position.set(4.6, 0.05, 2.8);
        g.add(camera);
        this.box(camera, [0, 1.1, 0], [0.6, 0.45, 0.38], HOTEL_PALETTE.ink);
        for (const x of [-0.19, 0.19]) {
          const reel = this.cylinder(camera, [x, 1.46, 0], 0.2, 0.2, 0.07, HOTEL_PALETTE.gold, 0.6);
          reel.rotation.x = Math.PI / 2;
        }
        this.cylinder(
          camera,
          [0, 1.1, -0.32],
          0.11,
          0.15,
          0.3,
          HOTEL_PALETTE.gold,
          0.6,
        ).rotation.x = Math.PI / 2;
        for (const x of [-0.23, 0.23])
          this.curve(
            camera,
            [
              [0, 0.95, 0],
              [x, 0.05, 0.15],
            ],
            0.035,
            HOTEL_PALETTE.gold,
          );
      }
      if (gameId === 'prompter') {
        for (const x of [-4.3, 4.3]) {
          this.box(g, [x, 0.55, 1.5], [1.2, 1.1, 0.75], HOTEL_PALETTE.wood);
          this.box(g, [x, 1.12, 1.5], [1.24, 0.08, 0.79], HOTEL_PALETTE.teal);
          for (let i = 0; i < 3; i++)
            this.sphere(
              g,
              [x - 0.35 + i * 0.35, 1.21, 1.6],
              [0.06, 0.035, 0.06],
              i % 2 ? HOTEL_PALETTE.red : HOTEL_PALETTE.lightGold,
            );
        }
        const safety = this.createProp('curtain');
        safety.name = 'obscuring-curtain';
        safety.position.set(0, 0.19, -1.5);
        safety.scale.set(8.5, 3.7, 1);
        safety.visible = false;
        g.add(safety);
        const cue = this.mesh(
          this.geo('stage-cue-mark', () => new THREE.RingGeometry(0.25, 0.32, 32)),
          this.flat(HOTEL_PALETTE.lightGold, 0.9),
          [-4, 0.19, -2.2],
        );
        cue.rotation.x = -Math.PI / 2;
        cue.name = 'stage-cue-mark';
        g.add(cue);
      }
    } else if (gameId === 'ricochet') {
      this.box(g, [0, 0.62, -4.8], [6.7, 1.24, 0.72], HOTEL_PALETTE.wood);
      this.box(g, [0, 1.27, -4.8], [7, 0.13, 0.93], HOTEL_PALETTE.ink, 0.4);
      for (let i = 0; i < 11; i++) {
        const x = -2.7 + i * 0.54;
        this.cylinder(
          g,
          [x, 1.52, -4.97],
          0.06,
          0.07,
          0.42,
          i % 3 ? HOTEL_PALETTE.jade : HOTEL_PALETTE.wine,
          0.3,
        );
      }
      for (const x of [-2.3, 0, 2.3]) {
        const m = this.createProp('mirror');
        m.position.set(x, 1.8, -5.48);
        m.scale.set(1.65, 1.85, 1);
        g.add(m);
      }
      for (const x of [-5.4, 5.4]) {
        this.box(g, [x, 0.42, 0.8], [0.65, 0.84, 4], HOTEL_PALETTE.wine);
        this.box(g, [x, 1.05, 0.8], [0.65, 0.4, 4], HOTEL_PALETTE.velvet);
      }
    } else if (gameId === 'full-house') {
      this.box(g, [0, 0.02, -0.15], [10.2, 0.06, 9.6], HOTEL_PALETTE.wine);
      for (let i = 0; i < 5; i++)
        this.box(g, [-4 + i * 2, 0.06, 0], [0.025, 0.015, 9.2], HOTEL_PALETTE.gold, 0.6);
      for (let i = 0; i < 4; i++)
        this.box(g, [0, 0.06, -3.5 + i * 2.3], [9.4, 0.015, 0.025], HOTEL_PALETTE.gold, 0.6);
      for (const x of [-4.9, 4.9]) {
        const box = this.createProp('cover');
        box.position.set(x, 0.08, -3.7);
        box.scale.set(0.6, 0.8, 0.8);
        g.add(box);
      }
    } else if (gameId === 'chandeliers') {
      for (const x of [-5.5, 5.5])
        for (let j = 0; j < 4; j++)
          this.column(g, x, -3.6 + j * 2.6, x > 0 && j > 0 ? 0.65 : 5.6);
      // Section the near colonnade so its cornice cannot cover the swing route.
      this.box(g, [-5.6, 5.9, 0], [0.22, 0.28, 11.3], HOTEL_PALETTE.gold, 0.6);
      this.box(g, [5.6, 5.9, -4.675], [0.22, 0.28, 1.95], HOTEL_PALETTE.gold, 0.6);
      // Platform entities supply the balcony surfaces at the physical landing level.
      // A second decorative slab here would cover them or cause coplanar flicker.
      for (let j = 0; j < 10; j++)
        this.box(g, [-4.8 + j * 1.06, -1.8, -0.4], [0.04, 2, 0.04], HOTEL_PALETTE.gold, 0.5);
    } else if (gameId === 'lift') {
      this.box(g, [0, 3, -5.5], [10.4, 6, 0.3], HOTEL_PALETTE.wood);
      for (let i = 0; i < 5; i++) {
        this.box(g, [0, i * 1.6, -4.9], [11, 0.14, 1.1], HOTEL_PALETTE.gold, 0.5);
        this.sconce(g, -5, i * 1.6 + 0.8, -5.25);
        this.sconce(g, 5, i * 1.6 + 0.8, -5.25);
      }
      for (const x of [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5])
        for (const dx of [-0.48, 0.48])
          this.box(g, [x + dx, 3.3, -0.35], [0.045, 6.6, 0.06], HOTEL_PALETTE.gold, 0.55);
    } else if (gameId === 'waltz') {
      for (let j = 0; j < 3; j++) {
        const ring = this.torus(g, [0, -0.04, 0], 1.9 + j * 1.4, 0.018, HOTEL_PALETTE.gold);
        ring.rotation.x = Math.PI / 2;
      }
      for (const x of [-4.5, 4.5]) {
        const gram = this.createGramophone();
        gram.position.set(x, 0.1, -3.8);
        gram.scale.setScalar(1.5);
        g.add(gram);
      }
    } else if (gameId === 'shadows') {
      this.box(g, [0, 1.8, -4.7], [10.5, 3.2, 0.12], HOTEL_PALETTE.ivory);
      for (let i = 0; i < 6; i++) {
        this.box(g, [-4.5 + i * 1.8, 1.8, -4.62], [0.035, 3, 0.025], HOTEL_PALETTE.gold, 0.65);
      }
      this.box(g, [0, 0.02, 1.5], [10.2, 0.04, 5], HOTEL_PALETTE.wood);
    } else if (gameId === 'billiards') {
      this.cylinder(g, [0, -0.08, 0], 5.15, 5.25, 0.22, HOTEL_PALETTE.wood, 0.15, 64);
      this.cylinder(g, [0, 0.04, 0], 4.96, 4.96, 0.04, HOTEL_PALETTE.teal, 0, 64);
      const edge = this.torus(g, [0, 0.04, 0], 5.05, 0.055, HOTEL_PALETTE.gold);
      edge.rotation.x = Math.PI / 2;
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12;
        this.diamond(
          g,
          [Math.sin(a) * 4.8, 0.075, Math.cos(a) * 4.8],
          [0.04, 0.02, 0.04],
          HOTEL_PALETTE.ivory,
        );
      }
    } else if (gameId === 'banquet') {
      for (const x of [-4.6, 4.6]) {
        this.box(g, [x, 0.62, -3.9], [1.1, 1.24, 1.3], HOTEL_PALETTE.wood);
        const vase = this.createVase();
        vase.position.set(x, 1.25, -3.9);
        g.add(vase);
      }
      this.cylinder(g, [0, -0.14, 0], 0.3, 0.7, 0.45, HOTEL_PALETTE.gold, 0.65);
      const cloth = this.torus(g, [0, -0.025, 0], 4.7, 0.03, HOTEL_PALETTE.gold);
      cloth.rotation.x = Math.PI / 2;
    }
    // Upper sconces imply a complete space, while the front remains an unobstructed cutaway.
    for (const x of [-5.8, 5.8]) {
      this.box(g, [x, 0.08, 5.5], [0.2, 0.16, 0.2], HOTEL_PALETTE.gold, 0.6);
    }
    this.batchStatic(g);
    return g;
  }
  dispose(): void {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    for (const t of this.textures) t.dispose();
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
    this.surfaces.clear();
  }
}
