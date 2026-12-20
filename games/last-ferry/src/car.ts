import { reflectionBody, registration, wheelExposure } from './coachwork';
import type { exhaustFrame } from './exhaust';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { specs, wheel, type Car } from './race';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const axles = [
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
];
// Merge stationary parts by finish. Keep suspension, steering and rims independent.
function batch(root: T.Group) {
  const buckets = new Map<T.Material, T.BufferGeometry[]>();
  for (const obj of [...root.children]) {
    if (!(obj instanceof T.Mesh)) continue;
    obj.updateMatrix();
    const g = obj.geometry;
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(obj.matrix);
    g.deleteAttribute('uv');
    if (!buckets.has(obj.material)) buckets.set(obj.material, []);
    buckets.get(obj.material)!.push(g);
    root.remove(obj);
  }
  for (const [m, list] of buckets) {
    const mesh = new T.Mesh(mergeGeometries(list), m);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

const V = T.Vector3;
// Section stations are measured from the
// axle midpoint, positive aft. Build the wheel openings into the sill itself.
export function coupe(
  scene: T.Scene,
  model: number,
  color: number,
  environment: T.Texture,
  fumes: ReturnType<typeof exhaustFrame>,
  slot: number,
  phone = false,
) {
  const compact = phone && !!slot;
  const spec = specs[model],
    gt = model === 2,
    muscle = model === 1;
  const group = new T.Group(),
    body = new T.Group();
  scene.add(group);
  group.add(body);
  const mat = (color: number, metalness = 0.12, roughness = 0.42) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide });
  const paint = new T.MeshPhysicalMaterial({
      color,
      metalness: 0.59,
      roughness: 0.226,
      clearcoat: 1,
      clearcoatRoughness: 0.135,
      side: T.DoubleSide,
    }),
    seal = mat(0x1b1f27),
    rubber = mat(0x282a30, 0.02, 0.89),
    chrome = mat(0xafb7b9, 0.79, 0.29);
  const exhaustMetal = chrome.clone();
  const glass = mat(0x152934, 0.16, 0.174);
  glass.transparent = true;
  glass.opacity = 0.76;
  glass.depthWrite = false;
  glass.forceSinglePass = true;
  // Sky and nearby architecture in the top varnish, over the coloured base coat.
  for (const [m, weight, blur] of [
    [paint, 0.263, 0.285],
    [chrome, 0.56, 1.42],
    [exhaustMetal, 0.282, 1.32],
    [glass, 0.45, 0.48],
  ] as const) {
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 panel;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel=position;');
      shader.uniforms.localSky = { value: environment };
      shader.uniforms.strength = { value: weight };
      shader.uniforms.cone = { value: blur };
      shader.fragmentShader =
        'uniform mat4 modelMatrix;varying vec3 panel;uniform samplerCube localSky;uniform float strength,cone;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
     vec3 dir=normalize(vViewPosition);
     vec3 reflected=inverseTransformDirection(reflect(-dir,normal),viewMatrix);
     // Correct reflections for the distance from the centre of the car.
     vec3 radius=mat3(modelMatrix)*panel;
     vec3 ray=normalize(reflected+radius*mix(.074,.23,smoothstep(.12,.65,-reflected.y)));
     float footprint=length(fwidth(ray))*80.;
     float level=max(cone,log2(max(1.,footprint)));
     vec3 cell=floor(panel*133.);
     vec3 micro=fract(cell*vec3(.1031,.1030,.0973));
     micro+=dot(micro,micro.yzx+33.33);
     float speck=fract((micro.x+micro.y)*micro.z);
     float visible=1.-smoothstep(.007,.026,length(fwidth(panel)));
     vec3 envLight=textureLod(localSky,ray,level).rgb;
     envLight/=1.+.34*envLight;
     float waviness=sin(panel.x*63.+sin(panel.z*94.))*sin(panel.y*52.+panel.z*75.);
     float wear=1.-smoothstep(.09,.64,panel.y);
     float grazing=pow(1.-clamp(dot(dir,normal),0.,1.),4.);
     vec3 diffuseSky=textureLod(localSky,inverseTransformDirection(normal,viewMatrix),4.1).rgb;
     outgoingLight+=diffuseColor.rgb*diffuseSky*.26;
     float coat=(strength+(1.-strength)*grazing*.91)*(1.-.23*wear+.022*waviness);
     outgoingLight=outgoingLight*(1.-coat*.58)+envLight*coat;
     float dust=.38*visible*smoothstep(.963,.999,speck);
     outgoingLight+=dust*(.008+.025*wear)*(.34+envLight*.46);
     outgoingLight*=1.+(speck-.5)*.041*visible;
     ${
       m === paint
         ? `
     // Metallic base seen through the clearcoat. Suppress flake highlights
     // once each fragment covers more than one grain.
     vec3 axisNormal=inverseTransformDirection(normal,viewMatrix);
     float edgeLight=1.-abs(axisNormal.y);
     // Coloured aluminium base and a neutral clear varnish. The sky's
     // elongated reflection falls more steeply over the rear haunches.
     vec3 metal=envLight*mix(diffuseColor.rgb,vec3(1.),.14);
     outgoingLight=mix(outgoingLight,outgoingLight*.69+metal*.28,.73*edgeLight);
     outgoingLight+=metal*.156*smoothstep(-.4,.8,axisNormal.y);
     float flake=smoothstep(.78,.97,speck)*visible;
     outgoingLight+=diffuseColor.rgb*flake*(.01+.31*envLight)*(.25+.75*grazing);
     // A lighter dust deposit follows the sill below the doors.
     float dustBand=1.-smoothstep(.25,.58,panel.y+.022*waviness);
     outgoingLight=mix(outgoingLight,vec3(.19,.157,.128)*(.86+.22*speck*visible),.072*dustBand);
     `
         : ''
     }
     // Thin embedded rear demister, attenuated by the pixel footprint.
     ${
       m === glass
         ? `
       outgoingLight*=vec3(.68,.81,.94)+.16*grazing;
       float filaments=panel.z*8.;
       float aa=max(fwidth(filaments),.011);
       float line=1.-smoothstep(.0,aa,abs(fract(filaments)-.5));
       float rear=smoothstep(.72,.84,panel.z)*(1.-smoothstep(.49,.6,abs(panel.x)));
       outgoingLight*=1.-line*rear*min(.22,.008/aa);
       float edge=1.-smoothstep(.51,.68,abs(panel.x));
       outgoingLight*=.63+.37*edge;
       outgoingLight+=vec3(.018,.021,.022)*dust;
       diffuseColor.a+=.31*grazing;
     `
         : ''
     }
     #include <opaque_fragment>`,
        );
    };
  }

  // WebGL program caching also needs to distinguish the glass code path.
  glass.customProgramCacheKey = () => 'demister';
  const light = (color: number) => new T.MeshBasicMaterial({ color });
  const stop = light(0xff381c),
    led = light(0xffb47a),
    head = light(0xffefc2);
  // Segmented optics under a continuous light guide. Fade the individual
  // facets below pixel size so distant brake lights never blink on a bend.
  for (const lightGuide of [stop, led]) {
    lightGuide.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 guide,incident;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        guide=position;
        incident=normalMatrix*normal;`,
        );
      shader.fragmentShader =
        'varying vec3 guide,incident;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float fres=abs(normalize(incident).z);
        float facet=guide.x*34.+guide.y*31.;
        float prism=1.-smoothstep(.26,.86,fwidth(facet));
        float w=abs(fract(facet)-.5);
        float lens=.49+.94*fres*fres+.16*prism*(1.-2.*smoothstep(.2,.35,w));
        outgoingLight*=lens;
        outgoingLight+=vec3(.11,.038,.006)*prism*smoothstep(.35,.47,w)*fres;
        #include <opaque_fragment>`,
        );
    };
  }
  function mesh(p: T.Object3D, geom: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
    const a = new T.Mesh(geom, m);
    a.position.set(x, y, z);
    p.add(a);
    a.castShadow = !m.transparent;
    a.receiveShadow = true;
    return a;
  }
  function box(
    p: T.Object3D,
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    r = 0.012,
  ) {
    return mesh(
      p,
      !compact && r > 0.01 ? new RoundedBoxGeometry(w, h, l, 1, r) : new T.BoxGeometry(w, h, l),
      m,
      x,
      y,
      z,
    );
  }
  function strip(p: T.Object3D, m: T.Material, pts: number[][], radius = 0.012) {
    const curve = new T.CatmullRomCurve3(pts.map((a) => new V(...a)));
    return mesh(
      p,
      new T.TubeGeometry(
        curve,
        compact ? Math.max(4, pts.length) : Math.max(8, pts.length * (phone ? 1 : 2)),
        radius,
        compact ? 3 : phone ? 5 : 7,
      ),
      m,
    );
  }
  function panels(rows: number[][][], m: T.Material) {
    const pos = rows.flat(2),
      idx: number[] = [],
      n = rows[0].length;
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < n; i++) {
        const a = (j - 1) * n + i - 1;
        idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(body, geo, m);
  }
  const half = spec.width / 2,
    length = spec.length / 2,
    axle = spec.base / 2;
  const line = (steps: number, fn: (t: number) => number[]) => {
    const n = compact
      ? Math.max(3, Math.round(steps * 0.37))
      : phone
        ? Math.max(4, Math.round(steps * 0.74))
        : steps;
    return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  };
  const rounded = (v: number) => Math.exp(-v * v);
  const shell = mat(0x242730, 0.06, 0.56),
    lens = mat(0x841011, 0.255, 0.148),
    smoked = mat(0x303741, 0.38, 0.24);
  const diffuser = lens.clone();
  const lip = muscle ? 0.985 : gt ? 0.851 : 0.906;
  const waist = (z: number) => {
    const t = z / length,
      flank = rounded((Math.abs(z) - axle) / 0.65);
    return half * (0.937 + 0.063 * flank + (gt ? 0.031 * t : 0) - (0.032 + (muscle ? 0 : 0.011)) * t ** 8);
  };
  const height = (z: number, u: number) => {
    const t = z / length;
    const swell = rounded((Math.abs(z) - axle) / 0.64);
    return (
      lip -
      ((muscle ? 0.065 : gt ? 0.124 : 0.083) * (1 - t)) / 2 -
      (gt ? 0.135 : 0.111) * Math.max(0, -t) ** 5 +
      (0.049 + 0.067 * swell) * u * u -
      (muscle ? 0.087 : 0.109) * u ** 8 +
      0.042 * rounded((t - 0.9) / 0.14) -
      0.041 * rounded((Math.abs(t) - 1) / 0.037) +
      (gt ? 0.09 : 0.024) * swell * u * u
    );
  };
  const roundEnd = (u: number) => (muscle ? 0.071 : 0.094) * u * u + (muscle ? 0.077 : 0.124) * u ** 8;
  const deck = (z: number, u: number) => [
    waist(z) * u,
    height(z, u),
    z -
      roundEnd(u) *
        Math.sign(z) *
        Math.max(0, (Math.abs(z) - axle - 0.306) / (length - axle - 0.306)) ** 1.43,
  ];
  const sill = (z: number) => {
    const gap = Math.abs(Math.abs(z) - axle);
    return gap < 0.403
      ? 0.339 + Math.sqrt(0.403 ** 2 - gap ** 2)
      : 0.163 + 0.069 * Math.max(0, Math.abs(z) - axle);
  };
  const sideAt = (z: number, t: number, sign: number) => {
    const [x, y, d] = deck(z, 1);
    const s = sill(z);
    return [
      sign *
        (x +
          0.014 * Math.sin(t * Math.PI) -
          0.064 * t ** 2 +
          rounded(z / 1.14) *
            (0.019 * rounded((t - 0.18 + 0.049 * z) / 0.065) -
              0.023 * rounded((t - 0.59 - 0.12 * z) / 0.215)) -
          0.017 * rounded((t - 0.61) / 0.19)),
      y + (s - y) * t,
      d,
    ];
  };
  const steps = compact ? 40 : phone ? 88 : 128;
  const sections = Array.from({ length: steps + 1 }, (_, i) => length * ((i * 2) / steps - 1));
  for (const sign of [-1, 1])
    for (const edge of [-1, 1]) {
      const z = sign * axle + edge * 0.403;
      sections.push(z - 0.001, z + 0.001);
    }
  sections.sort((a, b) => a - b);
  // One cross section over the shoulders and down to the actual wheel openings.
  panels(
    sections.map((z) => [
      ...line(18, (t) => sideAt(z, 1 - t, -1)).slice(0, -1),
      ...line(32, (t) => deck(z, 2 * t - 1)),
      ...line(18, (t) => sideAt(z, t, 1)).slice(1),
    ]),
    paint,
  );
  box(body, shell, 0, 0.206, 0, spec.width * 0.79, 0.16, spec.length - 0.35, 0.05);
  // Wrap the fascia around the end of the wings. The shoulder edge is shared
  // with the side section, so the panel stays closed through the corner radius.
  function face(end: number, u: number, t: number) {
    const z = end * length;
    const [x, y, d] = deck(z, u),
      edge = sideAt(z, t, 1);
    const bottom = sill(z);
    const k = 1 - u ** 8;
    return [
      x + (edge[0] - waist(z)) * u,
      y + (bottom - y) * t,
      d +
        end *
          k *
          (0.049 * Math.sin(Math.PI * t * 1.48) - 0.038 * rounded((t - 0.31) / 0.18) - 0.085 * t ** 3),
    ];
  }
  for (const end of [-1, 1]) {
    panels(
      line(18, (t) => [t]).map(([t]) => line(32, (j) => face(end, 2 * j - 1, t))),
      paint,
    );
    const trim = (u: number, y: number, d: number) => {
      const z = end * length;
      const t = (height(z, u) - y) / (height(z, u) - sill(z));
      const [x, , depth] = face(end, u, t);
      return [x, y, depth + end * d];
    };
    const band = (low: number, high: number, w: number, m: T.Material, d = 0.012) => {
      panels(
        line(6, (t) => [t]).map(([t]) =>
          line(36, (v) => {
            const u = (v * 2 - 1) * w;
            return trim(u, low + (high - low) * t + (gt ? 0.088 : 0.035) * u * u, d);
          }),
        ),
        m,
      );
    };
    if (end < 0) {
      band(0.238, gt ? 0.442 : 0.511, 0.78, seal);
      for (let i = 0; i < 5; i++) band(0.264 + i * 0.038, 0.27 + i * 0.038, 0.69, smoked, 0.021);
      band(0.181, 0.216, 0.99, shell);
    } else {
      band(0.162, gt ? 0.481 : muscle ? 0.323 : 0.371, 0.965, shell);
      band(muscle ? 0.611 : gt ? 0.578 : 0.618, muscle ? 0.891 : gt ? 0.772 : 0.804, 0.97, smoked);
      band(muscle ? 0.896 : gt ? 0.777 : 0.81, muscle ? 0.905 : gt ? 0.786 : 0.819, 0.955, seal, 0.017);
      if (gt || muscle) band(0.37, 0.42, 0.89, seal, 0.014);
      for (let j = -4; j <= 4; j++) {
        if (gt && Math.abs(j) < 2) continue;
        box(body, seal, j * 0.151, 0.228, length - 0.06, 0.017, 0.117, 0.15, 0.008).rotation.x = -0.21;
      }
      if (gt) {
        // Rolled metal edge and the shadow seam under the light bar.
        band(0.59, 0.604, 0.946, seal, 0.027);
        band(0.756, 0.761, 0.947, chrome, 0.022);
        for (let j = 0; j < 2; j++) {
          const pts = line(36, (t) => {
            const u = 2 * t - 1;
            return trim(u * 0.95, 0.691 + 0.095 * u * u - j * 0.046, 0.031);
          });
          strip(body, diffuser, pts, 0.032);
          strip(
            body,
            j ? stop : led,
            pts.map(([x, y, z]) => [x, y, z + 0.023]),
            j ? 0.009 : 0.014,
          );
        }
      }
    }
    for (const sign of [-1, 1]) {
      if (end < 0) {
        const lamp = (s: number, t: number, d: number) => {
          const u = (muscle ? 0.417 : gt ? 0.575 : 0.484) + s * (muscle ? 0.518 : gt ? 0.369 : 0.444);
          const h = gt ? 0.472 + 0.065 * s : muscle ? 0.663 + 0.012 * s : 0.568 + 0.036 * s;
          return trim(
            sign * u,
            h + t * (muscle ? 0.079 : gt ? 0.041 : 0.059) * (0.73 + 0.27 * Math.sin(Math.PI * s)),
            d,
          );
        };
        panels(
          line(8, (t) => [t]).map(([t]) => line(21, (u) => lamp(u, 2 * t - 1, 0.015))),
          smoked,
        );
        strip(
          body,
          head,
          line(21, (u) => lamp(u, 0.686, 0.023)),
          gt ? 0.009 : 0.012,
        );
        strip(
          body,
          chrome,
          line(21, (u) => lamp(u, -0.92, 0.02)),
          0.006,
        );
        for (const t of gt ? [0.27, 0.49, 0.71] : [0.271, 0.595]) {
          const [x, y, z] = lamp(t, -0.134, 0.023);
          const r = gt ? 0.021 : muscle ? 0.044 : 0.032;
          mesh(body, new T.TorusGeometry(r, 0.006, 6, 20), chrome, x, y, z).rotation.y = -sign * t * 0.41;
          mesh(body, new T.CircleGeometry(r * 0.75, 20), head, x, y, z - 0.005).rotation.y = -sign * t * 0.41;
        }
        // Side brake inlet following the front bumper.
        panels(
          line(5, (t) => [t]).map(([t]) =>
            line(8, (u) => trim(sign * (0.794 + u * 0.147), 0.306 + t * (0.096 + 0.045 * u), 0.021)),
          ),
          shell,
        );
        for (let row = 0; row < 3; row++)
          strip(
            body,
            smoked,
            line(7, (u) => trim(sign * (0.798 + u * 0.141), 0.321 + row * 0.036, 0.025)),
            0.008,
          );
        strip(
          body,
          seal,
          line(28, (t) => {
            const [x, y, z] = deck(-length + 0.118 + t * (length - 1.18), sign * (0.478 + 0.24 * t));
            return [x, y + 0.002, z];
          }),
          0.004,
        );
      } else if (muscle) {
        for (let j = 0; j < 3; j++) {
          const u = sign * (0.49 + 0.158 * j);
          const [x, y, z] = trim(u, 0.765, 0.017);
          const lamp = box(body, diffuser, x, y, z, 0.112, 0.224, 0.061, 0.028);
          lamp.rotation.y = sign * 0.205;
          lamp.rotation.z = -sign * 0.16;
          for (const side of [-1, 1]) {
            const l = box(
              body,
              side < 0 ? led : stop,
              x + side * 0.027,
              y,
              z + 0.031,
              0.02,
              0.178,
              0.015,
              0.006,
            );
            l.rotation.z = lamp.rotation.z;
          }
        }
      } else if (!gt) {
        for (const u of [0.531, 0.815]) {
          const [x, y, z] = trim(sign * u, 0.717, 0.022);
          const axis = sign * (u > 0.7 ? 0.34 : 0.15);
          const r = u > 0.7 ? 0.104 : 0.083;
          for (const [m, radius, depth, thick] of [
            [seal, r, 0.0, 0.023],
            [chrome, r, 0.011, 0.01],
            [diffuser, r * 0.74, 0.021, 0.028],
            [stop, r * 0.77, 0.039, 0.012],
            [led, r * 0.64, 0.042, 0.006],
          ] as const) {
            mesh(
              body,
              new T.TorusGeometry(radius, thick, 10, 48),
              m,
              x + depth * Math.sin(axis),
              y,
              z + depth * Math.cos(axis),
            ).rotation.y = axis;
          }
          mesh(body, new T.CircleGeometry(r, 32), smoked, x, y, z + 0.009).rotation.y = axis;
          mesh(
            body,
            new T.CircleGeometry(r * 0.34, 24),
            lens,
            x + 0.013 * Math.sin(axis),
            y,
            z + 0.025,
          ).rotation.y = axis;
        }
      }
    }
  }
  // An independently curved greenhouse. The lower edge dives into the shoulder.
  const roof = muscle
    ? [
        [-1.19, 0.848, 0.85],
        [-0.48, 1.315, 0.71],
        [-0.3, 1.373, 0.689],
        [0.49, 1.389, 0.69],
        [0.72, 1.339, 0.72],
        [1.44, 0.974, 0.832],
      ]
    : gt
      ? [
          [-1.49, 0.71, 0.82],
          [-0.66, 1.13, 0.655],
          [-0.38, 1.197, 0.625],
          [0.177, 1.202, 0.604],
          [0.42, 1.163, 0.619],
          [1.46, 0.824, 0.769],
        ]
      : [
          [-1.215, 0.794, 0.792],
          [-0.525, 1.267, 0.646],
          [-0.308, 1.329, 0.624],
          [0.319, 1.365, 0.623],
          [0.58, 1.329, 0.635],
          [1.596, 0.887, 0.749],
        ];
  const curve = new T.CatmullRomCurve3(
    roof.map(([z, h, w]) => new V(w, h, z)),
    false,
    'catmullrom',
    0.4,
  );
  const canopy = (t: number, u: number) => {
    const v = curve.getPoint(t);
    const crown = 1 - 0.49 * Math.abs(2 * t - 1);
    return [v.x * u, v.y - (0.074 * u * u + 0.037 * u ** 8) * crown, v.z - (2 * t - 1) * 0.154 * u * u];
  };
  const edging = (t: number, u: number) => canopy(t, u).map((v, i) => (i === 1 ? v + 0.003 : v));
  for (const [a, b, m] of [
    [0, 0.232, glass],
    [0.232, 0.762, paint],
    [0.762, 1, glass],
  ] as const) {
    panels(
      line(16, (t) => [a + (b - a) * t]).map(([t]) => line(24, (u) => canopy(t, 2 * u - 1))),
      m,
    );
  }
  for (const t of [0.017, 0.232, 0.762, 0.989])
    strip(
      body,
      seal,
      line(24, (u) => edging(t, 2 * u - 1)),
      0.012,
    );
  // Dark parcel shelf and stitched bolsters behind the tinted rear glass.
  box(
    body,
    shell,
    0,
    gt ? 0.863 : muscle ? 0.974 : 0.931,
    gt ? 0.642 : 0.748,
    1.251,
    0.079,
    gt ? 0.79 : 1.036,
    0.038,
  );
  for (const side of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const bolster = box(
        body,
        smoked,
        side * (0.232 + j * 0.302),
        gt ? 0.979 : 1.047,
        0.227,
        0.077,
        0.262,
        0.175,
        0.031,
      );
      bolster.rotation.x = 0.19;
    }
    for (let i = 0; i < 7; i++)
      box(
        body,
        seal,
        side * 0.443,
        gt ? 0.909 : muscle ? 1.018 : 0.976,
        0.811 + i * 0.033,
        0.28,
        0.009,
        0.016,
        0.003,
      );
  }
  const exhausts: number[][] = [];
  for (const sign of [-1, 1]) {
    const sideGlass = (t: number, v: number) => {
      const [x, y, z] = canopy(t, sign);
      const base = height(z, 0.82) - 0.055;
      return [
        x * (1 - v) + sign * (waist(z) * 0.89) * v + 0.019 * sign * Math.sin(Math.PI * v),
        y + (base - y) * v,
        z,
      ];
    };
    panels(
      line(40, (t) => [t]).map(([t]) => line(6, (v) => sideGlass(t, v))),
      glass,
    );
    for (const [a, b, mat] of [
      [0, 0.19, paint],
      [0.56, 0.592, seal],
      [gt ? 0.675 : 0.725, 1, paint],
    ] as const) {
      panels(
        line(16, (t) => [a + (b - a) * t]).map(([t]) =>
          line(6, (v) => {
            const [x, y, z] = sideGlass(t, v);
            return [x + sign * (0.009 + 0.016 * Math.sin(Math.PI * v)), y, z];
          }),
        ),
        mat,
      );
    }
    // Roll the roof over the cantrail and widen it into the rear buttress.
    panels(
      line(36, (t) => [t]).map(([t]) =>
        line(9, (u) => {
          const width = 0.041 + (gt ? 0.161 : 0.096) * Math.max(0, Math.min(1, (t - 0.69) * 5));
          const [x, y, z] = canopy(t, sign * (1 - width + width * u));
          return [x + sign * 0.033 * u, y + 0.011 + 0.024 * Math.sin(u * Math.PI) - 0.016 * u ** 6, z];
        }),
      ),
      paint,
    );
    strip(
      body,
      seal,
      line(28, (t) =>
        edging(t, sign * (0.959 - (gt ? 0.161 : 0.096) * Math.max(0, Math.min(1, (t - 0.69) * 5)))),
      ),
      0.008,
    );
    strip(
      body,
      chrome,
      line(24, (t) => {
        const z = roof[0][0] + t * (roof[5][0] - roof[0][0]);
        return [sign * waist(z) * 0.864, height(z, 0.864), z];
      }),
      0.011,
    );
    const seam = (z: number, t: number) => {
      const [x, y, d] = sideAt(z, t, sign);
      return [x + sign * 0.0032, y, d];
    };
    strip(
      body,
      shell,
      [
        ...line(16, (t) => seam(-0.804 + 0.008 * t + 0.041 * t ** 4, 0.012 + 0.794 * t)),
        seam(-0.707, 0.875),
        seam(-0.59, 0.908),
        seam(-0.265, 0.908),
        seam(0, 0.908),
        seam(0.27, 0.908),
        seam(0.564, 0.908),
        seam(0.698, 0.857),
        ...line(16, (t) => seam(0.796 - 0.05 * (1 - t) ** 3, 0.785 - 0.771 * t)),
      ],
      0.0048,
    );
    // The sill turns out at the wheel wells and rises into the rear vent.
    const skirt = line(32, (t) => [t]).map(([t]) => {
      const z = (t * 2 - 1) * (axle - 0.424);
      const [x, y] = sideAt(z, 0.896, sign);
      const flare = gt ? 0.12 : 0.082;
      return [
        [x, y, z],
        [x + sign * flare, 0.206 + 0.048 * t ** 6, z],
        [x + sign * (flare + 0.018), 0.179, z],
        [x + sign * 0.026, 0.147, z],
      ];
    });
    panels(skirt, gt ? shell : paint);
    strip(
      body,
      seal,
      skirt.map((row) => row[2]),
      0.014,
    );
    strip(
      body,
      smoked,
      skirt.map((row) => row[3]),
      0.009,
    );
    // Rubber and bright reveal follow the actual window opening.
    const frame = (t: number, v: number) => {
      const [x, y, z] = sideGlass(t, v);
      return [x + sign * 0.016, y + 0.002, z];
    };
    strip(
      body,
      seal,
      line(24, (u) => frame(0.19 + u * (gt ? 0.485 : 0.535), 0.036)),
      0.014,
    );
    strip(
      body,
      smoked,
      line(23, (u) => frame(0.189 + u * (gt ? 0.49 : 0.54), 0.076)),
      0.006,
    );
    for (const t of [0.189, gt ? 0.675 : 0.725])
      strip(
        body,
        seal,
        line(9, (u) => frame(t, u)),
        0.011,
      );
    if (!gt) {
      // The gills stay on the sheet-metal web behind the front wheel.
      const width = axle - 0.403 - 0.802;
      for (let j = 0; j < (muscle ? 3 : 2); j++) {
        const path = line(7, (t) => {
          const z = -0.811 - width * ((j + 0.42 + 0.29 * t) / (muscle ? 3 : 2));
          const [x, y, d] = seam(z, 0.22 + 0.208 * t);
          return [x + sign * 0.004, y, d];
        });
        strip(body, seal, path, muscle ? 0.015 : 0.009);
        strip(
          body,
          smoked,
          path.map(([x, y, d]) => [x, y, d + 0.011]),
          0.004,
        );
      }
    }
    const handle = seam(0.527, 0.16);
    box(body, seal, handle[0], handle[1], handle[2], 0.036, 0.051, 0.203, 0.023);
    box(body, chrome, handle[0] + sign * 0.021, handle[1] + 0.005, handle[2], 0.022, 0.025, 0.165, 0.011);
    strip(
      body,
      seal,
      [
        [sign * 0.779, 0.867, -0.662],
        [sign * 0.92, 0.94, -0.627],
        [sign * 1.023, 0.97, -0.634],
      ],
      0.029,
    );
    // A convex glass stands proud of its rubber gasket. A paint cap and
    // indicator wrap around the front instead of two concentric ellipsoids.
    const mirror = (m: T.Material, y: number, z: number, w: number, h: number, d: number) => {
      const shell = mesh(body, new T.SphereGeometry(1, 28, 14), m, sign * (1.042 - (z + 0.649) * 0.21), y, z);
      shell.scale.set(w, h, d);
      shell.rotation.set(0, -sign * 0.213, sign * 0.096);
    };
    mirror(seal, 0.983, -0.649, 0.137, 0.071, 0.091);
    mirror(paint, 1.001, -0.672, 0.144, 0.065, 0.09);
    mirror(smoked, 0.985, -0.585, 0.126, 0.063, 0.034);
    mirror(chrome, 0.984, -0.569, 0.115, 0.052, 0.022);
    strip(
      body,
      chrome,
      line(12, (u) => [sign * (0.989 + 0.17 * u), 0.987 + 0.014 * (u - 0.5), -0.763 + 0.059 * u * u]),
      0.0045,
    );
    box(body, shell, sign * 0.383, 0.939, 0.174, 0.434, 0.527, 0.189, 0.086).rotation.x = 0.21;
    box(body, seal, sign * 0.383, gt ? 1.073 : 1.193, 0.239, 0.279, 0.179, 0.168, 0.067);
    for (const z of [-axle, axle]) {
      const arch = line(36, (t) => {
        const d = z + 0.403 * Math.cos(t * Math.PI);
        return [sign * (waist(d) - 0.028), 0.339 + 0.403 * Math.sin(t * Math.PI), d];
      });
      // Back the wheel well so the road cannot show through the opposite arch.
      mesh(
        body,
        new T.CircleGeometry(0.413, 40, 0, Math.PI),
        shell,
        sign * half * 0.599,
        0.339,
        z,
      ).rotation.y = Math.PI / 2;
      strip(body, seal, arch, 0.016);
      strip(
        body,
        paint,
        arch.map(([x, y, z]) => [x + 0.013 * sign, y + 0.012, z]),
        0.012,
      );
      panels(
        arch.map(([x, y, z]) => [
          [x, y, z],
          [x * 0.72, y, z],
        ]),
        shell,
      );
    }
    if (gt) {
      box(body, smoked, sign * 0.611, 1.015, 1.881, 0.034, 0.411, 0.174).rotation.x = -0.26;
      box(body, seal, sign * 0.898, 1.214, 1.927, 0.027, 0.143, 0.307);
      strip(
        body,
        paint,
        [
          [sign * 0.613, 1.142, 0.541],
          [sign * 0.692, 1.065, 0.988],
          [sign * 0.767, 0.988, 1.496],
          [sign * 0.8, 0.952, 1.783],
        ],
        0.061,
      );
      for (let j = 0; j < 4; j++)
        box(body, seal, sign * 0.558, 0.915 + j * 0.016, 1.88 - j * 0.091, 0.396, 0.039, 0.062).rotation.x =
          0.27;
    }
    if (muscle) {
      const scoop = line(12, (t) => [t]).map(([t]) =>
        line(8, (u) => {
          const [x, y, z] = deck(-1.91 + t * 0.693, sign * (0.146 + 0.314 * u));
          return [x, y + 0.007 + 0.076 * (1 - t) * Math.sin(Math.PI * u) ** 0.47, z];
        }),
      );
      panels(scoop, paint);
      panels([scoop[0], scoop[0].map(([x, , z]) => [x, 0.822, z])], shell);
      for (let j = 0; j < 4; j++)
        strip(
          body,
          seal,
          line(12, (u) => {
            const [x, y, z] = canopy(0.789 + j * 0.052, (0.26 + u * 0.69) * sign);
            return [x, y + 0.018, z];
          }),
          0.022,
        );
    }
    if (gt) {
      const vent = line(11, (t) => [t]).map(([t]) =>
        line(6, (u) => {
          const [x, y, z] = sideAt(0.293 + t * 0.592, 0.222 + (0.182 + t * 0.43) * u, sign);
          return [x + 0.004 * sign, y, z];
        }),
      );
      panels(vent, shell);
      strip(
        body,
        paint,
        vent.map((row) => row[row.length - 1]),
        0.018,
      );
      strip(
        body,
        smoked,
        vent.map((row) => row[Math.round((row.length - 1) / 3)]),
        0.012,
      );
    }
    const pipe = sign * (gt ? 0.109 : muscle ? 0.677 : 0.582),
      py = gt ? 0.354 : 0.319;
    for (const dx of muscle ? [-0.072, 0.072] : [0]) {
      const x = pipe + dx;
      mesh(
        body,
        new T.CylinderGeometry(0.061, 0.069, 0.196, 32, 1, true),
        exhaustMetal,
        x,
        py,
        length - 0.077,
      ).rotation.x = Math.PI / 2;
      mesh(body, new T.CircleGeometry(0.062, 32), shell, x, py, length + 0.004);
      mesh(body, new T.TorusGeometry(0.061, 0.007, 6, 32), exhaustMetal, x, py, length + 0.024);
      exhausts.push([x, py, length + 0.029]);
    }
  }
  if (gt) box(body, smoked, 0, 1.218, 1.947, 1.819, 0.049, 0.221, 0.022).rotation.x = -0.11;
  else {
    const crest = line(30, (u) => {
      const [x, y, z] = deck(length * 0.947, (2 * u - 1) * 0.948);
      return [x, y + 0.017, z];
    });
    strip(body, muscle ? seal : paint, crest, muscle ? 0.043 : 0.024);
  }
  strip(
    body,
    stop,
    line(12, (t) => edging(0.775, 0.87 * (t - 0.5))),
    0.01,
  );
  // Driver, head restraint, dashboard and harness seen through the glass.
  const cabin = gt ? -0.128 : 0;
  const ellipsoid = (x: number, y: number, z: number, w: number, h: number, d: number, m: T.Material) => {
    const shape = new T.SphereGeometry(1, 20, 12);
    shape.scale(w, h, d);
    return mesh(body, shape, m, x, y + cabin, z);
  };
  for (const k of [-1, 1]) {
    box(body, seal, k * 0.39, 0.773 + cabin, 0.19, 0.462, 0.621, 0.162, 0.065).rotation.x = 0.187;
    box(body, smoked, k * 0.39, 1.063 + cabin, 0.191, 0.245, 0.238, 0.126, 0.06).rotation.x = 0.11;
    box(body, seal, k * 0.39, 0.557 + cabin, -0.069, 0.462, 0.157, 0.581, 0.061);
  }
  box(body, seal, 0, 0.862 + cabin, -0.644, 1.453, 0.114, 0.327, 0.053);
  mesh(body, new T.TorusGeometry(0.147, 0.021, 6, 28), seal, -0.39, 1.011 + cabin, -0.391).rotation.x = -0.33;
  ellipsoid(-0.39, 0.855, -0.018, 0.205, 0.251, 0.119, seal);
  ellipsoid(-0.39, 1.119, -0.013, 0.129, 0.15, 0.148, smoked);
  ellipsoid(-0.39, 1.131, -0.073, 0.126, 0.073, 0.105, seal);
  for (const k of [-1, 1]) {
    const x = -0.39 + k * 0.144;
    strip(
      body,
      seal,
      [
        [x, 0.915 + cabin, 0.019],
        [x + k * 0.06, 0.809 + cabin, -0.15],
        [x, 1.018 + cabin, -0.38],
      ],
      0.05,
    );
    ellipsoid(x, 1.018, -0.376, 0.043, 0.058, 0.043, smoked);
    strip(
      body,
      lens,
      [
        [-0.39 + k * 0.084, 0.973 + cabin, 0.058],
        [-0.39 + k * 0.077, 0.948 + cabin, -0.096],
        [-0.39 + k * 0.049, 0.722 + cabin, -0.13],
      ],
      0.017,
    );
  }
  // Recessed vent blades and panel joins on the rear deck.
  for (const side of [-1, 1]) {
    const seam = line(19, (t) => {
      const z = 1.44 + (length - 1.51) * t;
      const [x, y, d] = deck(z, side * (0.821 - 0.111 * t));
      return [x, y + 0.002, d];
    });
    strip(body, seal, seam, 0.004);
    for (let i = 0; i < 4; i++) {
      const y = 0.395 + i * 0.032;
      const pts = line(8, (t) => {
        const u = side * (0.742 + t * 0.176);
        const [x, , z] = face(1, u, (height(length, u) - y) / (height(length, u) - sill(length)));
        return [x, y + 0.031 * t, z + 0.006];
      });
      strip(body, seal, pts, 0.011);
    }
  }
  // The roof antenna has a low teardrop footprint, clear of the glass.
  if (!gt) {
    const [, y, z] = canopy(0.677, 0);
    const fin = mesh(body, new T.SphereGeometry(1, 18, 8), paint, 0, y + 0.004, z);
    fin.scale.set(0.04, 0.052, 0.113);
    fin.rotation.x = 0.117;
  }
  if (!gt && !muscle) {
    for (let j = -7; j <= 7; j++) {
      const pts = line(5, (t) => {
        const [x, y, z] = deck(1.67 + t * 0.126, j * 0.056);
        return [x, y + 0.004, z];
      });
      strip(body, smoked, pts, 0.015);
    }
  }
  const { plate, letters } = registration(model, slot);
  const plateY = gt ? 0.523 : muscle ? 0.486 : 0.49;
  box(body, seal, 0, plateY, length + 0.026, 0.534, 0.152, 0.042, 0.018);
  // A rolled return under the painted bumper, a recessed valance and
  // separate surrounds keep the tailpipes anchored in the lower body.
  const skirt = line(32, (t) => {
    const x = t * 2 - 1;
    return [x * half * 0.872, 0.19 + 0.039 * x * x, length - 0.019 - 0.25 * x * x * x * x];
  });
  strip(body, smoked, skirt, 0.024);
  for (const [x, y, z] of exhausts) {
    const r = muscle ? 0.073 : 0.086;
    mesh(body, new T.CylinderGeometry(r, r + 0.019, 0.128, 32), seal, x, y, z - 0.084).rotation.x =
      Math.PI / 2;
    mesh(body, new T.TorusGeometry(r, 0.012, 8, 32), smoked, x, y, z - 0.023);
    mesh(body, new T.TorusGeometry(0.051, 0.004, 6, 32), smoked, x, y, z - 0.005);
  }
  for (const k of [-1, 1]) {
    const x = k * (muscle ? 0.435 : gt ? 0.624 : 0.49);
    box(body, lens, x, 0.409, length - 0.009, 0.152, 0.025, 0.02, 0.012);
    const bolt = mesh(
      body,
      new T.TorusGeometry(0.016, 0.004, 5, 14),
      smoked,
      k * 0.336,
      0.488,
      length + 0.03,
    );
    bolt.rotation.y = k * 0.062;
  }
  batch(body);
  if (phone)
    for (const part of body.children)
      if (part instanceof T.Mesh) part.castShadow = part.material === paint || part.material === glass;
  const reflection = reflectionBody(body, model, stop, led, paint, glass, shell, head);
  scene.add(reflection.mesh);
  mesh(body, new T.PlaneGeometry(0.498, 0.124), plate, 0, plateY, length + 0.049);
  mesh(
    body,
    new T.PlaneGeometry(gt ? 0.398 : 0.448, gt ? 0.05 : 0.068),
    letters,
    0,
    gt ? 0.889 : muscle ? 0.747 : 0.708,
    gt ? length - 0.08 : length + 0.043,
  ).rotation.x = gt ? -1.27 : 0;
  const rotor = mat(0x92908a, 0.52, 0.45);
  const caliper = mat(gt ? 0xe59122 : muscle ? 0xd03817 : 0xe1220e, 0.25, 0.31);
  const wheels = axles.map(([, side], index) => {
    const carrier = new T.Group();
    group.add(carrier);
    if (index > 1) return { carrier, rim: new T.Group() };
    const rim = new T.Group();
    if (compact) {
      // A distant wheel still steers and spins. A single tyre, machined
      // face and five radial ribs replace drilled rotors and hub hardware.
      mesh(carrier, new T.CylinderGeometry(0.339, 0.339, 0.25, 20), rubber).rotation.z = Math.PI / 2;
      mesh(rim, new T.CylinderGeometry(0.237, 0.237, 0.018, 16), shell, side * 0.13).rotation.z = Math.PI / 2;
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * Math.PI) / 5;
        box(
          rim,
          chrome,
          side * 0.144,
          0.11 * Math.cos(a),
          0.11 * Math.sin(a),
          0.022,
          0.231,
          0.04,
        ).rotation.x = a;
      }
      batch(rim);
      for (const part of rim.children) part.castShadow = false;
      return { carrier, rim };
    }
    // The lathe axis follows the half shaft. Tyre crown, water channels,
    // bead, drop centre and the two machined lips have different profiles.
    const lathe = (m: T.Material, profile: number[][]) => {
      const section = profile.map(([x, r]) => new T.Vector2(r, x));
      mesh(rim, new T.LatheGeometry(section, phone ? 40 : slot ? 40 : 72), m).rotation.z =
        (-side * Math.PI) / 2;
    };
    const grooves: number[][] = [];
    for (const channel of [-0.068, -0.024, 0.024, 0.068]) {
      grooves.push(
        [channel - 0.006, 0.339],
        [channel - 0.004, 0.332],
        [channel + 0.004, 0.332],
        [channel + 0.006, 0.339],
      );
    }
    lathe(rubber, [
      [-0.128, 0.237],
      [-0.139, 0.269],
      [-0.132, 0.308],
      [-0.12, 0.33],
      [-0.096, 0.339],
      ...grooves,
      [0.096, 0.339],
      [0.115, 0.334],
      [0.127, 0.326],
      [0.137, 0.309],
      [0.139, 0.296],
      [0.14, 0.294],
      [0.139, 0.289],
      [0.137, 0.274],
      [0.139, 0.272],
      [0.139, 0.267],
      [0.131, 0.25],
      [0.128, 0.235],
    ]);
    lathe(shell, [
      [-0.128, 0.24],
      [-0.123, 0.217],
      [0.093, 0.218],
      [0.139, 0.229],
      [0.14, 0.246],
    ]);
    lathe(chrome, [
      [0.124, 0.225],
      [0.144, 0.231],
      [0.149, 0.236],
      [0.148, 0.244],
      [0.144, 0.246],
      [0.131, 0.246],
    ]);
    lathe(smoked, [
      [0.123, 0.225],
      [0.14, 0.223],
      [0.146, 0.23],
    ]);
    if (!slot)
      for (let i = 0; i < 58; i++) {
        const a = (i * Math.PI) / 29;
        for (const s of [-1, 1]) {
          const tread = box(
            rim,
            shell,
            s * 0.095,
            0.336 * Math.cos(a),
            0.336 * Math.sin(a),
            0.049,
            0.005,
            0.006,
            0.001,
          );
          tread.rotation.set(a, 0.31 * s, -s * 0.069);
        }
      }
    const hub = (m: T.Material, at: number, r: number, depth: number, segments = 40) => {
      mesh(rim, new T.CylinderGeometry(r, r, depth, segments), m, side * at).rotation.z = Math.PI / 2;
    };
    hub(shell, 0.009, 0.221, 0.042);
    hub(rotor, 0.074, 0.193, 0.018, 56);
    hub(smoked, 0.088, 0.111, 0.023);
    lathe(chrome, [
      [0.083, 0.182],
      [0.085, 0.185],
      [0.083, 0.189],
    ]);
    // The caliper follows steering and suspension but not wheel spin.
    box(carrier, caliper, side * 0.098, 0.011, 0.158, 0.031, 0.173, 0.062, 0.021).rotation.x = 0.082;
    const spokes = [8, 5, 12][model];
    for (let i = 0; i < (slot ? 24 : 56); i++) {
      const a = (i * Math.PI) / (slot ? 12 : 28),
        r = 0.137 + 0.026 * (i % 2);
      mesh(
        rim,
        new T.CircleGeometry(0.0046, 6),
        shell,
        side * 0.084,
        r * Math.cos(a),
        r * Math.sin(a),
      ).rotation.y = (side * Math.PI) / 2;
    }
    // Sweep each rib along a concave path with a cut bevel. The Vela
    // forks above the hub, the Grom is dished and the Sirin is swept.
    function rib(angle: number, branch: number) {
      const offset: number[] = [],
        triangles: number[] = [];
      const segments = slot ? 4 : 8;
      for (let j = 0; j <= segments; j++) {
        const t = j / segments;
        const r = 0.041 + 0.194 * t;
        const a = angle + (gt ? 0.19 * t * t : muscle ? 0.035 * t : branch * 0.115 * t ** 0.68);
        const width = gt ? 0.017 - 0.009 * t : muscle ? 0.041 - 0.018 * t : 0.015 - 0.005 * t;
        const face = 0.122 + 0.044 * Math.sin(t * 1.98) + 0.008 * t - 0.012 * t ** 9;
        const flank = [
          [-1, -0.027],
          [-1, -0.005],
          [-0.71, 0.001],
          [0.63, 0.001],
          [1, -0.004],
          [1, -0.027],
        ];
        for (const [w, d] of flank) {
          offset.push(
            side * (face + d),
            r * Math.cos(a) - width * w * Math.sin(a),
            r * Math.sin(a) + width * w * Math.cos(a),
          );
        }
        if (!j) continue;
        for (let l = 0; l < 6; l++) {
          const k = (j - 1) * 6 + l,
            h = (j - 1) * 6 + ((l + 1) % 6);
          triangles.push(k, h, k + 6, h, h + 6, k + 6);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(offset, 3));
      g.setIndex(triangles);
      g.computeVertexNormals();
      mesh(rim, g, chrome);
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i * 2 * Math.PI) / spokes;
      if (gt || muscle) rib(a, 0);
      else {
        rib(a, -1);
        rib(a, 1);
      }
    }
    hub(smoked, 0.122, 0.069, 0.038);
    hub(chrome, 0.144, 0.059, 0.009);
    hub(seal, 0.149, 0.032, 0.011);
    hub(chrome, 0.156, 0.019, 0.005, 6);
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      for (const [m, r, x] of [
        [seal, 0.011, 0.149],
        [chrome, 0.006, 0.155],
      ] as const)
        mesh(
          rim,
          new T.CylinderGeometry(r, r, 0.009, 6),
          m,
          side * x,
          0.045 * Math.cos(a),
          0.045 * Math.sin(a),
        ).rotation.z = Math.PI / 2;
    }
    batch(rim);
    // Only the tyre silhouette affects the contact shadow. Leave the
    // sub-pixel drilled holes and the wheel nuts out of the depth pass.
    for (const part of rim.children) part.castShadow = part instanceof T.Mesh && part.material === rubber;
    return { carrier, rim };
  });
  wheels.forEach((w, i) => {
    if (i >= 2) {
      w.rim = wheels[i - 2].rim.clone();
      w.carrier.add(wheels[i - 2].carrier.children[0].clone());
    }
    w.carrier.add(w.rim);
  });
  const rolling = wheelExposure(model);
  const discs = wheels.map(({ carrier }, i) => rolling.add(carrier, axles[i][1]));
  const heat = fumes.attach(body, exhausts);
  return {
    group,
    reflection: reflection.mesh,
    body,
    exhausts,
    update(q: Car, distance: number, time: number, reduced: boolean) {
      const hot = heat(q, time, reduced, distance);
      exhaustMetal.emissive.setRGB(0.29 * hot, 0.13 * hot, 0.084 * hot);
      group.position.set(q.x, q.y, -q.z);
      group.rotation.y = -q.a;
      diffuser.emissive.setRGB(q.brake ? 0.203 : 0.023, 0.0007, 0.0002);
      stop.color.set(q.brake ? 0xff1e0b : 0xc30c03).multiplyScalar(q.brake ? 4 : 1);
      led.color.set(q.brake ? 0xff5326 : 0xff2508).multiplyScalar(q.brake ? 5 : 1.75);
      rolling.update(q.v, q.spin);
      discs.forEach((disc, i) => {
        disc.visible = !reduced && q.v > 5.85 && distance < 42 && (i < 2 || q.lock < 0.12);
      });
      const levels = wheels.map(({ carrier, rim }, i) => {
        const w = wheel(q, i),
          h = w.y - q.y;
        carrier.position.set(w.d, h + 0.339, -w.l);
        carrier.rotation.y = i < 2 ? -0.31 * q.steer : 0;
        rim.rotation.x = -(i < 2 ? q.spin : q.rearSpin);
        carrier.visible = true;
        return h;
      });
      body.position.y = levels.reduce((a, b) => a + b, 0) / 4;
      body.rotation.x =
        Math.atan((levels[0] + levels[1] - levels[2] - levels[3]) / (2 * spec.base)) + q.pitch * 0.673;
      body.rotation.z =
        Math.atan((levels[1] + levels[3] - levels[0] - levels[2]) / (1.632 * spec.width)) + q.roll * 0.625;
      reflection.follow(group, q.brake);
      return hot;
    },
  };
}
