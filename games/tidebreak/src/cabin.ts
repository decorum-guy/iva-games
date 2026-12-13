import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Race } from './race';
import { hulls,numbers,clamp } from './race';

export function cockpit() {
  const shell = new T.Group();
  const black = new T.MeshStandardMaterial({ color: 0x090d13, metalness: 0.52, roughness: 0.36 });
  const rubber = new T.MeshStandardMaterial({ color: 0x12141a, metalness: 0.13, roughness: 0.58 });
  const trim = new T.MeshStandardMaterial({ color: 0x484c55, metalness: 0.88, roughness: 0.27 });
  const red = new T.MeshPhysicalMaterial({ color: 0xe32a11, clearcoat: 1, roughness: 0.19, metalness: 0.59 });
  const led = new T.MeshBasicMaterial({ color: new T.Color(0.03, 1.66, 2.1) });
  const warning = new T.MeshBasicMaterial({ color: new T.Color(3.2, 0.15, 0.02) });
  type P = [number, number, number];
  function curve(path: P[], radius: number, m: T.Material, group = shell) {
    const points = path.map((p) => new T.Vector3(...p));
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(points), 36, radius, 10);
    group.add(new T.Mesh(g, m));
  }
  function part(m: T.Material, p: P, w: number, h: number, d: number, bevel = 0.012, group = shell) {
    const v = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, bevel), m);
    v.position.set(...p);
    group.add(v);
    return v;
  }
  // Curved roll cage, glass seal, padded binnacle and bolted aluminium spokes.
  const wheel = new T.Group();
  shell.add(wheel);
  wheel.position.set(0, -0.582, -0.446);
  wheel.scale.x = 1.48;
  for (const s of [-1, 1]) {
    const a: P[] = [
      [s * 1.22, -0.63, -0.82],
      [s * 1.31, -0.27, -0.78],
      [s * 1.36, 0.27, -0.846],
      [s * 1.15, 0.66, -0.91],
      [s * 0.73, 0.964, -0.89],
      [0, 1.14, -0.83],
    ];
    curve(a, 0.078, black);
    curve(
      a.map(([x, y, z]) => [x * 0.933, y * 0.9, z - 0.038]),
      0.019,
      red,
    );
    curve(
      a.map(([x, y, z]) => [x * 1.059, y * 1.085, z + 0.03]),
      0.031,
      trim,
    );
    curve(
      [
        [s * 0.39, -0.519, -0.829],
        [s * 0.83, -0.443, -0.802],
        [s * 1.27, -0.412, -0.719],
        [s * 1.32, -0.33, -0.517],
      ],
      0.107,
      black,
    );
    curve(
      [
        [s * 0.41, -0.487, -0.728],
        [s * 0.88, -0.43, -0.65],
        [s * 1.22, -0.392, -0.573],
      ],
      0.018,
      red,
    );
    curve(
      [
        [s * 0.49, -0.559, -0.741],
        [s * 0.81, -0.49, -0.656],
        [s * 1.18, -0.422, -0.558],
      ],
      0.006,
      led,
    );
    part(black, [s * 0.75, -0.716, -0.712], 1.28, 0.431, 0.184, 0.073).rotation.z = s * 0.163;
    for (let i = 0; i < 8; i++) {
      part(trim, [s * (0.582 + 0.037 * i), -0.573 + 0.006 * i, -0.609], 0.018, 0.113, 0.029, 0.008).rotation.z =
        -s * 0.18;
    }
    curve(
      [
        [s * 0.144, 0.018, 0],
        [s * 0.249, 0.112, 0],
        [s * 0.283, 0.195, 0],
        [s * 0.275, 0.246, 0],
        [s * 0.235, 0.251, 0],
        [s * 0.211, 0.226, 0],
        [s * 0.202, 0.163, 0],
      ],
      0.038,
      rubber,
      wheel,
    );
    part(trim, [s * 0.235, 0.145, -0.046], 0.073, 0.176, 0.025, 0.02, wheel).rotation.z = -s * 0.21;
    part(black, [s * 0.186, 0.11, 0.015], 0.16, 0.116, 0.068, 0.025, wheel).rotation.z = s * 0.21;
    for (let i = 0; i < 3; i++)
      part(
        i === 2 ? warning : led,
        [s * (0.166 + i * 0.021), 0.148 + i * 0.003, 0.052],
        0.014,
        0.016,
        0.006,
        0.003,
        wheel,
      );
  }
  part(black, [0, -0.55, -0.887], 1.12, 0.42, 0.288, 0.061);
  part(trim, [0, -0.536, -0.719], 0.988, 0.347, 0.077, 0.041);
  part(rubber, [0, -0.531, -0.667], 0.954, 0.332, 0.064, 0.039);
  curve(
    [
      [-0.59, -0.57, -0.733],
      [-0.447, -0.336, -0.764],
      [0, -0.302, -0.793],
      [0.447, -0.336, -0.764],
      [0.59, -0.57, -0.733],
    ],
    0.037,
    black,
  );
  part(black, [0, 0.06, 0], 0.311, 0.116, 0.09, 0.028, wheel);
  part(trim, [0, 0.085, 0.037], 0.21, 0.06, 0.021, 0.013, wheel);
  part(red, [0, 0.115, 0.039], 0.041, 0.007, 0.023, 0.002, wheel);
  part(black, [0, -0.912, -0.73], 3.1, 0.69, 0.14, 0.012);
  part(rubber, [0, -0.911, -0.49], 1.45, 0.78, 0.144, 0.012);
  const el = document.createElement('canvas');
  el.width = 1024;
  el.height = 256;
  const c = el.getContext('2d')!,
    map = new T.CanvasTexture(el);
  map.minFilter = T.LinearFilter;
  map.generateMipmaps = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const monitor = new T.Mesh(
    new T.PlaneGeometry(0.805, 0.201),
    new T.MeshBasicMaterial({ map, color: new T.Color(1.7, 1.74, 1.78) }),
  );
  monitor.position.set(0, -0.471, -0.625);
  monitor.rotation.x = -0.058;
  shell.add(monitor);
  let next = -1;
  function gauge(r: Race, t: number) {
    const p = r.racers[0],
      km = Math.round(p.speed * 3.6);
    wheel.rotation.z = -p.vx * 0.012;
    if (t < next) return;
    next = t + 1 / 30;
    c.fillStyle = '#061322';
    c.fillRect(0, 0, 1024, 256);
    c.textAlign = 'center';
    c.fillStyle = '#eaebea';
    c.font = 'italic 900 147px "Roboto Condensed",sans-serif';
    c.fillText(String(km).padStart(3, '0'), 487, 177);
    c.font = '700 36px "Roboto Condensed",sans-serif';
    c.fillText('KM/H', 652, 172);
    c.fillStyle = p.surge > 0 ? '#ffac34' : '#63efff';
    c.fillText(p.surge > 0 ? 'SUPER' : 'BOOST', 184, 105);
    c.fillStyle = '#d9ff4f';
    c.fillText(hulls[r.hull].name+'   '+numbers[r.hull], 843, 105);
    c.fillStyle = 'white';
    c.font = 'italic 900 60px "Roboto Condensed",sans-serif';
    c.fillText(Math.floor(r.fuel * 100) + '%', 184, 169);
    c.fillText('D  ' + (1 + Math.floor(km / 53)), 843, 169);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = i / 40 < km / 295 ? (i > 31 ? '#fd420c' : '#d7fcec') : '#193448';
      c.fillRect(36 + i * 24, 16, 19, 19);
    }
    c.fillStyle = '#133742';
    c.fillRect(58, 207, 908, 16);
    c.fillStyle = p.surge > 0 ? '#ff9b14' : '#62faff';
    c.fillRect(58, 207, 908 * r.fuel, 16);
    map.needsUpdate = true;
  }
  function update(camera: T.PerspectiveCamera, r: Race, t: number) {
    const height = Math.tan((camera.fov * Math.PI) / 360);
    shell.quaternion.copy(camera.quaternion);
    shell.position.copy(camera.position);
    shell.scale.set(height * clamp(camera.aspect / 1.82, 0.35, 1.43), height, 1);
    shell.visible = true;
    gauge(r, t);
  }
  shell.visible = false;
  return { shell, update, paint: (color: string) => red.color.set(color), dispose: () => map.dispose() };
}
