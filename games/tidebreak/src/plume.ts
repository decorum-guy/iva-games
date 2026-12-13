import * as T from 'three';
import { hash } from './optics';
import type { Effect } from './race';

export function plumes(uniforms: Record<string, T.IUniform>) {
  const rand = hash(4918);
  const geo = new T.BufferGeometry();
  const jets = [],
    seeds = [];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < (j ? 640 : 1600); i++) {
      jets.push(j, i % 2 ? 1 : -1, rand());
      seeds.push(rand(), rand(), rand());
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(jets, 3));
  geo.setAttribute('seed', new T.Float32BufferAttribute(seeds, 3));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, impact: { value: -10 } },
    vertexShader: `
    uniform vec4 craft[6];
    uniform vec4 touch[6];
    uniform vec3 slip[6];
    uniform vec2 screen;
    uniform float t,velocity,boost,impact,storm;
    attribute vec3 seed;
    varying float alpha,color;
    void main(){
      int id=int(position.x);
      vec4 c=craft[id];
      float side=position.y;
      float burst=exp(-max(0.,t-impact)*3.1)*(id==0?1.:0.);
      float age=fract(position.z+t*(1.9+seed.x*.91));
      float speed=slip[id].x;
      float outside=max(0.,-side*slip[id].y);
      float reach=age*(3.4+seed.y*14.)*speed;
      float y=.02+age*(1.-age)*(.35+seed.y*2.7+burst*5.+slip[id].z+outside*6.*seed.x)*speed;
      float x=(1.74+age*(1.25+seed.x*4.4+outside*2.4)+burst*age*2.2)*side;
      float z=1.27+reach+seed.z*1.35;
      vec2 p=c.xy+vec2(cos(c.z)*x+sin(c.z)*z,cos(c.z)*z-sin(c.z)*x);
      // Reuse the same point budget for two ballistic fans at touchdown.
      vec4 hit=touch[id];
      float life=hit.z-.075*seed.y;
      if(hit.w>0. && seed.z<.68 && life>=0. && life<.68){
        float fade=1.-smoothstep(.31,.68,life);
        float width=side*(1.65+life*(5.+11.*seed.x));
        float behind=seed.y*4.-1.-life*(4.+12.*position.z);
        vec2 spray=hit.xy+vec2(cos(c.z)*width+sin(c.z)*behind,cos(c.z)*behind-sin(c.z)*width);
        y=mix(y,max(0.,life*(5.+12.*seed.y-23.*life))*hit.w,fade);
        p=mix(p,spray,fade);
        age*=1.-fade;
      }
      vec4 v=viewMatrix*vec4(p.x,y,p.y,1.);
      gl_Position=projectionMatrix*v;
      float diameter=seed.z>.92?.42:.038+seed.x*.056;
      gl_PointSize=clamp(screen.y*diameter*(.41+age)/max(1.,-v.z),1.,screen.y*.087);
      color=seed.x;
      alpha=(1.-age)*speed*c.w*min(1.,max(0.,-v.z*.28))*(seed.z>.92?.26:.59)*(1.+outside*.4);
    }
   `,
    fragmentShader: `
     varying float alpha,color;
     uniform float storm;
     void main(){
       vec2 p=gl_PointCoord*2.-1.;
       float d=max(0.,1.-dot(p,p));
       vec3 fog=mix(vec3(.74,.87,1.14),vec3(.39,.67,.95),storm);
       gl_FragColor=vec4(fog*(.47+color*1.03),alpha*d*d);
     }`,
  });
  const spray = new T.Points(geo, mat);
  spray.frustumCulled = false;
  const falling = new T.BufferGeometry();
  const position = [];
  for (let i = 0; i < 2260; i++) {
    const x = rand() * 65 - 32.5,
      y = rand() * 23,
      z = rand() * 56;
    position.push(x, y, z, x, y, z);
  }
  falling.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  const drops = new T.LineSegments(
    falling,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms,
      vertexShader: `
     uniform float t,distanceRun;
     varying float brightness;
     void main(){
       float a=mod(float(gl_VertexID),2.);
       vec3 rain=vec3(position.x,mod(position.y-t*37.,23.)-6.,-mod(position.z-distanceRun,56.));
       rain+=vec3(.046,-.52,.47)*a;
       brightness=.31*a;
       gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+rain,1.);
     }`,
      fragmentShader: `
     uniform float storm;
     varying float brightness;
     void main(){gl_FragColor=vec4(.55,.74,1.,storm*storm*brightness);}
   `,
    }),
  );
  drops.frustumCulled = false;
  const count = 82;
  const fragments = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.36, metalness: 0.39 }),
    count,
  );
  const bits = Array.from({ length: count }, (_, i) => {
    fragments.setColorAt(i, new T.Color(i % 4 === 0 ? 0xffefe3 : i % 3 === 0 ? 0x10121a : 0xdf4916));
    return {
      velocity: new T.Vector3((rand() - 0.5) * 27, 3 + rand() * 11, -rand() * 33),
      angular: rand() * 8,
      size: 0.083 + rand() * 0.32,
    };
  });
  const obj = new T.Object3D();
  fragments.visible = false;
  fragments.frustumCulled = false;
  const born = new T.Vector3();
  let event = -100;
  function impact(kind: Effect, origin: T.Vector3) {
    if (kind === 'splash' || kind === 'debris' || kind === 'wall') {
      mat.uniforms.impact.value = uniforms.t.value;
    }
    if (kind === 'debris') {
      event = uniforms.t.value;
      born.copy(origin);
      born.z -= 4.2;
    }
  }
  function update() {
    drops.visible = uniforms.storm.value > 0.04;
    const age = uniforms.t.value - event;
    fragments.visible = age < 1.65;
    if (fragments.visible)
      for (const [i, bit] of bits.entries()) {
        obj.position.copy(born).addScaledVector(bit.velocity, age);
        obj.position.y += 0.71 - age * age * 11.72;
        obj.rotation.set(age * bit.angular, i * 4.2 + age * 5, age * 8);
        obj.scale.set(bit.size, bit.size * 0.45, bit.size * 0.74);
        obj.updateMatrix();
        fragments.setMatrixAt(i, obj.matrix);
      }
    fragments.instanceMatrix.needsUpdate = fragments.visible;
  }
  return { spray, drops, fragments, impact, update };
}
