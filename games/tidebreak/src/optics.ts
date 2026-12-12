import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

export function hash(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}
export function noiseMap() {
  const r = hash(9831);
  const bytes = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < 65536; i++) {
    bytes[i * 4] = Math.floor(r() * 256);
    bytes[i * 4 + 2] = Math.floor(r() * 256);
    bytes[i * 4 + 3] = 255;
  }
  for (let i = 0; i < 65536; i++)
    bytes[4 * i + 1] = bytes[4 * (((Math.floor(i / 256) + 17) & 255) * 256 + ((i + 37) & 255))];
  const map = new T.DataTexture(bytes, 256, 256);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

export const shared = /*glsl*/ `
  uniform float t,storm,after,distanceRun;
  uniform vec3 sun;
  uniform sampler2D randomMap;
  float sq(float a){return a*a;}
  float noise(vec2 p){return texture2D(randomMap,p/256.).r;}
  float hash(vec2 p){
    vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  vec3 mistColor(vec3 ray){
    return mix(mix(vec3(.341,.443,.59)+vec3(.79,.367,.129)*pow(max(0.,dot(ray,sun)),5.),vec3(.331,.159,.441)+vec3(1.,.254,.13)*pow(max(0.,dot(ray,sun)),5.),after),
      vec3(.105,.174,.262),storm);
  }
  vec3 fog(vec3 col,vec3 p){
    vec3 d=p-cameraPosition;
    float dist=length(d);
    float amount=1.-exp(-dist*mix(.00192,.00383,storm)*(.68+.74*exp(-abs(p.y)*.056)));
    return mix(col,mistColor(normalize(d)),clamp(amount,0.,.997));
  }
`;

// Render the sky once to a floating-point panorama. The sun, atmospheric
// colour, specular disc and storm front remain dynamic in all three views.
const masses = /* glsl */ `
  uniform sampler2D randomMap;
  varying vec2 vUv;
  float n3(vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    vec2 h=i.xy+f.xy+vec2(37.,17.)*i.z;
    vec2 rg=texture2D(randomMap,(h+.5)/256.,-100.).rg;
    return mix(rg.x,rg.y,f.z);
  }
  float mass(vec3 p){
    float f=.52*n3(p);p=p*2.03+25.;
    f+=.255*n3(p);p=p*2.01-82.;
    f+=.135*n3(p);p=p*2.13+41.;
    f+=.065*n3(p);p=p*2.05-104.;
    f+=.033*n3(p);
    return f;
  }
  void main(){
    float a=(vUv.x-.5)*6.2831853;
    float e=vUv.y*1.570796;
    vec3 d=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));
    vec3 p=d*(2.5/(d.y+.081))+vec3(5.,-1.,13.);
    p.y*=2.6;
    float layer=mass(p*.45)+mass(p*1.54)*.27;
    float light=mass(p*.45+vec3(.12,.059,-.11))+.27*mass(p*1.54+.19);
    float c=mass(p*2.4+63.);
    float wisps=mass(p*vec3(.47,6.7,2.1)-120.);
    gl_FragColor=vec4(layer,light,c,wisps);
  }`;
const fullscreen = /* glsl */ `
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

export function atmosphere(renderer: T.WebGLRenderer, uniforms: Record<string, T.IUniform>) {
  const clouds = new T.WebGLRenderTarget(3072, 768, { depthBuffer: false });
  clouds.texture.wrapS = T.RepeatWrapping;
  clouds.texture.minFilter = T.LinearMipMapLinearFilter;
  clouds.texture.generateMipmaps = true;
  const bake = new T.ShaderMaterial({ vertexShader: fullscreen, fragmentShader: masses, uniforms });
  const quad = new FullScreenQuad(bake);
  renderer.setRenderTarget(clouds);
  quad.render(renderer);
  renderer.setRenderTarget(null);
  quad.dispose();
  bake.dispose();
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, clouds: { value: clouds.texture } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
    varying vec3 ray;
    void main(){
      ray=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
    }`,
    fragmentShader:
      shared +
      `
    varying vec3 ray;
    uniform sampler2D clouds;
    void main(){
      vec3 d=normalize(ray);
      float y=max(.001,d.y);
      vec2 uv=vec2(atan(d.x,-d.z)/6.2831853+.5+.00047*t,asin(y)/1.570796);
      vec4 field=texture2D(clouds,uv);
      float mu=max(0.,dot(sun,d));
      vec3 zenith=mix(vec3(.052,.185,.406),vec3(.061,.041,.199),after);
      vec3 gold=vec3(1.,.532-.33*after,.224+.19*after);
      vec3 horizon=mix(vec3(.67,.74,.925),vec3(1.7,.922,.47),pow(mu,3.8));
      horizon=mix(horizon,vec3(1.37,.29,.45),after);
      vec3 sky=mix(horizon,zenith,1.-exp(-y*3.47));
      sky+=gold*1.53*pow(mu,19.)+gold*2.33*pow(mu,180.);
      float light=clamp(.24+3.89*(field.x-field.y)+.94*(field.z-.46),0.,1.);
      float opacity=smoothstep(.528-storm*.132,.695-storm*.12,field.x+field.z*.043);
      vec3 shadow=mix(vec3(.128,.155,.237),vec3(.43,.279,.232),pow(mu,4.));
      vec3 cloud=mix(shadow,horizon*1.48+gold*pow(mu,12.)*1.45,light);
      sky=mix(sky,cloud,opacity*smoothstep(.006,.17,y));
      sky+=gold*.53*smoothstep(.56,.78,field.w);
      sky+=gold*(20.*pow(mu,2954.)+71.*smoothstep(.99985,.99991,mu))*(1.-opacity*.88);
      sky=mix(sky,vec3(.046,.089,.164)*(1.36-y)*(1.48-opacity)*(.7+field.w),storm);
      sky=mix(mistColor(d),sky,smoothstep(-.009,.088,d.y));
      gl_FragColor=vec4(sky,1.);
    }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 28), mat);
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  return { dome, clouds };
}

const composite = /*glsl*/ `
  varying vec2 vUv;
  uniform sampler2D sceneMap,fine,wide,flareMap;
  uniform vec2 screen,orb;
  uniform float boost,velocity,hit,t,storm,flare,menu;
  vec3 aces(vec3 x){
    return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
  }
  float hash21(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*.1031);
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  void main(){
    vec2 p=vUv-.5;
    float r=dot(p,p);
    float edge=smoothstep(.03,.46,r);
    vec2 uv=vUv;
    float amount=(velocity*.014+boost*.073)*edge;
    vec2 plane=vec2(p.x*screen.x/screen.y,p.y);
    // Rain on the lens refracts the scene briefly, then streams outward.
    vec2 cell=plane*vec2(46.,26.);
    cell.y+=t*2.;
    float rnd=hash21(floor(cell));
    vec2 lens=fract(cell)-.5;
    float rain=storm*smoothstep(.91,1.,rnd)*(1.-smoothstep(.03,.22,length(lens)));
    uv+=lens*rain*.104;
    vec3 col=texture2D(sceneMap,uv).rgb;
    if(amount>.0005){
      vec3 smear=col;
      for(int i=1;i<=5;i++)smear+=texture2D(sceneMap,uv-p*(float(i)*.2)*amount).rgb;
      col=mix(col,smear/6.,.73);
    }
    vec2 ca=p*edge*(.0011+boost*.004+hit*.008);
    col.r=mix(col.r,texture2D(sceneMap,uv+ca).r,.52);
    col.b=mix(col.b,texture2D(sceneMap,uv-ca).b,.52);
    col+=.111*texture2D(fine,vUv).rgb+.196*texture2D(wide,vUv).rgb;
    col+=texture2D(flareMap,vUv).rgb*.083;
    vec2 v=orb-.5;
    vec2 center=uv-orb;
    center.x*=screen.x/screen.y;
    float streak=exp(-abs(center.y)*187.-abs(center.x)*3.1);
    vec3 ghost=vec3(1.,.515,.163)*(streak*.32+exp(-length(center)*5.47)*.34);
    ghost+=vec3(.25,.68,.92)*.091*exp(-length(p+.56*v)*19.);
    ghost+=vec3(1.,.38,.115)*.07*exp(-length(p+.82*v)*10.);
    float visible=smoothstep(.33,1.34,texture2D(wide,clamp(orb,.002,.998)).r);
    col+=ghost*flare*(.127+.81*visible);
    col*=mix(vec3(1.016,1.,.998),vec3(.84,.99,1.22),boost*.9);
    col*=1.-edge*.35;
    col+=vec3(.96,.078,.018)*edge*hit;
    col=max(col,vec3(0.));
    col=aces(col*mix(.716,.943,storm));
    col=pow(col,vec3(.495));
    col=mix(vec3(dot(vec3(.2126,.7152,.0722),col)),col,1.125);
    col+=.017*(hash21(gl_FragCoord.xy+fract(t*12.))- .5);
    gl_FragColor=vec4(col,1.);
  }`;
export function finish(renderer: T.WebGLRenderer, uniforms: Record<string, T.IUniform>) {
  const sceneMap = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  const targets = Array.from(
    { length: 6 },
    () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }),
  );
  const fx = {
    ...uniforms,
    sceneMap: { value: sceneMap.texture },
    fine: { value: targets[1].texture },
    wide: { value: targets[3].texture },
    flareMap: { value: targets[5].texture },
  };
  const film = new T.ShaderMaterial({ uniforms: fx, vertexShader: fullscreen, fragmentShader: composite });
  const pass = new T.ShaderMaterial({
    uniforms: { map: { value: sceneMap.texture }, stepUv: { value: new T.Vector2() }, threshold: { value: 0 } },
    vertexShader: fullscreen,
    fragmentShader: `
    uniform sampler2D map;
    uniform vec2 stepUv;
    uniform float threshold;
    varying vec2 vUv;
    vec3 tap(float k){
      vec3 c=texture2D(map,vUv+k*stepUv).rgb;
      return clamp(c-vec3(threshold),vec3(0.),vec3(7.5));
    }
    void main(){
      vec3 color=.227*tap(0.)+.316*(tap(1.385)+tap(-1.385))+.0705*(tap(3.231)+tap(-3.231));
      gl_FragColor=vec4(color,1.);
    }`,
  });
  const quad = new FullScreenQuad(film);
  return {
    sceneMap,
    resize(w: number, h: number) {
      sceneMap.setSize(w, h);
      targets.forEach((v, i) => {
        const s = [3, 3, 7, 7, 9, 9][i];
        v.setSize(Math.ceil(w / s), Math.ceil(h / s));
      });
    },
    draw() {
      quad.material = pass;
      targets.forEach((rt, i) => {
        const src = i ? targets[i - 1] : sceneMap;
        pass.uniforms.map.value = src.texture;
        pass.uniforms.threshold.value = i === 0 ? 0.97 : 0;
        pass.uniforms.stepUv.value.set(
          i % 2 ? 0 : (i === 4 ? 4.8 : 1.04) / rt.width,
          i % 2 ? (i === 5 ? 0.32 : 1.04) / rt.height : 0,
        );
        renderer.setRenderTarget(rt);
        quad.render(renderer);
      });
      quad.material = film;
      renderer.setRenderTarget(null);
      quad.render(renderer);
    },
    dispose() {
      quad.dispose();
      film.dispose();
      pass.dispose();
      sceneMap.dispose();
      targets.forEach((rt) => rt.dispose());
    },
  };
}
