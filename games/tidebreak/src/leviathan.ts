import * as T from 'three';
import { shared } from './optics';
import { river, yaw, ease } from './race';

// A free-swimming light sculpture. Stations run from the blunt crown to
// the tail stock. The fins are closed tapered foils with their own section.
function sculpture() {
  const vertices: number[] = [],
    tex: number[] = [],
    indices: number[] = [],
    tags: number[] = [];
  const axis = (a: number, b: number, q: number) => a + (b - a) * q;
  function surface(rows: number[][], side: number, fluke = false) {
    const start = vertices.length / 3,
      cols = 52,
      segments = (rows.length - 1) * 6;
    for (let i = 0; i <= segments; i++) {
      const idx = Math.min(rows.length - 2, Math.floor(i / 6)),
        q = i / 6 - idx;
      const [z, x, y, w, h] = rows[idx].map((b, j) => {
        const a = rows[Math.max(0, idx - 1)][j],
          c = rows[idx + 1][j],
          d = rows[Math.min(rows.length - 1, idx + 2)][j];
        return b + 0.5 * q * (c - a + q * (2 * a - 5 * b + 4 * c - d + q * (3 * (b - c) + d - a)));
      });
      for (let j = 0; j <= cols; j++) {
        const angle = (j / cols) * Math.PI * 2;
        const u = Math.cos(angle),
          v = Math.sin(angle);
        if (side === 0) vertices.push(x + w * u, y + h * v, z);
        else vertices.push(x * side, y + h * v, z + w * u);
        tags.push(side === 0 ? 0 : fluke ? 2 : 1);
        tex.push(axis(0, 1, i / segments), j / cols);
        if (i && j) {
          const a = start + (cols + 1) * i + j;
          if (side === 1) indices.push(a - cols - 2, a - 1, a, a - cols - 2, a, a - cols - 1);
          else indices.push(a - cols - 2, a, a - 1, a - cols - 2, a - cols - 1, a);
        }
      }
    }
  }
  surface(
    [
      [-18, 0, 0.24, 0.05, 0.04],
      [-17.46, 0, 0.41, 2.07, 0.75],
      [-15, 0, 0.41, 3.54, 1.96],
      [-11, 0, 0.45, 4.07, 3.13],
      [-6, 0, 0.31, 4.15, 3.77],
      [-2, 0, 0.21, 3.71, 3.6],
      [3, 0, 0.41, 2.82, 2.94],
      [7, 0, 0.53, 2.02, 2.13],
      [12, 0, 0.18, 1.22, 1.48],
      [16, 0, 0.06, 0.82, 0.98],
      [20, 0, 0.3, 0.63, 0.57],
      [21.5, 0, 0.23, 0.04, 0.06],
    ],
    0,
  );
  for (const side of [-1, 1]) {
    surface(
      [
        [-6.72, 2.22, -0.95, 1.44, 0.48],
        [-5.21, 4.47, -1.47, 1.9, 0.45],
        [-2.23, 7.23, -2.36, 1.61, 0.3],
        [1.73, 9.21, -3.02, 1.24, 0.23],
        [3.07, 10.45, -3.23, 0.81, 0.19],
        [5.41, 12.25, -3.15, 0.06, 0.015],
      ],
      side,
    );
    surface(
      [
        [20.22, 0.0, 0.23, 1.21, 0.41],
        [20.33, 1.26, 0.14, 2.01, 0.41],
        [20.93, 3.43, 0.22, 1.92, 0.31],
        [21.37, 5.27, 0.68, 1.47, 0.23],
        [22.24, 6.65, 1.19, 0.79, 0.146],
        [23.43, 7.63, 1.58, 0.04, 0.02],
      ],
      side,
      true,
    );
  }
  surface(
    [
      [7.1, 0, 2.54, 0.18, 0.38],
      [7.34, 0, 3.15, 0.27, 0.39],
      [7.84, 0, 3.64, 0.18, 0.24],
      [8.6, 0, 4, 0.015, 0.025],
    ],
    0,
  );
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  geo.setAttribute('part', new T.Float32BufferAttribute(tags, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
export function leviathan(uniforms: Record<string, T.IUniform>) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, fade: { value: 0 } },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: true,
    vertexShader: `
    uniform float t;
    attribute float part;
    varying float region;
    varying vec3 point,obj;
    varying vec2 coord;
    void main(){
      vec3 p=position;
      float q=smoothstep(-10.,22.,p.z);
      float phase=t*2.35-p.z*.141;
      p.y+=sin(phase)*q*q*5.36+.84*sin(t*1.76);
      p.x+=sin(phase*.5)*q*1.83;
      if(part==1.)p.y+=1.46*sin(phase-.85)*smoothstep(4.,12.,abs(p.x));
      obj=position;coord=uv;region=part;
      point=(modelMatrix*vec4(p,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }
  `,
    fragmentShader:
      shared +
      `
    varying vec3 point,obj;
    varying vec2 coord;
    varying float region;
    uniform float fade;
    void main(){
      vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
      float contour=pow(1.-abs(dot(normal,normalize(cameraPosition-point))),2.1);
      vec3 electric=mix(vec3(.032,.853,1.72),vec3(.462,.177,1.94),.41+.36*sin(obj.z*.21+t));
      float side=abs(obj.x);
      float pleats=(1.-smoothstep(-7.,.5,obj.z))*(1.-smoothstep(-2.,-.4,obj.y));
      float rib=pow(.5+.5*cos(coord.y*131.946),5.)*pleats;
      vec2 uv=vec2(obj.z+.67*obj.x,obj.y+obj.x*.47);
      vec2 field=uv*vec2(.33,.86)+vec2(-.64*t,0.);
      float trail=noise(field)+.5*noise(2.4*field)+.3*noise(4.2*field);
      float web=pow(max(0.,1.-abs(trail-.94)*4.),6.);
      float ribbon=pow(.5+.5*sin(obj.z*2.13+5.61*trail-5.*t),8.);
      float fleck=smoothstep(.71,.95,noise(uv*5.8))*smoothstep(.42,.85,trail);
      float mouth=(1.-smoothstep(.014,.11,abs(obj.y-.29-.012*sq(obj.z+15.))))*(1.-smoothstep(-10.2,-8.,obj.z));
      float eye=1.-smoothstep(.09,.31,length(vec2(obj.z+9.36,obj.y-.18)));
      vec3 col=vec3(.009,.051,.172)+electric*(.194+.3*trail+.43*ribbon+.9*web+1.57*contour);
      col+=vec3(.051,.388,.79)*step(.5,region);
      col+=vec3(.206,.721,1.)*(pleats*.62+rib*.94+fleck*5.7+eye*6.);
      col*=1.-.86*mouth;
      col*=.84+.16*sin(point.y*17.-t*8.);
      gl_FragColor=vec4(col,fade*min(1.,.75+contour));
    }
  `,
  });
  mat.forceSinglePass = true;
  const mesh = new T.Mesh(sculpture(), mat);
  mesh.visible = false;
  function update(s: number, t: number) {
    // At 30 m above the floodway the sculpture clears the two low viaducts.
    const start = s < 800 ? 64 : s < 2300 ? 1578 : 2670;
    const d = s - start;
    mesh.visible = d > 0 && d < 386;
    if (!mesh.visible) return;
    const q = d / 386;
    const dist = s + 124 - 145 * q;
    const dir = start === 1578 ? -1 : 1;
    const lateral = dir * 9 * Math.cos(q * 4.43);
    const heading = yaw(dist);
    mesh.position.set(
      river(dist) + lateral * Math.cos(heading),
      27.4 + 4.4 * Math.cos(q * 6.28),
      -dist - lateral * Math.sin(heading),
    );
    mesh.rotation.set(
      -0.21 + 0.53 * q,
      heading + dir * (1.09 - q * 0.55),
      0.32 * Math.sin(q * 7 + t * 0.42),
      'YXZ',
    );
    mesh.scale.setScalar(1.42);
    mat.uniforms.fade.value = ease(d / 42) * (1 - ease((d - 323) / 63));
  }
  return { mesh, update };
}
