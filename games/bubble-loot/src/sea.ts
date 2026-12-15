import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Group,
  Mesh, PlaneGeometry, Points, ShaderMaterial,
} from 'three';
import { HZ } from './contact';
import { dice, MOUTH, water, type Scene } from './resort';
import type { World } from './voyage';
import type { Glaze } from './glaze';
import type { Lens } from './camera';
import { Carving, tau } from './carving';

const vertex=/* glsl */`
varying vec3 world;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  world=p.xyz;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const rays=/* glsl */`
uniform float uTime;
uniform sampler2D uLight;
varying vec3 world;
float shafts(vec2 p){
  float x=p.x-.33*p.y;
  float t=.055*uTime;
  x+=.24*sin(x*.93+t)+.081*sin(2.2*x+t*2.)+.07*sin(p.y*.93+t*2.7);
  float q=.78*x;
  float cloud=.61+.3*sin(1.47*q-.41*t)+.18*cos(q*2.61-.75*t);
  float b=.49+.47*cos(q*3.37+t+1.26*sin(2.89*q+t*.62));
  float c=.51+.49*sin(q*13.15+.94*t+3.1*cos(2.2*q-.66*t));
  return max(0.,cloud*(.16+.62*b*b+.11*c+.10*pow(c,6.)));
}`;
const backdrop=/* glsl */`
${rays}
uniform float uDusk;
float puff(vec2 p,float r){
  return 1.-smoothstep(r-.052,r+.052,length(p));
}
float cloud(vec2 p){
  float c=max(puff(p,.64),puff(p-vec2(.73,.09),.5));
  c=max(c,puff(p-vec2(-.61,-.12),.41));
  return max(c,puff((p-vec2(.02,-.26))*vec2(.64,3.8),.94));
}
vec3 sunset(vec2 p,float glitter) {
  float y=p.y;
  float x=p.x;
  float day=smoothstep(.15,10.6,y);
  vec3 c=mix(vec3(1.,.317,.123),vec3(.052,.227,.585),day);
  c=mix(c,vec3(.624,.205,.41),.47*smoothstep(.23,.44,day));
  vec2 disk=vec2(x+.36,y-1.11);
  float sun=length(disk);
  c+=vec3(1.71,.791,.115)*exp(-sun*.602);
  float drift=.117*uTime;
  vec2 sky=vec2(mod(x-drift+12.5,26.)-13.,y);
  float vapour=max(cloud((sky-vec2(-6.3,4.492))*vec2(.427,.807)),
                    cloud((sky-vec2(4.319,7.53))*vec2(.329,.641)));
  vapour=max(vapour,cloud((sky-vec2(10.576,3.23))*vec2(.678,1.51)));
  c=mix(c,vec3(1.,.532,.393),vapour*.73);
  c+=vec3(1.9,.86,.27)*puff(disk,.958);
  float far=.921+.36*cos(x*1.487)+.27*sin(x*2.35);
  float pier=smoothstep(3.,8.,abs(x))*far;
  float house=floor(x*2.84);
  float roofs=.44+.836*pow(.5+.5*sin(house*31.7),2.)+.213*sin(house*3.1);
  float resort=max(pier,.174+roofs*smoothstep(4.,8.,abs(x)));
  c=mix(c,vec3(.326,.139,.256),.87*(1.-smoothstep(resort-.018,resort+.013,y)));
  vec3 shore=mix(vec3(.067,.27,.39),vec3(.55,.475,.638),glitter);
  shore+=vec3(.925,.412,.12)*(1.-smoothstep(.2,2.1,abs(x+.36)+glitter*.38));
  return mix(shore,c,smoothstep(.338,.405,y));
}
void main() {
  vec2 p=world.xy;
  float level=smoothstep(-13.,11.7,p.y);
  vec3 water=mix(vec3(.001,.009,.038),vec3(.001,.206,.233),level*level);
  float halo=exp(-length((p-vec2(1.,6.))*vec2(.147,.115)));
  water+=vec3(.003,.18,.192)*halo;
  float col=shafts(p*.5);
  water+=vec3(.083,.218,.173)*level*col;
  water*=1.-.49*smoothstep(5.,17.,abs(p.x));
  water+=.006*texture2D(uLight,p*.072+vec2(.02*uTime,0.)).r;
  vec3 ray=world-cameraPosition;
  vec2 lip=cameraPosition.xy+ray.xy*(-1.44-cameraPosition.z)/ray.z;
  float phase=uTime*.86;
  float x=lip.x;
  float line=lip.y-8.63+.037*sin(x*3.1+phase)+.022*cos(x*5.7-phase*1.41);
  vec3 sky=mix(vec3(1.,.74,.345),vec3(.115,.562,.875),smoothstep(.5,7.1,line));
  float ripple=texture2D(uLight,vec2(lip.x*.15+.018*uTime,lip.y*1.13)).r;
  float sun=length((lip-vec2(-4.,11.5))*vec2(.78,1.));
  sky+=vec3(1.47,.89,.34)*exp(-sun*.72);
  sky=mix(sky,vec3(1.5,1.2,.73),1.-smoothstep(.71,.75,sun));
  vec3 sea=mix(vec3(.02,.58,.68),vec3(.42,.85,.77),ripple);
  sky=mix(sea,sky,smoothstep(.35,.47,line));
  if(uDusk>.5){
    sky=sunset(vec2(x,line),ripple);
    vec3 surface=mix(vec3(.024,.088,.238),vec3(.071,.497,.647),exp(-abs(line)*.421));
    float gold=exp(-abs(x+.36)*.38+min(0.,line)*.78);
    surface+=gold*vec3(.941,.374,.11)*(.34+ripple*1.18);
    surface+=vec3(.018,.191,.262)*col;
    float boat=(1.-smoothstep(1.43,2.31,abs(abs(x)-3.83)+ripple*.33))*exp(-abs(line)*.953);
    surface*=1.-boat*.774;
    water=mix(water,surface,smoothstep(-14.,-1.,line));
  }
  water+=vec3(.0,.63,.54)*exp(-abs(line)*1.13);
  water=mix(water,sky,smoothstep(-.037,.018,line));
  water+=vec3(.7,.82,.66)*(1.-smoothstep(.021,.071,abs(line)));
  water+=vec3(.33,.56,.52)*ripple*exp(-abs(line)*1.71);
  gl_FragColor=vec4(water,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const sun=/* glsl */`
${rays}
void main(){
  float y=smoothstep(-13.,10.,world.y);
  float light=pow(shafts(world.xy*.64),1.4)*(.061+.21*y);
  float surface=1.-smoothstep(8.35,8.85,world.y);
  gl_FragColor=vec4(.64,.99,.9,light*surface);
}`;

const particleVertex=/* glsl */`
attribute vec4 mark;
uniform float uScale;
varying vec4 vMark;
void main(){
  vMark=mark;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  gl_PointSize=clamp(mark.x*uScale,1.3,96.);
}`;
const particleFragment=/* glsl */`
varying vec4 vMark;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r=length(p);
  float fade=(1.-smoothstep(.76,1.,r))*vMark.y;
  if(vMark.z>2.5) {
    gl_FragColor=vec4(mix(vec3(.16,.98,.92),vec3(1.,.71,.23),vMark.w),vMark.y*pow(max(0.,1.-r),2.6));
  } else if (vMark.z>1.5) {
    float rim=smoothstep(.55,.77,r);
    float spark=1.-smoothstep(.06,.42,length(p+vec2(.27,.39)));
    vec3 fill=mix(vec3(.055,.37,.49),vec3(.89,1.,.98),rim);
    gl_FragColor=vec4(mix(fill,vec3(1.),spark),vMark.y*(.54+.42*rim+.45*spark)*(1.-smoothstep(.8,1.,r)));
  } else if (vMark.z<.5) {
    gl_FragColor=vec4(.83,.99,.94,fade*(1.-r*.82));
  } else {
    float edge=smoothstep(.43,.89,r);
    float spark=1.-smoothstep(.12,.45,length(p+vec2(.29,.32)));
    float band=1.-smoothstep(.01,.14,abs(r-.67));
    vec3 col=mix(vec3(.31,.81,.94),vec3(.97,1.,.89),min(1.,spark+edge*.65));
    col=mix(col,vec3(1.,.79,.21)+spark*.51,vMark.w*.91);
    gl_FragColor=vec4(col,fade*min(1.,.09+spark+.61*edge+.41*band));
  }
}`;
const cap=2000;
const {sin,cos,abs,min}=Math;
const fract=(x:number)=>x-Math.floor(x);
const ease=(t:number)=>min(1,t*7,(1-t)*5);

/** Fine backscatter, current tracers and bubbles for actual events, in separate depth planes. */
export class Sea {
  readonly root=new Group();
  private back:Mesh<PlaneGeometry,ShaderMaterial>;
  private veil:Mesh<PlaneGeometry,ShaderMaterial>;
  private motes:Points<BufferGeometry,ShaderMaterial>;
  private coords=new BufferAttribute(new Float32Array(3*cap),3).setUsage(DynamicDrawUsage);
  private paints=new BufferAttribute(new Float32Array(4*cap),4).setUsage(DynamicDrawUsage);
  private count=0;
  private scale={value:100};
  private dusk={value:0};
  private shoal:Mesh[]=[];

  constructor(glaze:Glaze) {
    const uniforms={uTime:glaze.time,uLight:{value:glaze.light},uDusk:this.dusk};
    this.back=new Mesh(new PlaneGeometry(134,94),new ShaderMaterial({
      vertexShader:vertex,fragmentShader:backdrop,uniforms,side:DoubleSide,depthWrite:false,
    }));
    this.back.position.set(0,0,-28);this.back.renderOrder=-50;
    this.veil=new Mesh(new PlaneGeometry(85,68),new ShaderMaterial({
      vertexShader:vertex,fragmentShader:sun,uniforms,side:DoubleSide,transparent:true,
      blending:AdditiveBlending,depthWrite:false,forceSinglePass:true,
    }));
    this.veil.position.set(0,0,-1.47);this.veil.renderOrder=1;
    const geo=new BufferGeometry();
    geo.setAttribute('position',this.coords);
    geo.setAttribute('mark',this.paints);
    this.motes=new Points(geo,new ShaderMaterial({vertexShader:particleVertex,fragmentShader:particleFragment,
      uniforms:{uScale:this.scale},transparent:true,depthWrite:false}));
    this.motes.frustumCulled=false;this.motes.renderOrder=3;
    this.root.add(this.back,this.veil,this.motes);
    // Two distant schools pass across the flooded cutaway. They are much
    // darker and smaller than a trained puffer, and never enter its plane.
    const minnow=new Carving().ball('#0a5262',[0,0,0],[.281,.094,.069],undefined,9)
      .rod('#084754',[-.275,0,0],.011,.168,[0,0,-Math.PI/2],.126,3)
      .ball('#21606c',[-.047,.082,0],[.103,.052,.044],[0,0,-.52],7)
      .ball('#5aa897',[.16,.025,.048],.021,undefined,6).build(glaze.set);
    for(let i=0;i<16;i++){
      const m=minnow.clone();
      m.scale.setScalar(.59+.53*dice(170,i));
      this.shoal.push(m);this.root.add(m);
    }
  }

  private dot(x:number,y:number,z:number,r:number,alpha:number,air=0,gold=0) {
    if (this.count>=cap || (y>MOUTH+.26&&air!==3) || alpha<=0) return;
    this.coords.setXYZ(this.count,x,y,z);
    this.paints.setXYZW(this.count++,r,alpha,air,gold);
  }
  update(w:World,s:Scene,lens:Lens,dpr:number,t:number) {
    this.scale.value=dpr*lens.scale;
    this.dusk.value=Number(w.phase==='result');
    this.count=0;
    for(let i=0;i<this.shoal.length;i++){
      const m=this.shoal[i], side=i<9?(s.tide<0?-1:1):-1;
      const x=side*(fract(.43+t*.042+i*.017+dice(171,i)*.065)*24-12);
      const y=(i<9?-.06:-8.3)+dice(123,i)*1.57+.32*sin(t*.89+i*.31);
      m.position.set(x,y,-12.1-dice(257,i)*3.54);
      m.rotation.set(.16*sin(t*3+i),side===1?.37*sin(t*5.6+i):Math.PI+.37*sin(t*5.6+i),.19*cos(t*1.52+i));
    }
    for(let i=0;i<530;i++) {
      const q=dice(723,i), f=dice(231,i);
      const y=fract(dice(94,i)+t*(.004+f*.007))*31-21;
      if(abs(y-lens.y)>lens.span)continue;
      const x=q*27-13.5+sin(i+t*.57)*.22+s.tide*.38;
      this.dot(x,y,-1.84-f*6,.014+f*.032,.16+.36*dice(18,i)+.087*sin(i+t));
    }
    // A chain bends as it enters the same water used by the physics.
    // The pre-lift ribbon crosses the opera threshold even with the stop closed.
    if (w.phase==='dive') {
      if(!w.lesson){
        for(let i=-2;i<=2;i++){
          const x=i*3.69,y=s.floor+3.307;
          this.dot(x,y,-4.002,1.681,.64+.119*sin(i+t*2.7),3);
          for(let j=0;j<5;j++){
            const k=fract(dice(79+i,j)+t*.29);
            this.dot(x+.32*sin(k*2+j),y-1.54*k,-3.911,.043+.029*k,.34*ease(k),0);
          }
        }
      }
      if(w.leg===2) {
        for(const side of [-1,1])for(let i=0;i<5;i++){
          const x=side*6.27,y=6.01-i*4.17;
          this.dot(x,y,-3.39,1.8,.51+.06*sin(i+t*2.7),3,1);
          this.dot(x,y,-3.39,1.01,.36,3,1);
        }
      }
      for(const p of s.walls) if(p.style!=='floor'&&p.style!=='pier'&&p.style!=='plug'){
        this.dot(p.x,p.y,.954,.8,.29,3,p.style==='sill'?0:1);
      }
      for(const n of s.nets)for(const side of [-1,1])this.dot(n+side*1.6,MOUTH+.86,.57,1.33,.82,3,0);
      if (abs(s.tide)>.015) {
        const strength=Math.tanh(s.tide*6.79);
        for(let lane=0;lane<7;lane++) {
          const base=lane===0?0:(lane%2?1:-1)*Math.ceil(lane/2)*2.46;
          for(let i=0;i<18;i++) {
            const f=dice(lane+39,i), k=fract(t*.34+f*.037+i/18+lane*.16);
            const y=1.81+k*4.21;
            const x=base+strength*(k*k*5.14-1.11)+sin(k*5.7+t*.96+lane)*.058+(f-.5)*.14;
            this.dot(x,y,-.44-.31*f,.066+.103*f*f,ease(k)*(lane?.67:1),2);
            if(!(i%3))this.dot(x-.081*strength,y-.078,-.54,.037+.032*f,.876*ease(k),1);
          }
        }
      }
      if (!w.open && (!w.lesson||w.leg===2)) {
        for(let i=0;i<21;i++) {
          const k=fract(dice(1437,i)+t*.78), f=dice(318,i);
          this.dot((i%2?1:-1)*(.78+f*.68)+k*.08*sin(i*7),-.06+.89*k,.68,.028+.07*f,ease(k)*.57,1);
        }
      }
      for(const jet of s.streams){
        const {x,y,rx,ry,dx,dy}=jet;
        const horizontal=abs(dx)>abs(dy);
        const quiet=jet.style==='return';
        const passage=horizontal&&rx>4;
        const n=quiet?19:jet.style==='jet'||passage?70:48;
        // A wide pipe must not send its bubbles across the whole room as
        // quickly as a short one. For pulsing jets integrate the changing
        // speed, so a weakening updraft never makes the foam run backwards.
        const depth=horizontal?rx:ry;
        let travel=t*(horizontal?abs(dx):abs(dy));
        const elapsed=w.elapsed/HZ;
        if(jet.style==='cloth')travel=1.22*elapsed-.76/.82*Math.cos(elapsed*.82);
        if(jet.style==='wash'&&w.leg===1){
          const cycle=elapsed%56;
          travel=.84*elapsed+.45*s.sign*(cycle<28?cycle:56-cycle);
        }
        for(let i=0;i<n;i++) {
          const u=dice(194,i), v=dice(163,i), seed=dice(628,i);
          const k=fract(seed+travel*(.96+u*.44)/(depth*1.86));
          const cross=(v-.5)*1.62+.092*sin(seed*41+k*tau);
          const along=(k-.5)*1.86;
          const px=x+(horizontal?Math.sign(dx)*along:cross)*rx+(horizontal?0:dx*(k-.5));
          const py=y+(horizontal?cross:Math.sign(dy)*along)*ry+(horizontal?dy*(k-.5):0);
          const gold=jet.style==='memory'?1:0;
          this.dot(px,py,-.31-u, .033+.148*u*u, (quiet?.31:.91)*ease(k),1,gold);
          if(!quiet&&i%(passage?4:8)===0){
            // Short trails show the outgoing side at a glance. At an
            // intersection they follow the sum of the actual streams.
            const flow=water(s,px,py);
            const norm=Math.max(.63,Math.hypot(flow.x,flow.y));
            for(let j=1;j<=3;j++){
              const gap=(.104*j+.062)/norm;
              this.dot(px-flow.x*gap,py-flow.y*gap,-.32-u,.096-.015*j,(1-.2*j)*ease(k),1,gold);
            }
          }
        }
      }
      for(const d of w.crew) {
        for(let i=0;i<8;i++){
          const phase=dice(192,i+12*d.seat);
          const k=fract(t*.58+phase);
          const drift=water(s,d.x,d.y+k).x;
          this.dot(d.x-.25*d.face+.085*sin(phase*18+t*1.41)+k*(drift*.22-d.vx*.48),
            d.y+.18+k*(1.24-d.vy*.42),.48,.027+.045*dice(72,i),.54*ease(k),1);
        }
      }
      for(const e of w.cues) {
        const age=(w.tick-e.tick)/HZ;
        if(age<0||age>1.41)continue;
        const big=e.type==='catch'||e.type==='open', push=e.type==='stroke';
        if(!big&&!push&&!['hook','release','bump','note','refill','rescue'].includes(e.type))continue;
        const d=w.crew[e.seat];
        const n=big?43:push?20:12;
        for(let i=0;i<n;i++) {
          const seed=i+e.serial*43;
          const k=age/(.54+dice(317,seed)*.86);
          if(k>1)continue;
          const f=dice(203,seed), angle=tau*f, s=(1-(1-k)**3)*(big?1.63:push?.34:.53);
          const kick=(push&&d)?(.22+.89*k*f):0;
          const x=e.x+s*cos(angle)-kick*(d?.strokeX??0);
          const y=e.y+s*sin(angle)+.71*k*k-kick*(d?.strokeY??0);
          this.dot(x,y,1.12,.025+dice(512,seed)*(big?.14:.093),(1-k)*.9,1,e.type==='catch'?1:0);
        }
      }
    }
    this.motes.geometry.setDrawRange(0,this.count);
    this.coords.needsUpdate=this.paints.needsUpdate=true;
    this.motes.visible=this.count>0;
  }
  close(){
    this.shoal[0].geometry.dispose();
    for(const obj of [this.back,this.veil,this.motes]){obj.geometry.dispose();obj.material.dispose();}
  }
}
