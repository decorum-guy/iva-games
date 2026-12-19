import * as T from 'three';

// A seeded tile shared by the stellar granulation, flare filaments and distant dust.
export function randomness(seed = 78) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function skySurface() {
  const r = randomness();
  const texture = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 * 4 }, () => Math.floor(256 * r())),
    256,
    256,
    T.RGBAFormat,
  );
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const uniforms = {
    field: { value: texture },
    sun: { value: new T.Vector3() },
    size: { value: new T.Vector2() },
    time: { value: 0 },
    eclipse: { value: 0 },
  };
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
 uniform sampler2D field;
 uniform float time;
 uniform vec3 sun;
 uniform vec2 size;
 uniform float eclipse;
 varying vec2 uv0;
 float noise(vec2 p) {
   vec2 f=fract(p);
   return texture2D(field,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
 }
 float fbm(vec2 p){
   mat2 rot=mat2(1.63,1.22,-1.22,1.63);
   float a=.54*noise(p);
   p=rot*p+71.92; a+=.26*noise(p);
   p=rot*p+13.3; a+=.13*noise(p);
   p=rot*p+172.4; return a+.07*noise(p);
 }
 float stars(vec2 p){
   vec3 rnd=texture2D(field,(floor(p)+.5)/256.).rgb;
   vec2 dp=fract(p)-mix(vec2(.18),vec2(.82),rnd.rg);
   float st=exp(-dot(dp,dp)*780.);
   return smoothstep(.83,1.,rnd.b)*st;
 }
 void main(){
   vec2 coord=(uv0-.5)*size;
   vec2 p=(coord-sun.xy)/sun.z;
   float t=time*.039;
   float d=length(p);
   float edge=abs(d-1.);
   vec2 cloud=mat2(.84,-.54,.54,.84)*coord;
   float e=fbm(cloud*vec2(4.,7.)+.215);
   float g=exp(-abs(cloud.y+.3+.45*(e-.5))*4.);
   vec3 space=vec3(.008,.015,.045)+(g*e*e+.06*e)*vec3(.17,.48,.73);
   space+=pow(max(0.,fbm(cloud*3.+e)-.33),3.)*vec3(.30,.35,.67);
   float dots=stars(cloud*66.)+stars(cloud*33.+1.)+.53*stars(cloud*109.);
   space+=dots*vec3(.8,.92,1.);
   float ang=atan(p.y,p.x);
   float halo=exp(-edge*2.7)*.34+exp(-edge*8.)*.26+exp(-edge*30.)*.38;
   vec3 shade=space+vec3(1.,.34,.066)*halo;
   if(d<1.53){
     vec2 q=vec2(ang*13.,(d-1.)*7.);
     float flame=fbm(q+vec2(.14*t,t*1.1));
     float drape=fbm(q*vec2(2.,.9)+flame*4.+vec2(.5*t,2.*t));
     float rays=exp(-edge*(14.-9.*flame))*(.36+1.4*drape*drape);
     float wire=sin(q.x*.64+.3*t)*.085;
     float flare=exp(-70.*abs(edge-.10-wire-.019*flame))*smoothstep(.45,.78,flame);
     shade+=vec3(1.,.48,.10)*(rays+flare*.93);
     if(d<1.002){
       float z=sqrt(max(.0,1.-d*d));
       vec2 v=p/(.22+z*.55)+vec2(.09*t,.03*t);
       float cell=fbm(v*4.+t*.4);
       vec2 curl=vec2(fbm(v*7.+cell+t*.2),fbm(v*6.+8.+cell-t*.24));
       float fil=fbm(v*15.+curl*5.+t*.13);
       float gran=fbm(v*50.+curl*14.);
       float hot=.48*cell+.4*fil+.12*gran;
       hot=clamp((hot-.22)*1.95,0.,1.);
       vec3 core=mix(vec3(.73,.126,.024),vec3(1.,.78,.26),smoothstep(.0,.68,hot));
       core=mix(core,vec3(1.,1.,.86),smoothstep(.46,1.,hot));
       core+=vec3(.19,.28,.15)*(.43*z+.64*gran)+vec3(.2,.48,.46)*exp(-edge*38.);
       shade=mix(core,shade,smoothstep(.997,1.002,d));
     }
   }
   vec2 ob=p-vec2((1.-eclipse)*5.,.04);
   float disk=length(ob);
   float rim=exp(-abs(disk-1.026)*55.);
   vec3 moon=vec3(.017,.026,.057)+.07*vec3(.2,.23,.27)*fbm(ob*14.);
   shade=mix(moon,shade,smoothstep(1.022,1.027,disk))+rim*vec3(.9,.56,.27);
   shade*=1.-.33*dot(uv0-.5,uv0-.5)*2.;
   shade+=(texture2D(field,gl_FragCoord.xy/256.).b-.5)*.021;
   gl_FragColor=vec4(shade,1.);
 }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return {
    mesh,
    uniforms,
    dispose() {
      mesh.geometry.dispose();
      texture.dispose();
      mat.dispose();
    },
  };
}

// An analytical HDR probe. A compact solar lobe lights the folds while the blue limb
// below the array reflects in the polished spindle. Computed once per context.
export function probe(renderer: T.WebGLRenderer) {
  const w = 256,
    h = 128,
    buf = new Uint16Array(w * h * 4);
  const sun = new T.Vector3(-0.84, 0.53, 0.44).normalize();
  const d = new T.Vector3();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = (i / w - 0.5) * Math.PI * 2,
        b = (j / h - 0.5) * Math.PI;
      d.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
      const dp = Math.max(d.dot(sun), 0);
      const limb = Math.exp(-((b + 0.53 + 0.09 * d.z) ** 2) * 180);
      const radiance = dp ** 9 * 1.6 + dp ** 34 * 5 + dp ** 95 * 15;
      const fill = 0.18 + 0.115 * Math.sin(6 * a) * Math.cos(4 * b);
      const rgb = [
        fill + 0.71 * limb + radiance,
        fill + 1.25 * limb + radiance * 0.67,
        fill + 0.08 + 2.6 * limb + radiance * 0.32,
        1,
      ];
      for (let c = 0; c < 4; c++) buf[(j * w + i) * 4 + c] = T.DataUtils.toHalfFloat(rgb[c]);
    }
  const map = new T.DataTexture(buf, w, h, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  const filter = new T.PMREMGenerator(renderer);
  const env = filter.fromEquirectangular(map);
  map.dispose();
  filter.dispose();
  return env;
}
