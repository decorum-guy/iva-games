import { useEffect, useRef } from 'react';
import {
  AnimationMixer,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  Mesh,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import piecesUrl from './art/pieces.glb?url';
import type { Role, State } from './rules';

type Props = { state: State; moving: boolean; still: boolean; onVisible: (v: boolean) => void };
const roles: Role[] = ['ruta', 'lev'];
const px = (n: number) => (n % 5) - 2;
const py = (n: number) => 2 - Math.floor(n / 5) - 0.32;

export default function Pieces(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    current = useRef(props);
  const wake = useRef<() => void>(() => {});
  useEffect(() => {
    current.current = props;
    wake.current();
  }, [props]);
  useEffect(() => {
    const mount = host.current;
    if (!mount) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0, 0);
    mount.appendChild(renderer.domElement);
    const scene = new Scene(),
      camera = new OrthographicCamera(-2.5, 2.5, 2.5, -2.5, 0.1, 15);
    camera.position.z = 8;
    scene.add(new HemisphereLight(0xffefd0, 0x546a6e, 2.0));
    const key = new DirectionalLight(0xffdc99, 3.8);
    key.position.set(-3, 6, 6);
    scene.add(key);
    const rim = new DirectionalLight(0xb7e1fe, 2.6);
    rim.position.set(3, 3, -2);
    scene.add(rim);
    let disposed = false,
      frame = 0,
      lastTurn = -1,
      started = 0,
      previous = 0;
    let mixer: AnimationMixer | undefined;
    let models: Group | undefined;
    const holders: Partial<Record<Role, Group>> = {};
    const origins = { ruta: 0, lev: 0 };
    function draw(now: number) {
      frame = 0;
      if (disposed || !models) return;
      const { state: s, still } = current.current;
      if (lastTurn !== s.turn) {
        started = now;
        lastTurn = s.turn;
        for (const who of roles) {
          const n = s.pieces[who];
          origins[who] = current.current.moving && s.last?.role === who ? s.last.from : (n ?? 0);
        }
        if (!still && s.last?.role === 'ruta') mixer?.setTime(0);
      }
      const t = still ? 1 : Math.min(1, (now - started) / 270),
        eased = t * t * (3 - 2 * t);
      for (const who of roles) {
        const h = holders[who],
          n = s.pieces[who];
        if (!h) continue;
        h.visible = n !== null;
        if (n === null) continue;
        const old = origins[who],
          jump = who === 'lev' && old !== n ? Math.sin(Math.PI * t) * 0.21 : 0;
        h.position.set(px(old) + (px(n) - px(old)) * eased, py(old) + (py(n) - py(old)) * eased + jump, 0);
      }
      if (!still && s.last?.role === 'ruta') mixer?.update(Math.min(0.05, (now - previous) / 1000));
      previous = now;
      renderer.render(scene, camera);
      if (!still && now - started < 680) frame = requestAnimationFrame(draw);
    }
    function request() {
      if (!frame && !disposed) frame = requestAnimationFrame(draw);
    }
    wake.current = request;
    const resize = new ResizeObserver(() => {
      renderer.setSize(mount.clientWidth, mount.clientHeight, false);
      request();
    });
    resize.observe(mount);
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    const release = (root: Group) =>
      root.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
        }
      });
    new GLTFLoader().load(
      piecesUrl,
      (gltf) => {
        if (disposed) {
          release(gltf.scene);
          return;
        }
        models = gltf.scene;
        scene.add(models);
        for (const who of roles) {
          const mesh = models.getObjectByName(who === 'ruta' ? 'Ruta' : 'Lev');
          if (!mesh) continue;
          const h = new Group();
          models.add(h);
          h.add(mesh);
          holders[who] = h;
          mesh.scale.setScalar(0.78);
          mesh.rotation.set(0.49, who === 'lev' ? -0.34 : 0.34, 0, 'XYZ');
        }
        mixer = new AnimationMixer(models);
        const clip = gltf.animations[0];
        if (clip) {
          const action = mixer.clipAction(clip);
          action.setLoop(LoopOnce, 1);
          action.clampWhenFinished = true;
          action.play();
        }
        if (!holders.ruta || !holders.lev) return;
        draw(performance.now());
        current.current.onVisible(true);
      },
      undefined,
      () => current.current.onVisible(false),
    );
    const lost = (e: Event) => {
      e.preventDefault();
      current.current.onVisible(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', lost);
    return () => {
      disposed = true;
      wake.current = () => {};
      cancelAnimationFrame(frame);
      resize.disconnect();
      mixer?.stopAllAction();
      if (models) release(models);
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return <div ref={host} className="pf-models" aria-hidden="true" />;
}
