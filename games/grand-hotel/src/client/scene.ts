import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Entity, GameId, GamePlayer, HotelView, Locale } from '../types';
import { COLORS, clamp } from '../game-utils';
import { HotelArt, HOTEL_PALETTE, type CharacterRig } from './models';
import { banquetSurfacePlane, banquetSurfaceQuaternion } from './banquet-surface';
import { chandelierGripPosition, poseChandelierGrip } from './chandelier-grip';

interface SceneOptions {
  quality?: 'high' | 'low';
  reducedMotion?: boolean;
}
interface PropRecord {
  root: THREE.Group;
  model: THREE.Group;
  kind: string;
  color: string;
  scaleKey: string;
  entity: Entity;
  highlight?: THREE.Group;
}
interface GuestRecord {
  rig: CharacterRig;
  fixedSaw?: THREE.Group;
  label: THREE.Sprite;
  labelText: string;
  player: GamePlayer;
  deadFor: number;
}
interface Burst {
  group: THREE.Group;
  age: number;
  startedAt: number;
  lifetime: number;
  type: string;
}
const UP = new THREE.Vector3(0, 1, 0);
const SPARK_SIZE = 0.035;
const MODEL_AT_FOOT = new Set([
  'actor',
  'squad',
  'passenger',
  'cabin',
  'vase',
  'clock',
  'gramophone',
  'suitcase',
  'mask',
  'candle',
  'portrait',
  'chair',
  'umbrella',
  'cake',
  'fish',
  'hat',
  'flower',
  'lever',
  'lamp',
  'spotlight',
  'gate',
  'curtain',
  'target',
  'control-point',
  'moon',
  'bell',
]);
const MODEL_AT_TOP = new Set(['table']);
const tNumber = (data: Record<string, unknown> | undefined, key: string, fallback = 0): number =>
  typeof data?.[key] === 'number' ? (data[key] as number) : fallback;

/** A render-only view: never sees authoritative hidden cards, prompts or future events. */
export class HotelScene {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 100);
  private readonly art = new HotelArt();
  private readonly dynamic = new THREE.Group();
  private readonly effects = new THREE.Group();
  private readonly guidance = new THREE.Group();
  private banquetGuide?: THREE.Mesh;
  private banquetGuideEdge?: THREE.LineLoop;
  private balletRoute?: THREE.Line;
  private balletFacing?: THREE.ArrowHelper;
  private prompterLeverGuide?: THREE.Mesh;
  private shadowTargetGuide?: THREE.Line;
  private shadowCastGuide?: THREE.Line;
  private billiardsGoalGuide?: THREE.Mesh;
  private billiardsPaddleGuide?: THREE.Mesh;
  private billiardsBallGuide?: THREE.ArrowHelper;
  private readonly props = new Map<string, PropRecord>();
  private readonly guests = new Map<string, GuestRecord>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(UP.clone(), 0);
  private readonly pointer = new THREE.Vector2();
  private readonly intersection = new THREE.Vector3();
  private readonly ropeEnd = new THREE.Vector3();
  private readonly surfaceYaw = new THREE.Quaternion();
  private readonly burstList: Burst[] = [];
  private readonly resizeObserver: ResizeObserver;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly environment: THREE.WebGLRenderTarget;
  private room: THREE.Group | null = null;
  private gameId: GameId | null = null;
  private phaseId = '';
  private eventSeq = 0;
  private suspended = false;
  private synchronizeEvents = true;
  private time = 0;
  private quality: 'high' | 'low';
  private reducedMotion: boolean;
  private locale: Locale = 'ru';
  private disposed = false;
  private renderRequested = true;
  private banquetTiltX = 0;
  private banquetTiltZ = 0;
  private pointerDown: { x: number; y: number; button: number } | null = null;
  private hovered = '';
  private readonly targets: THREE.Object3D[] = [];
  private readonly resizeHandler = () => this.resize();
  private readonly contextHandler = (event: Event) => event.preventDefault();
  private readonly downHandler = (event: PointerEvent) => {
    if (event.button === 0 || event.button === 2)
      this.pointerDown = { x: event.clientX, y: event.clientY, button: event.button };
  };
  private readonly moveHandler = (event: PointerEvent) => {
    const hit = this.pick(event.clientX, event.clientY);
    this.hovered = hit?.target ?? '';
    this.canvas.style.cursor = this.hovered
      ? 'pointer'
      : this.gameId === 'ricochet'
        ? 'crosshair'
        : 'default';
  };
  private readonly upHandler = (event: PointerEvent) => {
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10) return;
    const hit = this.pick(event.clientX, event.clientY),
      point = hit?.point ?? this.getWorldPoint(event.clientX, event.clientY);
    this.onPick(hit?.target ?? '', point, down.button);
  };
  private readonly leaveHandler = () => {
    this.hovered = '';
    this.pointerDown = null;
  };

  constructor(
    private readonly container: HTMLElement,
    private readonly onPick: (
      target: string,
      point: { x: number; z: number },
      button: number,
    ) => void,
    options: SceneOptions = {},
  ) {
    this.quality = options.quality ?? 'high';
    this.reducedMotion = options.reducedMotion ?? false;
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'hotel-render-surface';
    this.canvas.setAttribute('aria-label', 'Объёмная сцена Гранд-отеля');
    this.canvas.setAttribute('role', 'img');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = this.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(HOTEL_PALETTE.ink);
    this.scene.fog = new THREE.Fog(HOTEL_PALETTE.ink, 26, 48);
    // A filtered indoor reflection field makes brass reflect a room instead
    // of reading as flat yellow paint. Generated locally; no remote HDR asset.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const reflectionRoom = new RoomEnvironment();
    this.environment = pmrem.fromScene(reflectionRoom, 0.045, 0.1, 100);
    reflectionRoom.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.38;
    this.scene.add(new THREE.HemisphereLight('#afc9cd', '#261726', 1.05));
    this.keyLight = new THREE.DirectionalLight('#ffe2b4', 3.15);
    this.keyLight.position.set(-7, 13, 7);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -10;
    this.keyLight.shadow.camera.right = 10;
    this.keyLight.shadow.camera.top = 10;
    this.keyLight.shadow.camera.bottom = -10;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 35;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.035;
    this.scene.add(this.keyLight);
    this.fillLight = new THREE.DirectionalLight('#8bb8cf', 0.9);
    this.fillLight.position.set(7, 7, -6);
    this.scene.add(this.fillLight);
    const stageLight = new THREE.PointLight('#f9ba75', 55, 16, 2);
    stageLight.position.set(0, 4.2, -4);
    this.scene.add(stageLight);
    this.scene.add(this.dynamic, this.effects, this.guidance);
    this.addDust();
    this.container.appendChild(this.canvas);
    this.canvas.addEventListener('pointerdown', this.downHandler);
    this.canvas.addEventListener('pointermove', this.moveHandler);
    this.canvas.addEventListener('pointerup', this.upHandler);
    this.canvas.addEventListener('pointerleave', this.leaveHandler);
    this.canvas.addEventListener('contextmenu', this.contextHandler);
    this.resizeObserver = new ResizeObserver(this.resizeHandler);
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.resizeHandler);
    this.setQuality(this.quality);
    this.resize();
  }
  setLocale(locale: Locale): void {
    this.renderRequested = true;
    if (this.locale !== locale) {
      // Guest captions repaint during update; preserve their rigs and poses.
      // Only captions depend on locale. Keep unlabelled geometry and film
      // hints alive instead of disposing their active GPU resources here.
      for (const [id, prop] of this.props) {
        if (!prop.entity.label) continue;
        this.removeProp(prop);
        this.props.delete(id);
      }
    }
    this.locale = locale;
    this.canvas.setAttribute(
      'aria-label',
      locale === 'ru' ? 'Объёмная сцена Гранд-отеля' : 'Grand Hotel 3D game scene',
    );
  }
  setQuality(quality: 'high' | 'low'): void {
    this.renderRequested = true;
    this.quality = quality;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1),
    );
    this.renderer.shadowMap.enabled = quality === 'high';
    this.resize();
  }
  setReducedMotion(value: boolean): void {
    this.reducedMotion = value;
    this.renderRequested = true;
  }
  setSuspended(value: boolean): void {
    if (value === this.suspended) return;
    this.suspended = value;
    this.synchronizeEvents = true;
    this.renderRequested = true;
    // A resumed connection/visible tab must not replay retained particles or
    // keep a pre-disconnect burst hanging over a restored checkpoint.
    for (const burst of this.burstList) this.effects.remove(burst.group);
    this.burstList.length = 0;
  }
  get needsRender(): boolean {
    return this.renderRequested || this.burstList.length > 0;
  }
  resize(): void {
    if (this.disposed) return;
    this.renderRequested = true;
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width),
      height = Math.max(1, rect.height),
      aspect = width / height;
    this.renderer.setSize(width, height, false);
    const frame = Math.max(this.gameId === 'lift' ? 13.8 : this.gameId === 'chandeliers' ? 13.4 : 12.4, 14.6 / aspect);
    this.camera.left = (-frame * aspect) / 2;
    this.camera.right = (frame * aspect) / 2;
    this.camera.top = frame / 2;
    this.camera.bottom = -frame / 2;
    this.camera.updateProjectionMatrix();
  }
  getWorldPoint(clientX: number, clientY: number): { x: number; z: number } {
    this.setRay(clientX, clientY);
    if (this.gameId === 'banquet')
      banquetSurfacePlane(this.banquetTiltX, this.banquetTiltZ, this.plane);
    else this.plane.set(UP, 0);
    this.raycaster.ray.intersectPlane(this.plane, this.intersection);
    return { x: clamp(this.intersection.x, -7, 7), z: clamp(this.intersection.z, -7, 7) };
  }
  private setRay(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      (-(clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }
  private pick(
    clientX: number,
    clientY: number,
  ): { target: string; point: { x: number; z: number } } | null {
    this.setRay(clientX, clientY);
    const hits = this.raycaster.intersectObjects(this.targets, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== this.dynamic) {
        const id = node.userData.target as string | undefined;
        if (id) {
          const e = this.props.get(id)?.entity;
          if (e) return { target: id, point: { x: e.x, z: e.z } };
        }
        node = node.parent;
      }
    }
    return null;
  }
  private addDust(): void {
    const positions = new Float32Array(80 * 3);
    for (let i = 0; i < 80; i++) {
      positions[i * 3] = Math.sin(i * 131.7) * 6;
      positions[i * 3 + 1] = 0.5 + ((i * 1.317) % 5);
      positions[i * 3 + 2] = Math.cos(i * 91.3) * 5;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: '#ebca91',
      size: 0.025,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const dust = new THREE.Points(geometry, material);
    dust.name = 'hotel-dust';
    this.scene.add(dust);
  }
  private changeRoom(gameId: GameId): void {
    this.clearGuidance();
    if (this.room) this.scene.remove(this.room);
    this.room = this.art.createRoom(gameId);
    this.scene.add(this.room);
    this.gameId = gameId;
    for (const record of this.props.values()) this.removeProp(record);
    this.props.clear();
    this.targets.length = 0;
    for (const burst of this.burstList) this.effects.remove(burst.group);
    this.burstList.length = 0;
    for (const record of this.guests.values()) this.removeGuest(record);
    this.guests.clear();
    if (gameId === 'lift') {
      this.camera.position.set(8, 9.5, 18);
      this.camera.lookAt(0, 2.5, 0);
    } else if (gameId === 'second-take') {
      // Look straight down the chair rails. An oblique camera makes a blade
      // directly in front of a guest appear to be beside the next chair.
      this.camera.position.set(0, 14.5, 17.8);
      this.camera.lookAt(0, 1.05, 0);
    } else if (gameId === 'shadows') {
      this.camera.position.set(7.4, 11.2, 16.4);
      this.camera.lookAt(0, 1.1, -0.4);
    } else {
      this.camera.position.set(8.7, 12.8, 15.8);
      this.camera.lookAt(0, gameId === 'chandeliers' ? 1.35 : 1.05, -0.35);
    }
    this.keyLight.intensity = gameId === 'shadows' ? 2.1 : 3.15;
    this.fillLight.intensity = gameId === 'silent-cinema' ? 0.5 : 0.9;
    this.resize();
  }
  private clearGuidance(): void {
    this.guidance.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Line)
        node.geometry.dispose();
      if (node instanceof THREE.ArrowHelper) {
        node.line.geometry.dispose();
        node.cone.geometry.dispose();
      }
    });
    this.guidance.clear();
    this.banquetGuide = undefined;
    this.banquetGuideEdge = undefined;
    this.balletRoute = undefined;
    this.balletFacing = undefined;
    this.prompterLeverGuide = undefined;
    this.shadowTargetGuide = undefined;
    this.shadowCastGuide = undefined;
    this.billiardsGoalGuide = undefined;
    this.billiardsPaddleGuide = undefined;
    this.billiardsBallGuide = undefined;
  }
  private updateGuidance(view: HotelView): void {
    const own = view.arena.players.find((p) => p.id === view.you);
    if (view.arena.gameId === 'prompter' && own) {
      if (!this.prompterLeverGuide) {
        this.prompterLeverGuide = new THREE.Mesh(
          new THREE.RingGeometry(0.48, 0.61, 36),
          new THREE.MeshBasicMaterial({ color: COLORS[own.seat % COLORS.length], side: THREE.DoubleSide,
            transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }),
        );
        this.prompterLeverGuide.rotation.x = -Math.PI / 2;
        this.guidance.add(this.prompterLeverGuide);
      }
      // Only the delivered, addressed message may identify the correct lever.
      const messages = Array.isArray(view.arena.data.messages) ? view.arena.data.messages : [];
      const message = messages.find((item) => !!item && typeof item === 'object'
        && (item as { to?: string }).to === view.you) as { lever?: string } | undefined;
      const leverList = Array.isArray(view.arena.data.levers) ? view.arena.data.levers : [];
      const ownLever = leverList.some((item) => !!item && typeof item === 'object'
        && (item as { id?: string; owner?: string }).id === message?.lever
        && (item as { owner?: string }).owner === view.you);
      const lever = ownLever && view.arena.entities.find((e) => e.id === message?.lever);
      this.prompterLeverGuide.visible = !!lever && own.alive && view.phase === 'playing';
      if (lever) this.prompterLeverGuide.position.set(lever.x, 0.09, lever.z);
    }
    if (view.arena.gameId === 'shadows' && own) {
      const makeFrame = (color: string) => new THREE.Line(
        new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.95 }),
      );
      if (!this.shadowTargetGuide) {
        this.shadowTargetGuide = makeFrame(COLORS[own.seat % COLORS.length]);
        this.shadowCastGuide = makeFrame('#55e0d0');
        this.guidance.add(this.shadowTargetGuide, this.shadowCastGuide);
      }
      const projection = view.arena.entities.find((e) => e.kind === 'projection' && e.owner === view.you);
      const frame = (line: THREE.Line, x: number, width: number, z: number) => {
        const half = width / 2;
        line.geometry.setFromPoints([
          new THREE.Vector3(x - half, 0.1, z), new THREE.Vector3(x + half, 0.1, z),
          new THREE.Vector3(x + half, 2.05, z), new THREE.Vector3(x - half, 2.05, z),
          new THREE.Vector3(x - half, 0.1, z),
        ]);
        line.geometry.computeBoundingSphere();
      };
      this.shadowTargetGuide.visible = !!projection && own.alive && view.phase === 'playing';
      this.shadowCastGuide!.visible = this.shadowTargetGuide.visible;
      if (projection) {
        frame(this.shadowTargetGuide, own.x, 0.48, -2.75);
        frame(this.shadowCastGuide!, projection.x, projection.sx ?? 1, -2.7);
      }
    }
    if (view.arena.gameId === 'billiards' && own) {
      const color = COLORS[own.seat % COLORS.length];
      if (!this.billiardsGoalGuide) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(25 * 2 * 3), 3));
        const indices: number[] = [];
        for (let i = 0; i < 24; i++) {
          const j = i * 2;
          indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
        }
        geometry.setIndex(indices);
        this.billiardsGoalGuide = new THREE.Mesh(geometry,
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true,
            opacity: 0.48, depthTest: false, depthWrite: false }));
        this.billiardsPaddleGuide = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.91, 32),
          new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true,
            opacity: 0.95, depthTest: false, depthWrite: false }));
        this.billiardsPaddleGuide.rotation.x = -Math.PI / 2;
        this.billiardsBallGuide = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(), 1.3, '#fff4c7', 0.32, 0.19);
        (this.billiardsBallGuide.line.material as THREE.Material).depthTest = false;
        (this.billiardsBallGuide.cone.material as THREE.Material).depthTest = false;
        this.guidance.add(this.billiardsGoalGuide, this.billiardsPaddleGuide, this.billiardsBallGuide);
      }
      const sector = Math.PI * 2 / view.arena.players.length;
      const positions = this.billiardsGoalGuide.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i <= 24; i++) {
        const angle = own.seat * sector + (i / 24 - 0.5) * sector;
        positions.setXYZ(i * 2, Math.sin(angle) * 4.46, 0.31, Math.cos(angle) * 4.46);
        positions.setXYZ(i * 2 + 1, Math.sin(angle) * 4.82, 0.31, Math.cos(angle) * 4.82);
      }
      positions.needsUpdate = true;
      this.billiardsGoalGuide.geometry.computeBoundingSphere();
      const paddle = view.arena.entities.find((e) => e.id === `paddle-${view.you}`);
      this.billiardsPaddleGuide!.visible = !!paddle && own.alive && view.phase === 'playing';
      this.billiardsGoalGuide.visible = own.alive && view.phase === 'playing';
      if (paddle) this.billiardsPaddleGuide!.position.set(paddle.x, 0.35, paddle.z);
      const ball = view.arena.entities.find((e) => e.kind === 'ball');
      const vx = ball ? tNumber(ball.data, 'vx') : 0;
      const vz = ball ? tNumber(ball.data, 'vz') : 0;
      this.billiardsBallGuide!.visible = !!ball && view.phase === 'playing' && Math.hypot(vx, vz) > 0.01;
      if (ball) {
        // A short direction cue uses current public velocity, never a future bounce.
        this.billiardsBallGuide!.position.set(ball.x, 0.4, ball.z);
        if (Math.hypot(vx, vz) > 0.01)
          this.billiardsBallGuide!.setDirection(new THREE.Vector3(vx, 0, vz).normalize());
      }
    }
    if (view.arena.gameId === 'banquet' && own) {
      const segments = 32;
      if (!this.banquetGuide) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((segments + 1) * 2 * 3), 3));
        const indices: number[] = [];
        for (let i = 0; i < segments; i++) {
          const j = i * 2;
          indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
        }
        geometry.setIndex(indices);
        this.banquetGuide = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
          color: COLORS[own.seat % COLORS.length], transparent: true, opacity: 0.13,
          depthWrite: false, side: THREE.DoubleSide,
        }));
        const edgeGeometry = new THREE.BufferGeometry();
        edgeGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((segments + 1) * 2 * 3), 3));
        this.banquetGuideEdge = new THREE.LineLoop(edgeGeometry, new THREE.LineBasicMaterial({
          color: COLORS[own.seat % COLORS.length], transparent: true, opacity: 0.7,
          depthWrite: false,
        }));
        this.guidance.add(this.banquetGuide, this.banquetGuideEdge);
      }
      const sector = Math.PI * 2 / view.arena.players.length;
      const centre = own.seat * sector;
      const half = sector * 0.46;
      const fill = this.banquetGuide.geometry.getAttribute('position') as THREE.BufferAttribute;
      const edge = this.banquetGuideEdge!.geometry.getAttribute('position') as THREE.BufferAttribute;
      const at = (radius: number, angle: number, lift: number): [number, number, number] => {
        const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
        return [x, 1 + Math.sin(this.banquetTiltX) * z - Math.sin(this.banquetTiltZ) * x + lift, z];
      };
      for (let i = 0; i <= segments; i++) {
        const angle = centre - half + 2 * half * i / segments;
        fill.setXYZ(i * 2, ...at(0.7, angle, 0.025));
        fill.setXYZ(i * 2 + 1, ...at(3.35, angle, 0.025));
        edge.setXYZ(i, ...at(3.35, angle, 0.035));
        edge.setXYZ(2 * segments + 1 - i, ...at(0.7, angle, 0.035));
      }
      fill.needsUpdate = true;
      edge.needsUpdate = true;
      this.banquetGuide.geometry.computeBoundingSphere();
      this.banquetGuideEdge!.geometry.computeBoundingSphere();
      const visible = own.alive && view.phase === 'playing' && view.arena.elapsed < 35;
      this.banquetGuide.visible = visible;
      this.banquetGuideEdge!.visible = visible;
    }
    if (view.arena.gameId === 'ballet' && own) {
      if (!this.balletRoute) {
        this.balletRoute = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({
          color: COLORS[own.seat % COLORS.length], depthTest: false, transparent: true, opacity: 0.9,
        }));
        this.balletFacing = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1),
          new THREE.Vector3(), 0.85, COLORS[own.seat % COLORS.length], 0.3, 0.18);
        this.guidance.add(this.balletRoute, this.balletFacing);
      }
      const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      let direction = ((tNumber(own.data, 'direction') % 4) + 4) % 4;
      let x = tNumber(own.data, 'gx'), z = tNumber(own.data, 'gz');
      const points = [new THREE.Vector3(x * 1.25, 0.12, z * 1.25)];
      for (const command of Array.isArray(own.data.plan) ? own.data.plan.slice(0, 4) : []) {
        if (command === 'left') direction = (direction + 3) % 4;
        else if (command === 'right') direction = (direction + 1) % 4;
        else if (command === 'forward' || command === 'jump') {
          const length = command === 'jump' ? 2 : 1;
          x += directions[direction][0] * length;
          z += directions[direction][1] * length;
          points.push(new THREE.Vector3(x * 1.25, 0.12, z * 1.25));
        }
      }
      this.balletRoute.geometry.setFromPoints(points);
      this.balletRoute.geometry.computeBoundingSphere();
      const facing = directions[((tNumber(own.data, 'direction') % 4) + 4) % 4];
      this.balletFacing!.position.set(own.x, 0.22, own.z);
      this.balletFacing!.setDirection(new THREE.Vector3(facing[0], 0, facing[1]));
      this.balletRoute.visible = own.alive && view.phase === 'playing' && points.length > 1;
      this.balletFacing!.visible = own.alive && view.phase === 'playing';
    }
  }
  private normaliseProp(model: THREE.Group, e: Entity, gameId: GameId): void {
    model.position.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.rotation.set(0, 0, 0);
    const bounds = new THREE.Box3().setFromObject(model),
      size = bounds.getSize(new THREE.Vector3()),
      center = bounds.getCenter(new THREE.Vector3());
    if (gameId === 'lift' && e.kind === 'floor') {
      // Landings sit behind the open shafts. A full-width slab through z=0
      // would slice the moving cabins and hide their occupants at each floor.
      const sx = (e.sx ?? 10) / Math.max(size.x, 0.01);
      const sy = (e.sy ?? 0.12) / Math.max(size.y, 0.01);
      const sz = 0.58 / Math.max(size.z, 0.01);
      model.scale.set(sx, sy, sz);
      model.position.set(-center.x * sx, -center.y * sy, -0.85 - center.z * sz);
      return;
    }
    if (['actor', 'squad', 'passenger'].includes(e.kind)) {
      const scale = e.sy ?? e.sx ?? 1;
      model.scale.setScalar(scale);
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      return;
    }
    if (e.kind === 'mirror') {
      model.scale.set(
        (e.sz ?? 8.8) / Math.max(size.x, 0.01),
        (e.sy ?? 2.6) / Math.max(size.y, 0.01),
        1,
      );
      model.position.set(-center.x * model.scale.x, -center.y * model.scale.y, -center.z);
      return;
    }
    if (e.kind === 'hoop') {
      model.scale.set(
        ((e.sx ?? 1) * 2) / Math.max(size.x, 0.01),
        ((e.sy ?? 1) * 2) / Math.max(size.y, 0.01),
        1,
      );
      return;
    }
    const isDish = gameId === 'banquet' && ['cup', 'plate', 'teapot'].includes(e.kind);
    const base =
      MODEL_AT_FOOT.has(e.kind) && !isDish && !(gameId === 'shadows' && e.kind === 'spotlight');
    const top =
      MODEL_AT_TOP.has(e.kind) || (gameId === 'chandeliers' && e.kind === 'platform');
    const sx = e.sx === undefined ? 1 : e.sx / Math.max(size.x, 0.01),
      sy = e.sy === undefined ? 1 : e.sy / Math.max(size.y, 0.01),
      sz = e.sz === undefined ? 1 : e.sz / Math.max(size.z, 0.01);
    model.scale.set(sx, sy, sz);
    model.position.set(
      -center.x * sx,
      -(top ? bounds.max.y : base ? bounds.min.y : center.y) * sy,
      -center.z * sz,
    );
    if (e.kind === 'chandelier') model.position.y = 0;
    // The ammo pedestal's simulation coordinate is its centre, unlike decorative props.
    if (e.kind === 'pedestal') model.position.y = -center.y * sy;
  }
  private createProp(e: Entity, view: HotelView): PropRecord {
    const gameId = view.arena.gameId;
    const root = new THREE.Group();
    let model: THREE.Group;
    let highlight: THREE.Group | undefined;
    if (e.kind === 'rope') {
      model = new THREE.Group();
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({ color: e.color ?? HOTEL_PALETTE.lightGold }),
      );
      line.name = 'rope-line';
      model.add(line);
      const sleeve = this.art.cylinder(
        model,
        [0, 0, 0],
        0.027,
        0.027,
        1,
        HOTEL_PALETTE.gold,
        0.5,
        6,
      );
      sleeve.name = 'rope-solid';
      root.add(model);
    } else {
      model = this.art.createProp(e.kind, e.color, {
        foregroundCutaway: gameId === 'ricochet' && e.kind === 'mirror' && e.x > 0,
      });
      if (!['actor', 'squad', 'passenger'].includes(e.kind)) this.art.batchStatic(model);
      this.normaliseProp(model, e, gameId);
      root.add(model);
      if (gameId === 'silent-cinema' && e.id.startsWith('film-')) {
        highlight = this.art.createFilmHint();
        highlight.name = 'film-highlight';
        const bounds = new THREE.Box3().setFromObject(model);
        // Keep the hint beside its prop, below the separate guest-name row.
        highlight.position.set(bounds.min.x - 0.32, (bounds.min.y + bounds.max.y) / 2, 0);
        highlight.visible = false;
        highlight.raycast = () => {};
        root.add(highlight);
      }
      if (e.label && e.kind !== 'scenery') {
        const levers = view.arena.data.levers;
        const translated = Array.isArray(levers)
          ? (levers.find(
              (item: unknown) =>
                !!item && typeof item === 'object' && (item as Record<string, unknown>).id === e.id,
            ) as Record<string, unknown> | undefined)
          : undefined;
        const text =
          typeof translated?.[this.locale] === 'string'
            ? (translated[this.locale] as string)
            : e.label;
        const label = this.art.label(
          text,
          e.color ?? HOTEL_PALETTE.ivory,
          '#13202a',
          e.kind === 'hoop' ? 0.6 : e.id.startsWith('lever-') ? 1.35 : 0.65,
        );
        label.position.set(0, (e.sy ?? 1) + 0.2, 0);
        if (gameId === 'prompter' && e.id.startsWith('lever-')) {
          label.name = 'prompter-mechanism-caption';
          label.material.depthTest = false;
        }
        root.add(label);
      }
      if (e.kind === 'scenery' || e.kind === 'hazard') {
        const warning = this.art.mesh(
          this.art.geo('warning-ring', () => new THREE.RingGeometry(0.37, 0.5, 32)),
          this.art.flat(HOTEL_PALETTE.red, 0.7),
        );
        warning.rotation.x = -Math.PI / 2;
        warning.scale.set((e.sx ?? 1) * 1.4, (e.sz ?? 1) * 1.4, 1);
        warning.name = 'danger-footprint';
        this.effects.add(warning);
        root.userData.footprint = warning;
      }
      if (e.kind === 'squad') {
        const outline = this.art.mesh(
          this.art.geo('squad-selection', () => new THREE.RingGeometry(0.38, 0.44, 28)),
          this.art.flat(e.color ?? HOTEL_PALETTE.lightGold, 0.9),
          [0, 0.015, 0],
        );
        outline.rotation.x = -Math.PI / 2;
        outline.name = 'squad-selection';
        root.add(outline);
      }
      if (e.kind === 'projection') {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
        const beam = new THREE.Mesh(geometry, this.art.flat('#fbd395', 0.085));
        beam.name = 'projection-beam';
        this.effects.add(beam);
        root.userData.beam = beam;
      }
    }
    root.position.set(e.x, e.y, e.z);
    root.rotation.y = e.angle ?? 0;
    root.userData.target = e.interactive ? e.id : undefined;
    this.dynamic.add(root);
    return {
      root,
      model,
      kind: e.kind,
      color: e.color ?? '',
      scaleKey: `${e.sx}:${e.sy}:${e.sz}`,
      entity: e,
      highlight,
    };
  }
  private updateProp(record: PropRecord, e: Entity, dt: number, view: HotelView): void {
    const { root, model } = record;
    record.entity = e;
    root.userData.target = e.interactive ? e.id : undefined;
    const speed = e.kind === 'bullet' || e.kind === 'ball' ? 32 : 18,
      alpha = this.reducedMotion ? 1 : 1 - Math.exp(-dt * speed);
    if (root.position.distanceToSquared(new THREE.Vector3(e.x, e.y, e.z)) > 20)
      root.position.set(e.x, e.y, e.z);
    else root.position.lerp(new THREE.Vector3(e.x, e.y, e.z), alpha);
    let angle = e.angle ?? 0;
    if (e.kind === 'mirror') angle = Math.PI / 2;
    root.rotation.y +=
      Math.atan2(Math.sin(angle - root.rotation.y), Math.cos(angle - root.rotation.y)) * alpha;
    root.visible = e.data?.hidden !== true;
    if (view.arena.gameId === 'prompter' && e.id.startsWith('lever-')) {
      const caption = root.getObjectByName('prompter-mechanism-caption');
      if (caption) caption.visible = view.arena.elapsed >= tNumber(view.arena.data, 'obscuredUntil');
    }
    if (e.kind === 'rope') {
      const guest = e.owner ? this.guests.get(e.owner) : undefined;
      if (guest) chandelierGripPosition(guest.rig, this.ropeEnd);
      else this.ropeEnd.set(tNumber(e.data, 'toX', e.x), tNumber(e.data, 'toY', e.y), tNumber(e.data, 'toZ', e.z));
      const tx = this.ropeEnd.x - root.position.x,
        ty = this.ropeEnd.y - root.position.y,
        tz = this.ropeEnd.z - root.position.z;
      const line = model.getObjectByName('rope-line') as THREE.Line;
      const positions = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      positions.setXYZ(0, 0, 0, 0);
      positions.setXYZ(1, tx, ty, tz);
      positions.needsUpdate = true;
      line.geometry.computeBoundingSphere();
      const sleeve = model.getObjectByName('rope-solid')!;
      const length = Math.hypot(tx, ty, tz);
      sleeve.position.set(tx / 2, ty / 2, tz / 2);
      sleeve.scale.y = length;
      sleeve.quaternion.setFromUnitVectors(UP, new THREE.Vector3(tx, ty, tz).normalize());
    }
    if (
      e.kind === 'table' ||
      (view.arena.gameId === 'banquet' && ['cup', 'plate', 'teapot'].includes(e.kind))
    ) {
      banquetSurfaceQuaternion(
        tNumber(e.data, 'tiltX'),
        tNumber(e.data, 'tiltZ'),
        root.quaternion,
      );
      root.quaternion.multiply(this.surfaceYaw.setFromAxisAngle(UP, e.angle ?? 0));
    }
    if (e.kind === 'chandelier') {
      const strength = tNumber(e.data, 'strength', 1),
        load = tNumber(e.data, 'load');
      root.rotation.z = this.reducedMotion
        ? 0
        : Math.sin(this.time * 2.4 + e.x) * 0.025 * (1 + load);
      if (strength < 0.3 && !this.reducedMotion) root.rotation.x = Math.sin(this.time * 16) * 0.022;
    }
    if (e.kind === 'saw') {
      const wheel = model.getObjectByName('saw-wheel');
      if (wheel) wheel.rotation.y = this.reducedMotion ? 0 : this.time * 9;
    }
    if (e.kind === 'squad') {
      const selected = root.getObjectByName('squad-selection');
      if (selected) selected.visible = e.data?.selected === true && e.owner === view.you;
      const character = model.userData.rig as CharacterRig | undefined;
      if (character) {
        const active =
          Math.hypot(tNumber(e.data, 'tx', e.x) - e.x, tNumber(e.data, 'tz', e.z) - e.z) > 0.1;
        character.leftLeg.rotation.x =
          active && !this.reducedMotion ? Math.sin(this.time * 13) * 0.45 : 0;
        character.rightLeg.rotation.x = -character.leftLeg.rotation.x;
      }
    }
    if (e.kind === 'goal') {
      const wall = model.getObjectByName('closed-goal');
      if (wall) wall.visible = e.data?.closed === true;
    }
    if (e.kind === 'projection') {
      model.traverse((child) => {
        if (child instanceof THREE.Mesh)
          child.material = this.art.flat(e.data?.covered === true ? '#163e3b' : '#0b1721', 0.92);
      });
      const lamp = view.arena.entities.find((p) => p.kind === 'spotlight' && p.owner === e.owner),
        beam = root.userData.beam as THREE.Mesh | undefined;
      if (lamp && beam) {
        const vertices = beam.geometry.getAttribute('position') as THREE.BufferAttribute;
        vertices.setXYZ(0, lamp.x, 0.035, lamp.z);
        vertices.setXYZ(1, e.x - (e.sx ?? 1) / 2, 0.035, -3);
        vertices.setXYZ(2, e.x + (e.sx ?? 1) / 2, 0.035, -3);
        vertices.needsUpdate = true;
        beam.geometry.computeBoundingSphere();
        beam.material = this.art.flat(
          '#fbd395',
          view.arena.elapsed < tNumber(view.arena.data, 'pulseUntil') ? 0.18 : 0.065,
        );
      }
    }
    if (e.kind === 'scenery' || e.kind === 'hazard') {
      const warning = root.userData.footprint as THREE.Mesh | undefined;
      if (warning) {
        warning.position.set(e.x, 0.04, e.z);
        warning.visible = e.data?.warning === true;
        warning.rotation.z = this.time * 0.8;
      }
    }
    const activated =
      e.data?.active === true && view.arena.elapsed - tNumber(e.data, 'at', -10) < 2.4;
    if (e.kind === 'curtain') root.scale.y = e.data?.open === true || activated ? 0.15 : 1;
    if (e.kind === 'gate') root.rotation.x = activated ? -1.25 : 0;
    if (e.kind === 'trapdoor') root.rotation.x = activated ? 1.25 : 0;
    if (e.kind === 'bell' && activated && !this.reducedMotion)
      root.rotation.z = Math.sin(this.time * 12) * 0.3;
    if (e.kind === 'cake' && activated) root.position.y += 0.8;
    if (e.kind === 'actor') {
      const rig = model.userData.rig as CharacterRig | undefined;
      if (rig) {
        const walk = e.data?.walking === true && !this.reducedMotion;
        rig.leftLeg.rotation.x = walk ? Math.sin(this.time * 12) * 0.4 : 0;
        rig.rightLeg.rotation.x = -rig.leftLeg.rotation.x;
        rig.rightArm.rotation.x = walk ? -0.2 : 0;
      }
    }
    if (view.arena.gameId === 'silent-cinema' && e.id.startsWith('film-')) {
      const owner = view.arena.players.find((p) => p.id === e.owner),
        pose = owner?.pose ?? 'idle';
      if (owner) {
        if (e.kind === 'chair' || e.kind === 'clock') root.position.y = owner.y;
        if (e.kind === 'umbrella') {
          root.position.set(owner.x + 0.25, owner.y + 1.05, owner.z - 0.1);
          root.rotation.z = pose === 'shiver' ? 0.15 : 0;
        }
        if (e.kind === 'fish') {
          root.position.set(owner.x + 0.45, owner.y + 1.02, owner.z + 0.25);
          root.rotation.z =
            pose === 'dance' && !this.reducedMotion ? Math.sin(this.time * 5) * 0.3 : 0;
        }
        if (e.kind === 'cake') {
          root.position.set(owner.x + 0.32, owner.y + 0.83, owner.z + 0.3);
        }
        if (e.kind === 'hat' && (pose === 'run' || pose === 'jump')) {
          root.position.set(owner.x + 0.65, owner.y + 1.75, owner.z + 0.15);
          root.rotation.z = this.reducedMotion ? 0.25 : Math.sin(this.time * 4) * 0.35;
        }
        if (e.kind === 'flower') {
          // Stage the flower beside the silhouette instead of behind the face.
          root.position.set(owner.x - 0.65, owner.y + 0.5, owner.z + 0.1);
          if (pose === 'hide') root.position.set(
            owner.x - 0.4,
            owner.y + 0.8 + (this.reducedMotion ? 0 : Math.sin(this.time * 3) * 0.15),
            owner.z - 0.4,
          );
        }
        if (e.kind === 'suitcase') {
          root.position.set(owner.x - 0.4, owner.y + 0.08, owner.z + 0.1);
        }
      }
      if (record.highlight) {
        record.highlight.visible = e.data?.highlight === true;
        root.getWorldQuaternion(record.highlight.quaternion).invert().multiply(this.camera.quaternion);
      }
    }
    const hovered = this.hovered === e.id;
    if (hovered && e.interactive && !this.reducedMotion)
      root.position.y += Math.sin(this.time * 6) * 0.008;
  }
  private guestCaption(p: GamePlayer, you: string): string {
    return p.id === you ? (this.locale === 'ru' ? '◆ ВЫ' : '◆ YOU') : p.name;
  }
  private updateGuest(record: GuestRecord, p: GamePlayer, dt: number, view: HotelView): void {
    const { rig } = record;
    const sawWheel = record.fixedSaw?.getObjectByName('saw-wheel');
    if (sawWheel) sawWheel.rotation.y = this.reducedMotion ? 0 : this.time * 9;
    const labelText = this.guestCaption(p, view.you);
    if (record.labelText !== labelText) {
      this.art.updateLabel(record.label, labelText, COLORS[p.seat % COLORS.length],
        p.id === view.you ? '#1b3039' : '#101923', 1.7);
      if (view.arena.gameId === 'lift') record.label.scale.divideScalar(0.78);
      record.labelText = labelText;
    }
    record.player = p;
    const alpha = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 18),
      distance = rig.root.position.distanceToSquared(new THREE.Vector3(p.x, p.y, p.z));
    if (distance > 20) rig.root.position.set(p.x, p.y, p.z);
    else rig.root.position.lerp(new THREE.Vector3(p.x, p.y, p.z), alpha);
    // Film poses are shown to the audience; their direction has no game rule.
    const angle = view.arena.gameId === 'silent-cinema' ? 0.35 : Number.isFinite(p.angle) ? p.angle : 0;
    rig.body.rotation.y +=
      Math.atan2(Math.sin(angle - rig.body.rotation.y), Math.cos(angle - rig.body.rotation.y)) *
      alpha;
    const moving = Math.hypot(p.vx, p.vz) > 0.12 || ['walk', 'run'].includes(p.pose),
      gait = this.reducedMotion
        ? 0
        : Math.sin(this.time * (p.pose === 'run' ? 16 : 11) + p.seat * 1.2);
    rig.leftLeg.rotation.x = moving ? gait * 0.48 : 0;
    rig.rightLeg.rotation.x = -rig.leftLeg.rotation.x;
    rig.leftArm.rotation.x = moving ? -gait * 0.31 : 0;
    rig.rightArm.rotation.x = -rig.leftArm.rotation.x;
    rig.leftArm.rotation.z = 0.07;
    rig.rightArm.rotation.z = -0.07;
    rig.leftArm.rotation.y = 0;
    rig.rightArm.rotation.y = 0;
    rig.leftArm.scale.setScalar(1);
    rig.rightArm.scale.setScalar(1);
    rig.body.position.y = moving && !this.reducedMotion ? Math.abs(gait) * 0.025 : 0;
    rig.body.rotation.z = 0;
    rig.body.rotation.x = 0;
    rig.head.rotation.z = this.reducedMotion ? 0 : Math.sin(this.time * 0.9 + p.seat) * 0.015;
    const pose = p.pose;
    if (pose === 'swing' || pose === 'jump') {
      rig.leftArm.rotation.z = -2.75;
      rig.rightArm.rotation.z = 2.75;
      rig.leftLeg.rotation.x = -0.3;
      rig.rightLeg.rotation.x = 0.2;
      rig.body.rotation.x = clamp(p.vz * 0.05, -0.35, 0.35);
    }
    if (pose === 'balance') {
      rig.leftArm.rotation.z = -1.2;
      rig.rightArm.rotation.z = 1.2;
      rig.body.rotation.z = this.reducedMotion ? 0 : Math.sin(this.time * 2 + p.seat) * 0.035;
    }
    if (pose === 'celebrate' || pose === 'wave' || pose === 'bow' || pose === 'dance') {
      const wave = this.reducedMotion ? 0 : Math.sin(this.time * 7 + p.seat);
      rig.leftArm.rotation.z = -2.2 - wave * 0.25;
      rig.rightArm.rotation.z = 2.2 + wave * 0.25;
      if (pose === 'bow') {
        rig.body.rotation.x = 0.6;
        rig.leftArm.rotation.z = -0.15;
        rig.rightArm.rotation.z = 0.15;
      }
      if (pose === 'dance') {
        rig.leftLeg.rotation.x = wave * 0.35;
        rig.rightLeg.rotation.x = -wave * 0.35;
        rig.body.rotation.z = wave * 0.08;
      }
    }
    if (pose === 'point') {
      rig.rightArm.rotation.z = -1.35;
      rig.rightArm.rotation.x = -0.55;
    }
    if (pose === 'give') {
      rig.leftArm.rotation.x = -1.35;
      rig.rightArm.rotation.x = -1.35;
      rig.leftArm.rotation.z = -0.2;
      rig.rightArm.rotation.z = 0.2;
      rig.body.rotation.x = 0.08;
    }
    if (pose === 'fish') {
      rig.leftArm.rotation.x = -0.75;
      rig.rightArm.rotation.x = -1.65 + (this.reducedMotion ? 0 : Math.sin(this.time * 3) * 0.45);
      rig.rightArm.rotation.z = -0.35;
      rig.body.rotation.x = 0.12;
    }
    if (pose === 'sit' || view.arena.gameId === 'second-take') {
      rig.leftLeg.rotation.x = -1.2;
      rig.rightLeg.rotation.x = -1.2;
      rig.body.position.y = -0.12;
      if (view.arena.gameId === 'second-take') {
        // Hands stay on the armrests, including when the saw hits.
        rig.leftArm.rotation.x = -0.65;
        rig.rightArm.rotation.x = -0.65;
        rig.leftArm.rotation.z = -0.12;
        rig.rightArm.rotation.z = 0.12;
        if (!p.alive) rig.body.rotation.x = 0.35;
      }
    }
    if (pose === 'eat') {
      rig.rightArm.rotation.x = -1.85 + (this.reducedMotion ? 0 : Math.sin(this.time * 4) * 0.25);
      rig.leftArm.rotation.x = -1.25;
      rig.head.rotation.x = 0.12;
    } else rig.head.rotation.x = 0;
    if (pose === 'sleep') {
      rig.head.rotation.z = 0.65;
      rig.leftArm.rotation.x = -0.2;
      rig.rightArm.rotation.x = -0.2;
      rig.body.rotation.z = 0.08;
    }
    if (pose === 'hide') {
      rig.leftArm.rotation.z = -0.3;
      rig.rightArm.rotation.z = 0.3;
      rig.leftArm.rotation.x = -2.4;
      rig.rightArm.rotation.x = -2.4;
      rig.body.position.y = -0.17;
      rig.head.rotation.x = 0.3;
    }
    if (pose === 'shiver') {
      rig.leftArm.rotation.x = -1.5;
      rig.rightArm.rotation.x = -1.5;
      rig.leftArm.rotation.z = -0.35;
      rig.rightArm.rotation.z = 0.35;
      rig.body.rotation.z = this.reducedMotion ? 0 : Math.sin(this.time * 26) * 0.05;
    }
    if (pose === 'run') rig.body.rotation.x = 0.25;
    if (pose === 'jump' && view.arena.gameId === 'silent-cinema')
      rig.body.position.y = this.reducedMotion ? 0 : Math.abs(Math.sin(this.time * 3)) * 0.35;
    if (pose === 'fall' && p.alive) {
      rig.body.rotation.z = Math.PI * 0.44;
      rig.body.position.y = 0.18;
      rig.leftArm.rotation.z = -1;
      rig.rightArm.rotation.z = 1.5;
    }
    if (!p.alive) {
      record.deadFor += dt;
      const fall = this.reducedMotion ? 1 : Math.min(1, record.deadFor * 3);
      if (view.arena.gameId === 'second-take') {
        rig.body.rotation.z = 0;
        rig.body.rotation.x = fall * 0.4;
        rig.body.position.y = -0.12 - fall * 0.08;
        rig.leftArm.rotation.x = -0.65;
        rig.rightArm.rotation.x = -0.65;
        rig.leftArm.rotation.z = -0.12;
        rig.rightArm.rotation.z = 0.12;
        rig.leftLeg.rotation.x = -1.2;
        rig.rightLeg.rotation.x = -1.2;
      } else {
        rig.body.rotation.z = fall * Math.PI * 0.47;
        rig.body.position.y = 0.18 * fall;
        rig.leftArm.rotation.z = -0.9;
        rig.rightArm.rotation.z = 1.4;
        rig.leftLeg.rotation.x = -0.35;
        rig.rightLeg.rotation.x = 0.6;
      }
      rig.ring.visible = false;
      if (view.arena.gameId === 'prompter') {
        rig.body.position.y = 0.2 + Math.sin(this.time * 2) * 0.08;
        rig.body.rotation.z = 0;
        rig.ring.visible = p.id === view.you;
      }
    } else {
      record.deadFor = 0;
      rig.ring.visible = p.id === view.you;
    }
    rig.ring.scale.setScalar(1.4);
    rig.shadow.visible = p.y < 0.5;
    record.label.position.set(0, (p.alive ? 1.92 : 1.25) / (view.arena.gameId === 'lift' ? 0.78 : 1), 0);
    const introductionOpacity = view.roundIndex === 0
      ? clamp((3.5 - view.arena.elapsed) / 1.2, 0, 1)
      : 0;
    record.label.visible = (p.id === view.you || introductionOpacity > 0)
      && (view.arena.gameId !== 'silent-cinema' || p.data.hidden !== true);
    record.label.material.opacity = p.id === view.you ? 1 : introductionOpacity;
    rig.root.visible = p.data.hidden !== true;
    if (view.arena.gameId === 'ricochet' && p.alive) {
      rig.rightArm.rotation.x = -1.15;
      rig.rightArm.rotation.z = -0.12;
    }
    if (view.arena.gameId === 'waltz' && p.alive && !this.reducedMotion) {
      rig.body.rotation.z = Math.sin(view.arena.elapsed * Math.PI * 4) * 0.04;
    }
    if (view.arena.gameId === 'chandeliers' && p.alive && p.data.anchor && !p.data.finished)
      poseChandelierGrip(rig);
  }
  private separateFinishLabels(): void {
    const guests = [...this.guests.values()]
      .filter(({ rig, label, player }) => rig.root.visible && label.visible && player.data.finished === true)
      .sort((a, b) => a.player.seat - b.player.seat);
    if (guests.length === 0) return;
    this.camera.updateWorldMatrix(true, false);
    const sx = this.camera.projectionMatrix.elements[0], sy = this.camera.projectionMatrix.elements[5];
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    const position = new THREE.Vector3(), scale = new THREE.Vector3();
    const placed: { x: number; y: number; halfWidth: number; halfHeight: number }[] = [];
    const gap = 0.07 * sy, margin = 0.04;
    for (const { label } of guests) {
      label.getWorldPosition(position);
      label.getWorldScale(scale);
      const ndc = position.clone().project(this.camera);
      const halfWidth = scale.x * sx / 2, halfHeight = scale.y * sy / 2;
      const minimum = -1 + margin + halfHeight, maximum = 1 - margin - halfHeight;
      const base = clamp(ndc.y, minimum, maximum);
      const neighbours = placed.filter((p) => Math.abs(ndc.x - p.x) < halfWidth + p.halfWidth + gap);
      // Try every previous edge, not just the first collision. Prefer upwards;
      // if the top edge blocks a stack, use the closest clear position below.
      const candidates = [base, ...neighbours.flatMap((p) => [
        p.y + p.halfHeight + halfHeight + gap,
        p.y - p.halfHeight - halfHeight - gap,
      ])];
      const ordered = [
        ...candidates.filter((y) => y >= base).sort((a, b) => a - b),
        ...candidates.filter((y) => y < base).sort((a, b) => b - a),
      ];
      const y = ordered.find((candidate) => candidate >= minimum && candidate <= maximum &&
        neighbours.every((p) => Math.abs(candidate - p.y) >= halfHeight + p.halfHeight + gap - 1e-9)) ?? base;
      position.addScaledVector(up, (y - ndc.y) / sy);
      label.position.copy(label.parent!.worldToLocal(position));
      placed.push({ x: ndc.x, y, halfWidth, halfHeight });
    }
  }
  private burst(type: string, p: GamePlayer | undefined): void {
    if (this.reducedMotion || !p) return;
    const group = new THREE.Group();
    const sawHit = type === 'saw' && this.gameId === 'second-take';
    group.position.set(p.x, sawHit ? 0.95 : Math.max(0.1, p.y) + 0.7, sawHit ? 2.05 : p.z);
    const bad = sawHit || /fall|death|hit|break|crash|wrong|damage/.test(type),
      color = bad ? HOTEL_PALETTE.red : HOTEL_PALETTE.lightGold;
    const count = sawHit ? 36 : 9;
    const size = sawHit ? 0.14 : SPARK_SIZE;
    for (let i = 0; i < count; i++) {
      const spark = this.art.diamond(group, [0, 0, 0], [size, size, size], color);
      spark.userData.index = i;
      spark.userData.baseSize = size;
    }
    this.effects.add(group);
    this.burstList.push({ group, age: 0, startedAt: this.time, lifetime: sawHit ? 1.1 : 0.7, type });
    while (this.burstList.length > 12) {
      const old = this.burstList.shift()!;
      this.effects.remove(old.group);
    }
  }
  update(view: HotelView, dt: number): void {
    if (this.disposed) return;
    const elapsed = Math.max(0, Number.isFinite(dt) ? dt : 0.016);
    dt = Math.min(elapsed, 0.1);
    // Interpolation remains bounded, but a low frame rate must not turn a
    // 0.7-second spark into a multi-second obstruction or slow the scene clock.
    this.time += elapsed;
    if (this.gameId !== view.arena.gameId) this.changeRoom(view.arena.gameId);
    if (view.arena.gameId === 'banquet') {
      const table = view.arena.entities.find((entity) => entity.kind === 'table');
      this.banquetTiltX = tNumber(table?.data, 'tiltX');
      this.banquetTiltZ = tNumber(table?.data, 'tiltZ');
    }
    if (this.phaseId !== view.phaseId) {
      const sawImpactTransition = this.phaseId.endsWith(':playing')
        && view.phase === 'round-result'
        && view.arena.gameId === 'second-take'
        && view.arena.events.some((event) => event.type === 'saw' && event.id > this.eventSeq);
      this.phaseId = view.phaseId;
      // This fatal event and the result arrive in the same authoritative
      // update. Keep it once so the saw impact is not swallowed by the phase
      // reset; normal transitions still discard old events on reconnect.
      if (!sawImpactTransition) this.eventSeq = view.arena.eventSeq;
      for (const g of this.guests.values()) g.deadFor = 0;
    }
    const currentEntities = new Set<string>();
    this.targets.length = 0;
    for (const e of view.arena.entities) {
      if (![e.x, e.y, e.z].every(Number.isFinite)) continue;
      currentEntities.add(e.id);
      let record = this.props.get(e.id);
      const scaleKey = `${e.sx}:${e.sy}:${e.sz}`;
      if (record && (record.kind !== e.kind || record.color !== (e.color ?? ''))) {
        this.removeProp(record);
        this.props.delete(e.id);
        record = undefined;
      }
      if (!record) {
        record = this.createProp(e, view);
        this.props.set(e.id, record);
      } else if (record.scaleKey !== scaleKey) {
        this.normaliseProp(record.model, e, view.arena.gameId);
        record.scaleKey = scaleKey;
      }
      record.entity = e;
      if (e.kind !== 'rope') this.updateProp(record, e, dt, view);
      if (e.interactive && record.root.visible) this.targets.push(record.root);
    }
    for (const [id, record] of this.props)
      if (!currentEntities.has(id)) {
        this.removeProp(record);
        this.props.delete(id);
      }
    const currentGuests = new Set<string>();
    for (const p of view.arena.players) {
      if (![p.x, p.y, p.z].every(Number.isFinite)) continue;
      currentGuests.add(p.id);
      let record = this.guests.get(p.id);
      if (!record) {
        const rig = this.art.createCharacter(COLORS[p.seat % COLORS.length], p.seat);
        rig.root.position.set(p.x, p.y, p.z);
        if (view.arena.gameId === 'lift') rig.root.scale.setScalar(0.78);
        if (view.arena.gameId === 'second-take') {
          const chair = this.art.createChair();
          chair.position.z = -0.04;
          rig.root.add(chair);
          const saw = this.art.createProp('saw');
          saw.scale.setScalar(0.9);
          // The blade belongs to the room, not the moving guest/chair rig.
          saw.position.set(p.x, 0, 2.05);
          const rails = new THREE.Group();
          for (const side of [-0.33, 0.33]) {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(0.055, 0.025, 2.05),
              new THREE.MeshBasicMaterial({ color: '#c6a360' }),
            );
            rail.position.set(side, 0.035, 1.03);
            rails.add(rail);
          }
          saw.add(rails);
          saw.userData.chairRails = rails;
          this.dynamic.add(saw);
          rig.root.userData.fixedSaw = saw;
        }
        const labelText = this.guestCaption(p, view.you);
        const label = this.art.label(
          labelText,
          COLORS[p.seat % COLORS.length],
          p.id === view.you ? '#1b3039' : '#101923',
          1.7,
        );
        // The local marker must stay readable in front of the scene.
        label.material.depthTest = false;
        if (view.arena.gameId === 'lift') label.scale.divideScalar(0.78);
        rig.root.add(label);
        this.dynamic.add(rig.root);
        record = { rig, fixedSaw: rig.root.userData.fixedSaw as THREE.Group | undefined,
          label, labelText, player: p, deadFor: 0 };
        this.guests.set(p.id, record);
      }
      this.updateGuest(record, p, dt, view);
    }
    for (const [id, record] of this.guests)
      if (!currentGuests.has(id)) {
        this.removeGuest(record);
        this.guests.delete(id);
      }
    this.updateGuidance(view);
    // updateGuest resets each caption to its original anchor before this pass.
    if (view.arena.gameId === 'chandeliers') this.separateFinishLabels();
    // Pose guests first: a tether must follow this frame's interpolated hands,
    // not the last simulation coordinate or the previous rendered frame.
    for (const record of this.props.values())
      if (record.kind === 'rope') this.updateProp(record, record.entity, dt, view);
    if (!this.suspended && this.synchronizeEvents) {
      this.eventSeq = view.arena.eventSeq;
      this.synchronizeEvents = false;
    }
    for (const event of this.suspended ? [] : view.arena.events)
      if (event.id > this.eventSeq) {
        this.eventSeq = event.id;
        this.burst(
          event.type,
          view.arena.players.find((p) => p.id === event.playerId),
        );
      }
    for (let i = this.burstList.length - 1; i >= 0; i--) {
      const burst = this.burstList[i];
      burst.age = this.time - burst.startedAt;
      if (burst.age > burst.lifetime) {
        this.effects.remove(burst.group);
        this.burstList.splice(i, 1);
        continue;
      }
      burst.group.children.forEach((spark, j) => {
        const a = (j / burst.group.children.length) * Math.PI * 2,
          r = burst.age * (burst.type === 'saw' ? 2.6 : 1.5);
        spark.position.set(
          Math.sin(a) * r,
          Math.sin(a * 2) * r + burst.age - 3 * burst.age * burst.age,
          Math.cos(a) * r,
        );
        spark.scale.setScalar(Number(spark.userData.baseSize ?? SPARK_SIZE)
          * Math.max(0, 1 - burst.age / burst.lifetime));
      });
    }
    const dust = this.scene.getObjectByName('hotel-dust');
    if (dust) {
      dust.visible = this.quality === 'high';
      if (!this.reducedMotion) dust.rotation.y = this.time * 0.006;
    }
    if (view.arena.gameId === 'prompter' && this.room) {
      const curtain = this.room.getObjectByName('obscuring-curtain');
      if (curtain) curtain.visible = view.arena.elapsed < tNumber(view.arena.data, 'obscuredUntil');
      const mark = this.room.getObjectByName('stage-cue-mark');
      const actor = view.arena.entities.find((e) => e.kind === 'actor');
      if (mark && actor) {
        mark.position.x = actor.x;
        mark.visible = view.arena.elapsed >= tNumber(view.arena.data, 'windowOpens');
      }
    }
    // The memory round already hides its props for one authoritative second.
    // Make that scene change read as lights out, without another clock or flash.
    const blackout = view.phase === 'playing' && view.arena.gameId === 'second-take'
      && view.arena.data.stage === 'blackout';
    this.renderer.toneMappingExposure = blackout ? 0.035 : 1.12;
    this.renderer.render(this.scene, this.camera);
    this.renderRequested = false;
  }
  private removeGuest(record: GuestRecord): void {
    this.dynamic.remove(record.rig.root);
    if (record.fixedSaw) {
      const rails = record.fixedSaw.userData.chairRails as THREE.Group | undefined;
      rails?.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          if (node.material instanceof THREE.Material) node.material.dispose();
        }
      });
      this.dynamic.remove(record.fixedSaw);
    }
    this.art.releaseLabel(record.label);
  }
  private removeProp(record: PropRecord): void {
    this.dynamic.remove(record.root);
    record.root.traverse((node) => {
      if (node instanceof THREE.Sprite) this.art.releaseLabel(node);
    });
    const footprint = record.root.userData.footprint as THREE.Object3D | undefined;
    if (footprint) this.effects.remove(footprint);
    const beam = record.root.userData.beam as THREE.Mesh | undefined;
    if (beam) {
      this.effects.remove(beam);
      beam.geometry.dispose();
    }
    if (record.kind === 'rope') {
      const line = record.model.getObjectByName('rope-line') as THREE.Line;
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearGuidance();
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.resizeHandler);
    this.canvas.removeEventListener('pointerdown', this.downHandler);
    this.canvas.removeEventListener('pointermove', this.moveHandler);
    this.canvas.removeEventListener('pointerup', this.upHandler);
    this.canvas.removeEventListener('pointerleave', this.leaveHandler);
    this.canvas.removeEventListener('contextmenu', this.contextHandler);
    for (const prop of this.props.values()) this.removeProp(prop);
    this.props.clear();
    this.guests.clear();
    const dust = this.scene.getObjectByName('hotel-dust') as THREE.Points | undefined;
    if (dust) {
      dust.geometry.dispose();
      (dust.material as THREE.Material).dispose();
    }
    this.art.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }
}
