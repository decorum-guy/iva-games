import {
  Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ShaderMaterial, Vector4,
} from 'three';
import type { Scene } from './resort';
import { span } from './contact';
import { paint } from './marks';

/** Light cast onto a tiled receiver by a moving sheet of rippled water.
 * Ray density (R) is useful on brass and sand. G and B are different scales
 * of the hand-painted dapple and grit. No remote texture or time-dependent RNG. */
function waterLight() {
  const N = 256, data = new Uint8Array(N*N*4);
  const hits = new Float32Array(N*N);
  const waves = [[1,2,2.1,7.4],[2,-1,0.4,11.3],[1,4,0.87,6.8],[-4,3,1.96,4.7],[5,1,1.2,3.8],[3,-7,4.2,2.8],[-6,-4,1.4,3.1],[9,4,1.9,1.6]];
  // Accumulate with a bilinear footprint. The torus makes the light wrap.
  const table = new Float32Array(N*4);
  for (let i=0;i<table.length;i++) table[i] = Math.sin(i*Math.PI*2/table.length);
  for (let y=0;y<N*3;y++) for (let x=0;x<N*3;x++) {
    let a=x/3, b=y/3;
    for (let i=0;i<waves.length;i++) {
      const w=waves[i];
      const p=table[Math.round(4*(w[0]*x+w[1]*y)/3+w[2]*156)&1023]*w[3];
      a+=w[0]*p*0.42; b+=w[1]*p*0.42;
    }
    const l=Math.floor(a), t=Math.floor(b);
    const fx=a-l, fy=b-t;
    hits[(l&255)+((t&255)<<8)]+=(1-fx)*(1-fy);
    hits[((l+1)&255)+((t&255)<<8)]+=fx*(1-fy);
    hits[(l&255)+(((t+1)&255)<<8)]+=(1-fx)*fy;
    hits[((l+1)&255)+(((t+1)&255)<<8)]+=fx*fy;
  }
  let seed=127;
  for (let i=0;i<N*N;i++) {
    seed=Math.imul(seed,1664525)+1013904223|0;
    data[i*4]=Math.min(255,Math.max(0,(hits[i]-5.5)*9.1));
    data[i*4+1]=(seed>>>24);
    data[i*4+2]=Math.round(127+51*Math.cos((i%N)*0.0245437*7)+51*Math.sin((i>>8)*0.0245437*6+Math.sin((i%N)*0.0245437*13)));
    data[i*4+3]=255;
  }
  const texture=new DataTexture(data,N,N);
  texture.wrapS=texture.wrapT=RepeatWrapping;
  texture.generateMipmaps=true;
  texture.magFilter=LinearFilter; texture.minFilter=LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}

const vertex = /* glsl */`
varying vec3 vPos, vNormalW, vEnamel, vLocal;
varying vec2 vFinish;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vPos=world.xyz; vLocal=position; vEnamel=color.rgb;
  vFinish=uv;
  vNormalW=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  gl_Position=projectionMatrix*viewMatrix*world;
}`;

const fragment = /* glsl */`
varying vec3 vPos, vNormalW, vEnamel, vLocal;
varying vec2 vFinish;
uniform sampler2D uLight;
uniform vec3 uStrap;
uniform float uTime, uDepth, uSet, uGlow, uExposure;
uniform vec4 uShade[8];
float sat(float x){return clamp(x,0.,1.);}
void main(){
  vec3 n=normalize(vNormalW), v=normalize(cameraPosition-vPos);
  vec3 r=reflect(-v,n);
  float rough=max(.08,abs(vFinish.x));
  float metal=max(0.,vFinish.y);
  float lit=max(0.,-vFinish.y);
  vec3 paint=vFinish.x<0.?mix(uStrap,vec3(1.,.90,.69),max(0.,(metal-.1)*.92)):vEnamel;
  float day=smoothstep(-14.,8.5,vPos.y);
  float edge=pow(1.-sat(dot(n,v)),2.55);
  vec2 pane=vPos.xy*.187+vPos.z*vec2(.075,.124);
  float t=uTime*.028;
  vec3 water=texture2D(uLight,pane+vec2(t,-t*.77)).rgb;
  float shimmer=texture2D(uLight,pane*.76+vec2(-.52*t,.43*t)+water.z*.032).r;
  float beam=pow(sat(.71*water.r+.77*shimmer),1.55);
  float cover=0.;
  for(int i=0;i<8;i++){
    vec4 s=uShade[i];
    float below=s.y-vPos.y;
    float side=abs(vPos.x-s.x-.28*below)-s.z;
    float spread=.06+.24*abs(below);
    float fall=(1.-smoothstep(-spread*.8,spread,side))*smoothstep(-.032,.28,below);
    cover=max(cover,fall*exp(-abs(below)*.51)*s.w);
  }
  cover*=1.-smoothstep(.2,1.56,vPos.z);
  vec2 uv0=vLocal.xy+vLocal.z*vec2(.352,.917);
  float fleck=texture2D(uLight,uv0*1.83).g-.5;
  float dapple=texture2D(uLight,uv0*.43+.34).g-.5;
  paint*=1.+(fleck*.19+dapple*.086)*(.2+rough);
  vec3 key=normalize(vec3(-.48,.78,.495));
  vec3 lamp=normalize(vec3(.82,.43,-.32));
  float sun=dot(n,key), back=dot(n,lamp), chin=dot(n,normalize(vec3(-.55,-.42,.51)));
  float wrap=smoothstep(-.36,1.,sun);
  float light=wrap*(.85+.22*day)*(1.-cover*.77);
  vec3 sky=mix(vec3(.117,.162,.22),vec3(.31,.53,.60),sat(n.y*.56+.41));
  sky+=vec3(.16,.103,.08)*sat(chin)*sat(-n.y+.2);
  vec3 diffusion=sky+light*vec3(1.,.855,.64);
  diffusion+=vec3(.27,.79,.78)*pow(sat(back+.06),2.6);
  diffusion+=vec3(.19,.62,.68)*beam*sat(n.y+.72)*(1.-cover);
  vec3 outColor=paint*diffusion;
  // Broad reflections in the dark glass, sharp window strips in brass.
  vec3 env=mix(vec3(.033,.066,.094),vec3(.49,.86,.92),smoothstep(.16-.5*rough,.44+.45*rough,r.y));
  env+=vec3(.68,.35,.095)*(1.-smoothstep(-.14,.08,r.y))*smoothstep(-.56,-.11,r.y);
  float arch=abs(r.y-.13*r.x-.37);
  env+=vec3(1.7,1.34,.73)*(1.-smoothstep(.012,.036+rough*.36,arch))*smoothstep(-.45,.35,r.z);
  env+=vec3(.39,.7,.69)*pow(sat(r.z),3.);
  vec3 spec=mix(vec3(.048),paint,metal);
  outColor=mix(outColor,outColor*.48+paint*env,metal);
  float star=pow(sat(dot(r,key)),mix(196.,9.,rough));
  float strip=pow(sat(dot(r,normalize(vec3(.67,.34,.65)))),mix(204.,8.,rough));
  outColor+=spec*(star*vec3(5.2,4.15,3.3)+strip*vec3(2.2,4.5,4.9))*(1.15-rough)*(1.-cover*.81);
  outColor+=env*(1.-metal)*(.012+.117*(1.-rough)*(1.-rough));
  outColor+=edge*(.23+.72*sat(back+.3)+.48*sat(n.y))*mix(vec3(.09,.65,.79),vec3(1.,.73,.27),sat(-n.x))*1.07;
  outColor=mix(outColor,paint*(1.3+uGlow*.49),sat(lit*1.48));
  // Three planes of water. The cast stays warm in front of cool scenery.
  float z=max(0.,-vPos.z-.58);
  float fog=(1.-exp(-z*.083))*uDepth;
  vec3 tint=mix(vec3(.001,.019,.049),vec3(.003,.096,.142),day);
  vec3 shade=mix(vec3(1.),vec3(.55,.41,.62)+vec3(.07,.12,.08)*day,uSet);
  float vignette=1.-uSet*(.3*smoothstep(3.,11.,abs(vPos.x))+.33*smoothstep(1.,11.,-vPos.y));
  float glass=.64+.36*sin(vPos.x*.72+vPos.y*.31+t*6.);
  outColor+=uSet*vec3(.04,.115,.126)*beam*glass;
  outColor=mix(outColor*shade*vignette,tint,fog);
  outColor*=vec3(1.-cover*.42,1.-cover*.36,1.-cover*.21);
  outColor+=uSet*day*glass*vec3(.006,.018,.02);
  outColor+=paint*lit*uSet*(.4+uGlow*.12);
  gl_FragColor=vec4(max(vec3(0.),outColor*uExposure),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Glaze {
  readonly light = waterLight();
  readonly time = { value:0 };
  readonly exposure = { value:1 };
  private shimmer = { value:0 };
  private shades=Array.from({length:8},()=>new Vector4());
  readonly porcelain: ShaderMaterial;
  readonly set: ShaderMaterial;
  readonly crew: ShaderMaterial[];
  constructor() {
    this.porcelain=this.make('#ffba33',false);
    this.set=this.make('#ffba33',true);
    this.crew=paint.map(c=>this.make(c,false));
  }
  private make(accent:string, set:boolean) {
    return new ShaderMaterial({
      vertexColors:true, vertexShader:vertex, fragmentShader:fragment,
      uniforms:{uLight:{value:this.light},uTime:this.time,uStrap:{value:new Color(accent)},
        uDepth:{value:set?1:0.54},uGlow:this.shimmer,uSet:{value:set?1:0},uExposure:this.exposure,
        uShade:{value:this.shades}},
    });
  }
  update(time:number, flash=0,scene?:Scene) {
    this.time.value=time; this.shimmer.value=flash;
    let k=0;
    if(scene)for(const p of scene.walls) {
      if(p.style==='floor'||p.style==='pier'||p.style==='wheel'||k>=8)continue;
      this.shades[k++].set(p.x,p.y-span(p,0,1),span(p,1,0),1);
    }
    for(;k<8;k++)this.shades[k].set(0,0,0,0);
  }
  close() {
    this.light.dispose();
    for (const mat of [this.porcelain,this.set,...this.crew]) mat.dispose();
  }
}
