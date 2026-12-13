import * as T from 'three';
import { course, GOAL, limit, REACH } from './core/river';
import type { Run, Signal } from './core/river';
import { foxHead, lantern, pendant, rippleScarf, scarf, skiff } from './ferry';
import { random, Sculpture, TAU } from './geometry';
import { beacon, crystals, shore, shrine } from './valley';
import * as shaders from './shaders';

function noiseTable() {
  const rand = random(13);
  const bytes = Uint8Array.from({ length: 256*256 }, () => Math.floor(rand()*256));
  const map = new T.DataTexture(bytes,256,256,T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipMapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

// Instanced soft billboards avoid a screen-sized bloom chain on mobile.
function radiance() {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  g.setIndex([0,1,2,2,1,3]);
  const data = new T.InstancedBufferAttribute(new Float32Array(1024*4),4);
  const tint = new T.InstancedBufferAttribute(new Float32Array(1024*4),4);
  g.setAttribute('center',data);
  g.setAttribute('tint',tint);
  const mat = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec4 center, tint;
      varying vec4 hue; varying vec2 uv0;
      void main(){
        hue=tint; uv0=position.xy;
        vec4 v=viewMatrix*vec4(center.xyz,1.);
        v.xy+=position.xy*center.w;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec4 hue; varying vec2 uv0;
      void main() {
        vec2 uv=abs(uv0);
        float d=dot(uv,uv);
        float a=exp(-5.*d)*.23+exp(-27.*d)*.44+exp(-155.*d)*.75;
        float star=exp(-30.*min(uv.x,uv.y)-4.*max(uv.x,uv.y));
        gl_FragColor=vec4(hue.rgb,(a+star*hue.a)*max(0.,1.-d));
      }`,
  });
  const mesh = new T.Mesh(g,mat);
  mesh.frustumCulled=false;
  let count=0;
  return {
    mesh,
    add(x:number,y:number,z:number,r:number,c:number,f:number,star=0){
      data.setXYZW(count,x,y,z,r);
      tint.setXYZW(count, (c>>16)/255*f, ((c>>8)&255)/255*f, (c&255)/255*f, star);
      count++;
    },
    finish(){ g.instanceCount=count; data.needsUpdate=tint.needsUpdate=true; count=0; },
  };
}

export function createScene(canvas:HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const reflection = new T.WebGLRenderTarget(1,1);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(54,1,.08,480);
  const reflected = camera.clone();
  const rand=random(84734);
  const table = noiseTable();
  const u = {
    grain:{value:table},mirror:{value:reflection.texture},resolution:{value:new T.Vector2()},
    season:{value:0},t:{value:0},travel:{value:0},moon:{value:new T.Vector2(.08,.2)},
    lamp:{value:new T.Vector3()},next:{value:new T.Vector3()},flash:{value:0},
    boat:{value:new T.Vector2()},path:{value:new Float32Array(16)},ring:{value:new T.Vector3(0,0,10)},
  };
  const shader=(fragmentShader:string, vertexShader=shaders.vertex) =>
    new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:u,side:T.DoubleSide});
  const solid=shader(shaders.solid,shaders.solidVertex);
  const mesh=(geometry:T.BufferGeometry, parent:T.Object3D=scene, material=solid)=>{
    const item=new T.Mesh(geometry,material);
    parent.add(item);
    return item;
  };
  const sky=mesh(new T.PlaneGeometry(2400,1600),scene,shader(shaders.sky));
  sky.position.z=-256;
  sky.renderOrder=1;
  const water=mesh(new T.PlaneGeometry(900,410),scene,shader(shaders.water));
  water.rotation.x=-Math.PI/2;
  water.position.z=-175;
  const ferry=mesh(skiff());
  const chime=mesh(pendant(),ferry);
  chime.position.set(1.08,1.58,-.49);
  const head=mesh(foxHead(),ferry);
  head.position.set(0,1.116,-.085);
  const silk=mesh(scarf(),ferry);
  silk.frustumCulled=false;
  const islands=Array.from({length:16},(_,i)=>mesh(shore(i)));
  const gates = [mesh(shrine(false)),mesh(shrine(true))];
  const lampGeo=beacon(), rockGeo=crystals();
  const marks = Array.from({length:14},()=>({fire:mesh(lampGeo),rock:mesh(rockGeo)}));
  const glow = radiance();
  scene.add(glow.mesh);
  const sparks = Array.from({length:345},()=>[rand()*28-14,rand()*8,rand()*62,rand(),rand()*TAU]);
  const paper = new Sculpture();
  lantern(paper,0,0,0,.62);
  const paperGeo = paper.geo();
  const floaters=Array.from({length:32},(_,i)=>({
    item:mesh(paperGeo), x:(i%2?-1:1)*(3.66+rand()*12), y:rand()*8+1.6, z:rand()*67, seed:rand(),
  }));
  const burst = Array.from({length:103},()=>[rand()*TAU,rand()*3+1,rand()*3,rand()]);
  let event:Signal | null=null, born=-10, start=0, center=0;
  let w=0,h=0,ratio=0, quality=1, elapsed=0, frameCount=0, previousTime=0;
  let menu=1, time=0, travel=0, lastTravel=-10, tail=0;
  const lamp = new T.Vector3(0,-.54,0);
  let swing=0, angular=0, lastTurn=0;
  const attach = new T.Vector3();
  const isSmall=()=>camera.aspect<1.04;
  const viewScale=()=>T.MathUtils.clamp((1.1-camera.aspect)*1.6,0,1);
  const smooth=(x:number)=>x*x*(3-2*x);
  function resize(){
    w=canvas.clientWidth || 1;
    h=canvas.clientHeight || 1;
    ratio=devicePixelRatio;
    const px=Math.min(ratio,Math.sqrt(2950000/(w*h)))*quality;
    const width=Math.round(w*px),height=Math.round(h*px);
    renderer.setSize(width,height,false);
    u.resolution.value.set(width,height);
    reflection.setSize(Math.round(width*.48),Math.round(height*.48));
    camera.aspect=w/h;
  }
  resize();
  function signal(s:Signal,r:Run) {
    if(s==='miss') return;
    event=s;
    born=time;
    start=r.stage*REACH+r.distance;
    center=r.x;
    if (s==='fire') {
      // Draw the light from the actual buoy, even on a grazing collection.
      const collected=course[r.stage].filter(b=>b.kind==='fire' && b.at<=r.distance).at(-1);
      if (collected) {
        start=r.stage*REACH+collected.at;
        center=collected.x;
      }
    }
  }
  function frame(dt:number,r:Run,home:boolean,playing:boolean,ending:boolean){
    if(w!==canvas.clientWidth||h!==canvas.clientHeight||ratio!==devicePixelRatio) resize();
    const now=performance.now();
    const gap=now-previousTime;
    previousTime=now;
    if(gap>0 && gap<140 && playing) {
      elapsed+=gap; frameCount++;
      if(frameCount===55){
        if(elapsed/frameCount>30 && quality>.68){ quality-=.12; resize(); }
        elapsed=frameCount=0;
      }
    }
    time+=dt;
    u.t.value=time;
    menu=T.MathUtils.damp(menu,home?1:0,4.6,dt);
    const blend=smooth(menu);
    const mobile=viewScale();
    const age=time-born;
    const final=ending?Math.min(age,2.4):0;
    const light=event==='fire'||event==='gate'||event==='win';
    u.flash.value=light?Math.exp(-age*3.1):0;
    const x=T.MathUtils.lerp(r.x,1.67*(1-mobile),blend);
    const turn=r.vx/8.5*(1-blend);
    const distance=r.stage*REACH+r.distance+final*4.74;
    travel=home?0:distance;
    u.travel.value=travel+(home?.24*time:0);
    u.season.value=T.MathUtils.smoothstep(travel,128,172)+T.MathUtils.smoothstep(travel,278,322);
    if(Math.abs(travel-lastTravel)>3) {
      u.path.value.fill(x); tail=0;
      swing=angular=0; lastTurn=turn;
      event=null;
    }
    tail+=Math.max(0,travel-lastTravel);
    if(tail>=1/3){
      u.path.value.copyWithin(1,0);
      tail%=1/3;
    }
    lastTravel=travel;
    u.path.value[0]=x;
    u.boat.value.x=x;
    camera.position.set(x*(.16+.63*mobile)+blend*(1-mobile)*.33,3.56+.86*mobile-blend*.95,7.15+1.17*mobile-blend*1.54);
    camera.fov=54+mobile*9-blend*2;
    camera.rotation.x=-.158+.061*blend-.014*mobile+.003*Math.sin(time*.74);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    u.moon.value.set(.063*(1-mobile)+blend*.119*(1-mobile),.211+blend*.038+.015*mobile);
    ferry.position.set(x,.023+.029*Math.sin(time*2.52),0);
    ferry.rotation.set(.021*Math.sin(time*1.78),-.33*turn-.54*blend*(1-mobile)+.029*Math.sin(time*.96),
      -.074*turn+.029*Math.sin(time*2.28)+(event==='rock'?.214*Math.exp(-age*4)*Math.sin(age*31):0));
    head.rotation.set(.061*Math.cos(time*1.54),-.55*turn+blend*(-1.42+.5*Math.sin(time*.78))-.21*Math.sin(time*1.29),.04*Math.sin(time*3.1));
    rippleScarf(silk.geometry.attributes.position.array as Float32Array,time,turn);
    silk.geometry.attributes.position.needsUpdate=true;
    // Impulse from *changes* in velocity. Moving at a constant speed does
    // not keep the lamp pinned to one side. Substeps keep it stable on resume.
    angular -= (turn-lastTurn)*2.65;
    lastTurn=turn;
    for(let remaining=Math.min(.12,dt);remaining>0;){
      const step=Math.min(remaining,1/120);
      remaining-=step;
      angular += (-58*Math.sin(swing+ferry.rotation.z)-4.5*angular)*step;
      swing=T.MathUtils.clamp(swing+angular*step,-.365,.52);
    }
    chime.rotation.set(.049*Math.cos(2.4*time)-.11*(1-blend),0,swing);
    chime.localToWorld(attach.copy(lamp));
    u.lamp.value.copy(attach);
    const caught=event==='fire'&&!home;
    u.ring.value.set(center,travel-start,caught?age:10);
    const pulse=caught?Math.exp(-Math.abs(age-.58)*8):0;
    glow.add(attach.x,attach.y,attach.z,1.32+pulse,0xff8423,1.36+pulse*1.6);
    if(caught && age<.87) for(let i=0;i<32;i++){
      const f=(age-i*.008)/.61;
      if(f<0||f>1) continue;
      const k=smooth(f), arc=Math.sin(f*Math.PI);
      const px=center+(attach.x-center)*k+arc*1.25;
      const py=1+(attach.y-1)*k+arc*1.32;
      const pz=(travel-start)*(1-k)+attach.z*k+arc*.67;
      glow.add(px,py,pz,i===0?.73:.29-i*.007,i%4?0xffbe38:0xfff8be,2.4-i*.058,i===0?.5:0);
    }
    // Stagger the two banks so their torches never form a second collecting lane.
    for(const [i,island] of islands.entries()){
      const z=8-((i*5.8+11.5-travel+464)%92.8);
      island.position.z=z;
      const x=i%2===0?-6.28:6.28;
      if(z>-64 && z<4) glow.add(x,1.45,z+.3,2.45,0xff7623,1.4);
    }
    const gateZ=home?-24:travel-REACH*(r.stage+1)+(event==='gate'&&age<1.2?REACH:0);
    const active=home||r.fires>=GOAL||gateZ>=0;
    for(const [i,g] of gates.entries()){
      g.visible=gateZ>-86 && gateZ<6 && i===Number(active);
      g.position.z=gateZ;
    }
    if(gateZ>-86 && gateZ<6) {
      for(const sign of [-1,1]){
        glow.add(sign*4.85,3.34,gateZ+.35,3.65,0xff842c,active?1.87:.5);
        if(active) glow.add(sign*5.8,1.2,gateZ+.24,3.8,0xff5021,1.5);
      }
      glow.add(0,5.4,gateZ+.51,2.8,0xffb53b,active?1.4:.24,1);
    }
    let count=0;
    u.next.value.set(-90,1,-90);
    for(const m of marks) m.fire.visible=m.rock.visible=false;
    if(!home) for(const [stage,part] of course.entries()) for(const mark of part) {
      const z=travel-stage*REACH-mark.at;
      if(z>0 || z< -64 || stage!==r.stage) continue;
      const {x,kind}=mark;
      const item=marks[count++][kind];
      item.visible=true;
      item.position.set(x,kind==='fire'?.021+.047*Math.sin(3*time+z*.13):0,z);
      item.rotation.y=kind==='fire'?time*.54:0;
      if(kind==='fire'){
        if(u.next.value.x===-90) u.next.value.set(x,1,z);
        glow.add(x,1,z+.41,2.71,0xff8420,1.95,.32);
        glow.add(x,.12,z+.14,1.67,0xffb524,1.34);
        for(let i=0;i<8;i++){
          const a=i*2.4+time*1.72;
          glow.add(x+Math.cos(a)*.59,.18+(i*.27+time*.65)%1.49,z+.68*Math.sin(a),.127,0xffed96,1.8,1);
        }
      } else {
        glow.add(x,.42,z+.3,1.98,0xff18b0,.83);
      }
    }
    for(const f of floaters){
      const z=2-((f.z-travel+536)%67);
      const fx=f.x+.37*Math.sin(time*.46+f.seed*10);
      const fy=1.18+(f.y+time*(.17+.16*f.seed))%11.2;
      f.item.position.set(fx,fy,z);
      f.item.rotation.z=.14*Math.sin(time*1.34+f.seed*34);
      glow.add(fx,fy,z+.26,1.72,0xff6419,1.17);
    }
    for(const [sx,sy,sz,k,a] of sparks) {
      const z=4-((sz-travel+496)%62);
      const y=.04+(sy*.21+time*.073*k)%1.9+(k>.72?sy*.8:0);
      glow.add(sx+Math.sin(a+time*.52),y,z,.065+.12*k,k>.56?0xffcc66:0x5afffa,1.04+.85*Math.sin(a+time*2.12),1);
    }
    if(age<2.6 && event!=='short') for(const [a,s,v,k] of burst) {
      const large = event==='gate'||event==='win';
      const reach=(large?4:.5)+s*age;
      const y=.18+(large?3:1.55)*v*age-1.6*age*age;
      if(y>0) glow.add(center+reach*Math.cos(a),y,travel-start+reach*Math.sin(a),
        .071+.23*k,light?(k>.51?0xffb932:0xfff9cd):0xff32da,2.4*(1-age/2.6),1);
    }
    glow.finish();
    reflected.copy(camera);
    reflected.position.y=-camera.position.y;
    reflected.rotation.x=-camera.rotation.x;
    reflected.updateMatrixWorld();
    water.visible=false;
    renderer.setRenderTarget(reflection);
    renderer.render(scene,reflected);
    water.visible=true;
    renderer.setRenderTarget(null);
    renderer.render(scene,camera);
  }
  function steer(px:number,py:number){
    const rect=canvas.getBoundingClientRect();
    const ndc = new T.Vector2((px-rect.left)/rect.width*2-1,1-(py-rect.top)/rect.height*2);
    const guide=u.next.value.clone().project(camera);
    if(Math.abs(guide.x-ndc.x)<(isSmall()?.18:.085) && Math.abs(guide.y-ndc.y)<.28) return u.next.value.x;
    return limit(ndc.x*5.05);
  }
  return {frame,signal,steer,dispose(){
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh) { obj.geometry.dispose();obj.material.dispose(); }
    });
    table.dispose();
    reflection.dispose();
    renderer.dispose();
  }};
}
