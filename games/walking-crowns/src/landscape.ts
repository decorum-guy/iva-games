import {
  CanvasTexture, Color, Group, Mesh, MeshPhongMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';
import { directions, flood, ford, gates, LINE, roadZ, WATER, windy, X, Z } from './valley';
import { pi, tau } from './atelier';
import { junctions } from './roads';
import { HZ, type Valley } from './model';

const width = 2*X+2, height = 2*Z+2;
export function die(seed: number) {
  let state = seed|0;
  return () => {
    state = Math.imul(1664525, state) + 1013904223 | 0;
    return (state>>>0)/4294967296;
  };
}

function cobbles(g:CanvasRenderingContext2D) {
  // A seamless block of chisel-cut flagstones, drawn once at world scale.
  // The golden kerb remains continuous where two roads meet.
  const tile=document.createElement('canvas'), roll=die(711);
  tile.width=312;
  tile.height=216;
  const p=tile.getContext('2d',{alpha:false})!;
  p.fillStyle='#dca16a';
  p.fillRect(0,0,tile.width,tile.height);
  const chalk=['#f5c990','#f6c78a','#efbb80','#f3c58b','#f4c38a','#f7ca90'];
  for(let j=0;j<8;j++){
    const offset=-Math.round(roll()*26);
    for(let i=0;i<8;i++){
      const left=offset+i*39,z=j*27,ink=chalk[Math.floor(roll()*chalk.length)];
      const size=roll()*2+1;
      const chip=roll();
      for(const x of left<0?[left,left+tile.width]:[left]){
        p.fillStyle='#b98155';
        p.beginPath();p.roundRect(x,z+1,38,26,size+1);p.fill();
        p.fillStyle='#ffe0a6';
        p.beginPath();p.roundRect(x,z,38,25,size);p.fill();
        p.fillStyle=ink;
        p.beginPath();p.roundRect(x+.6,z+1.6,37.41,23.61,size);p.fill();
        if(chip<.28){
          p.fillStyle='#cc905b57';
          p.beginPath();p.moveTo(x+31,z+25);p.lineTo(x+36,z+20);p.lineTo(x+38,z+22);p.lineTo(x+38,z+25);p.fill();
          p.fillStyle='#ffe9b970';
          p.beginPath();p.ellipse(x+10,z+7,4.6,1.3,-.13,0,tau);p.fill();
        }
      }
    }
  }
  const pattern=g.createPattern(tile,'repeat')!;
  pattern.setTransform(new DOMMatrix().rotate(-5).scale(1/32));
  return pattern;
}


function marquetry(g:CanvasRenderingContext2D) {
  g.save();
  // The gates share one limestone square. Two strips of parquet run
  // between the building plots, with cut corners for the brass pins.
  function lozenge(x:number,z:number,r:number,tone:string) {
    g.beginPath();g.moveTo(x-r,z);g.lineTo(x,z-r);g.lineTo(x+r,z);g.lineTo(x,z+r);
    g.closePath();g.fillStyle=tone;g.fill();
  }
  for(const s of [-1,1]){
    for (const x of [4*s,12.41*s]){
      g.fillStyle='#bc794d';g.fillRect(x-.267,-21.65,.534,9.78);
      g.fillStyle='#fff0bb';g.fillRect(x-.208,-21.65,.416,9.78);
      g.fillStyle='#7fa18b';g.fillRect(x-.134,-21.65,.268,9.78);
      for(let j=0;j<11;j++){
        const z=-21.45+j*.94;
        lozenge(x,z,.246,'#346d68');lozenge(x,z,.132,'#ffde72');
      }
    }
    for(const z of [-21.368,-11.868]) {
      for(const side of [-1,1]){
        const left=s*8+side*(z>-12?3.553:2.037),span=z>-12?1.208:4.137;
        g.fillStyle='#c38656';g.fillRect(left-span/2,z-.124,span,.248);
        g.fillStyle='#ffe598';g.fillRect(left-span/2,z-.064,span,.128);
      }
      for(const q of [-1,1]){
        const x=s*8+q*4;
        lozenge(x,z,.402,'#bc7946');lozenge(x,z,.325,'#ffe89a');
        lozenge(x,z,.215,'#408179');lozenge(x,z,.096,'#fef4bd');
      }
    }
  }
  g.translate(0,-16.88);
  const circle=(r:number,ink:string)=>{
    g.beginPath();g.arc(0,0,r,0,tau);g.fillStyle=ink;g.fill();
  };
  circle(3.043,'#c28756');circle(2.94,'#ffe9ae');circle(2.801,'#84a890');
  for(let i=0;i<32;i++){
    lozenge(0,2.594,.138,i%2?'#ffde88':'#fff0c1');
    g.rotate(tau/32);
  }
  circle(2.416,'#ffe998');circle(2.286,'#ce8645');circle(2.18,'#f4bb72');
  for(let i=0;i<12;i++){
    g.fillStyle='#ffda8c';g.beginPath();g.ellipse(0,1.56,.252,.476,0,0,tau);g.fill();
    g.rotate(tau/12);
  }
  circle(1.411,'#e6a759');circle(1.319,'#f9c978');
  g.beginPath();g.moveTo(-.816,.39);g.lineTo(-1,-.548);g.lineTo(-.404,-.187);
  g.lineTo(0,-.864);g.lineTo(.404,-.187);g.lineTo(1,-.548);
  g.lineTo(.816,.39);g.closePath();g.fillStyle='#ffefb8';g.fill();
  g.fillRect(-.815,.508,1.63,.18);
  g.restore();
}

function ground(layout: number, resolution: number) {
  // Gouache wash, hand-scored paving stones and tiny brass inlays. Texture
  // coordinates are world metres and line up with the slowed jam shallows.
  const roll=die(layout+273);
  const c=document.createElement('canvas');
  c.width=width*resolution;
  c.height=height*resolution;
  const g=c.getContext('2d',{alpha:false})!;
  g.scale(resolution,resolution);
  g.translate(width/2,height/2);
  g.fillStyle='#e7ae3c';
  g.fillRect(-width/2,-height/2,width,height);
  function ellipse(x:number,z:number,rx:number,rz:number,tint:string,rotation=0){
    g.beginPath();
    g.ellipse(x,z,rx,rz,rotation,0,tau);
    g.fillStyle=tint;
    g.fill();
  }
  for(let i=0;i<248;i++){
    const x=(roll()-.5)*width,z=(roll()-.5)*height;
    ellipse(x,z,2+roll()*7,2+roll()*6,['#f9982926','#fcff7528','#ffe9903c','#ffc74840'][i%4],roll()*pi);
  }
  const pasture=[
    ['#aaca40','#c3cb35','#a5b633','#b2bf43'],
    ['#8fcf51','#a4d456','#99bf4b','#8bc068'],
    ['#bfbe37','#d5ca43','#babc37','#d7ad35'],
  ][layout];
  for(const z of [-2.82,2.82,15.2,20.8,-33.5,34]){
    for (let x=-47;x<48;x+=.31+roll()*.64) {
      const curve=.54* Math.sin(x*.81)+.432* Math.sin(x*1.72);
      ellipse(x,z,1.31+roll(),1.96+curve,pasture[Math.floor(roll()*4)]);
      ellipse(x,z,.83+roll(),1.27+curve*.74,'#a7c944');
    }
  }
  for (let i=0;i<6800;i++){
    const x=(roll()-.5)*width,z=(roll()-.5)*height;
    const c=['#fff5b47a','#d26d242b','#ffe87c88','#ed9c2955'][i%4];
    const h=.08+roll()*.141;
    ellipse(x,z,.122,.043,c,-.19);
    if(i%3===0) {
      ellipse(x-.074,z-.07,.031,h,c,-.44);
      ellipse(x+.073,z-.071,.036,h*.81,c,.54);
    }
  }

  type Trace = (g:CanvasRenderingContext2D)=>void;
  const paths: {draw:Trace; span:number; lane:boolean}[]=[];
  const path = (span:number,draw:Trace,lane=false) => paths.push({span,draw,lane});
  const f=ford(layout);
  for (const sign of [-1,1]) {
    const x=f*sign;
    path(3.8,g=>{g.moveTo(x,29);g.lineTo(x,-9);g.bezierCurveTo(x,-15,x+5*sign,-26,sign*9,-28);});
  }
  junctions(layout,path);
  path(3.21,g=>{
    g.moveTo(-44,roadZ(-44));
    for(let i=-43;i<=44;i++)g.lineTo(i,roadZ(i));
  });
  path(3.5,g=>{g.moveTo(-42,-9);g.bezierCurveTo(-31,-5,-26,-9,-18,-7);
    g.bezierCurveTo(-10,-5.41,10,-5.41,18,-7);g.bezierCurveTo(26,-9,32,-5,42,-9);});
  path(2.6,g=>{g.moveTo(-42,-25);g.bezierCurveTo(-33,-21,-17,-30,-7,-29);
    g.bezierCurveTo(14,-28,29,-26,41,-21);});
  path(2.5,g=>{g.moveTo(-40,31);g.bezierCurveTo(-29,27,-24,31,-16,28);
    g.bezierCurveTo(-7,24,3,33,15,29);g.bezierCurveTo(27,25,32,31,42,29);});
  g.lineJoin='round';
  g.lineCap='round';
  // Smaller orchard lanes are bare earth. Only the raised cobbles
  // stay dry. Keep this legible before the second festival's warning.
  for(const {span,draw,lane} of paths) if(lane){
    g.beginPath();draw(g);
    g.strokeStyle='#c7773670';g.lineWidth=span+.17;g.stroke();
    g.strokeStyle='#eda54b';g.lineWidth=span;g.stroke();
    g.strokeStyle='#f8c46b';g.lineWidth=span-.28;g.stroke();
    g.strokeStyle='#e49b3f';g.lineWidth=span-.66;g.stroke();
    g.strokeStyle='#f5b24e';g.lineWidth=span-.93;g.stroke();
  }
  for(const [delta,c] of [[.82,'#a2522e2f'],[.50,'#b46c3c'],[.38,'#ffde6e'],[.21,'#c88045'],[.03,'#f5cd91']] as const){
    for(const {span,draw,lane} of paths) {
      if(lane)continue;
      g.strokeStyle=c;
      g.beginPath();draw(g);
      g.lineWidth=span+delta;
      g.stroke();
    }
  }
  const bricks=cobbles(g);
  for (const {span,draw,lane} of paths) {
    if(lane)continue;
    g.save();
    g.beginPath();draw(g);
    g.globalAlpha=.77;
    g.strokeStyle=bricks;g.lineWidth=span+.035;
    g.stroke();
    g.restore();
  }
  for(const s of [-1,1]) {
    const x=gates[s===-1?0:1];
    g.fillStyle='#ffe2a6';
    g.fillRect(x-2.61,LINE,5.22,3.8);
    for(let j=0;j<4;j++) {
      for(let i=0;i<5;i++){
        g.fillStyle=['#ffd694','#f9c780','#ffdda3','#ffda98'][(i+j*3)%4];
        g.beginPath();g.roundRect(x-2.53+i*1.017,LINE+.087+j*.901,.944,.84,.098);g.fill();
      }
    }
  }
  for(let i=0;i<5142;i++) {
    const x=(roll()-.5)*width,z=(roll()-.5)*height;
    ellipse(x,z,.023+roll()*.082,.025,roll()>.5?'#fffad470':'#ac4e2626');
  }
  // The plaza is a single floor of pale limestone, bordered by a blue and gold frieze.
  g.fillStyle='#d5a47a';g.fillRect(-14,-23,28,13);
  for(let i=0;i<20;i++)for(let j=0;j<10;j++){
    g.fillStyle=['#ffdfbf','#ffdeb1','#f9cf9e','#f7cb99'][Math.floor(roll()*4)];
    g.beginPath();g.roundRect(-14+.038+i*1.4,-23+.028+j*1.3,1.332,1.238,.09);g.fill();
  }
  marquetry(g);
  for (const x of gates.slice(0,2)) {
    g.fillStyle='#bd6138'; g.fillRect(x-2.38,-12.554,4.76,.187);
    g.fillStyle='#fcba44'; g.fillRect(x-2.38,-12.48,4.76,.09);
    g.fillStyle='#fff0c8'; g.fillRect(x-2.554,LINE-.373,5.108,.533);
    ellipse(x,LINE+1.156,1.309,.962,'#fedb84');
    ellipse(x,LINE+1.171,1.189,.859,'#ffefa9');
    ellipse(x,LINE+1.171,1.112,.811,'#fbd185');
    g.fillStyle='#fff2cd';g.beginPath();g.moveTo(x-.62,LINE+1.523);g.lineTo(x-.68,LINE+.96);
    g.lineTo(x-.292,LINE+1.204);g.lineTo(x,LINE+.72);g.lineTo(x+.292,LINE+1.204);
    g.lineTo(x+.68,LINE+.96);g.lineTo(x+.62,LINE+1.523);g.closePath();g.fill();
  }
  const map=new CanvasTexture(c);
  map.colorSpace=SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

type Uniform = {value:number};

function glaze(mat:MeshPhongMaterial,layout:number,time:Uniform,jam:Uniform,wind:Uniform,night:Uniform) {
  mat.customProgramCacheKey=()=> 'marzipan-'+layout;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.seasonTime=time;
    shader.uniforms.berry=jam;
    shader.uniforms.breeze=wind;
    shader.uniforms.moonlight=night;
    shader.vertexShader='varying vec2 tile;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n tile=(modelMatrix*vec4(position,1.)).xz;');
    shader.fragmentShader='varying vec2 tile; uniform float seasonTime,berry,breeze,moonlight;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `
      #include <color_fragment>
      // Paving, wind lanes and jam use the same metre boundaries as terrain().
      float clock=seasonTime;
      vec2 p=tile;
      float grazing = sin(p.x*.61+sin(p.y*.82))*.57 +
                      sin(p.y*1.013-p.x*.27+cos(p.y*.63+clock*.48)*.3)*.26;
      diffuseColor.rgb*=1.0+grazing*.032;
      if (berry>0.0 && abs(p.x)>21.4) {
        vec2 jar=vec2(abs(p.x)-30.,p.y-8.5);
        float radius=length(jar);
        float dy=abs(p.y-(10.+sin(p.x*.21)*1.25))-1.6;
        float dx=abs(abs(p.x)-${ford(layout).toFixed(1)})-1.9;
        float edge=min(min(dy,dx),8.5-radius);
        vec2 fruit=p+vec2(.31*sin(p.y*1.88+clock*.421), .57*sin(p.x*1.33+clock*.59));
        float gloss=sin(fruit.x*4.1-clock*1.17+cos(fruit.y*5.31))*.37 + sin(fruit.y*4.65+clock*1.2)*.35;
        float s=sin(radius*4.41-clock*3.4+gloss);
        float wave=smoothstep(.71,.95,s);
        float line=1.-smoothstep(.067,.20,abs(edge-.11));
        float skin=smoothstep(.0,.08,edge);
        float fill=smoothstep(.15,.16,berry);
        float shimmer=.5+.5*sin(p.y*1.17+cos(p.x*1.5+clock*.62)+clock*.9);
        float fade=smoothstep(.0,.49,edge+.07*gloss);
        vec3 pulp=mix(vec3(.81,.106,.112),vec3(.536,.028,.096),fade*(.76+gloss*.215));
        pulp+=vec3(.224,.083,.05)*shimmer;
        float pearl=sin(dot(fruit,vec2(4.3,.582))+.62*clock)*cos(fruit.y*4.631+gloss);
        float ripple=smoothstep(.53,.87,gloss+.19*s)*.48+smoothstep(.897,.992,pearl)*.282;
        vec3 syrup=mix(pulp,vec3(1.,.616,.548),ripple+.54*line);
        vec3 warn=mix(diffuseColor.rgb,vec3(.99,.201,.19),.25+.46*wave+.19*line);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(warn,syrup,fill),skin);
      }
      if(breeze!=0. && abs(p.x)<42.0) {
        float lane=abs(abs(p.y)-8.);
        float d=1.0-smoothstep(1.71,1.90,lane);
        float windSign=-sign(p.y)*sign(breeze);
        float blowing=step(.99,abs(breeze));
        float k=mod(windSign*p.x-clock*5.26+lane*1.15,5.25);
        float speedLight=blowing*smoothstep(4.6,5.21,k);
        float border=1.0-smoothstep(.013,.066,abs(lane-1.83));
        float chevron=1.0-smoothstep(.032,.122,abs(mod(windSign*p.x+lane*1.16+3.,4.8)-2.4));
        vec3 laneColor=mix(vec3(.274,.568,.418),vec3(.14,.41,.553),moonlight);
        vec3 windColor=mix(diffuseColor.rgb,laneColor,.35+moonlight*.18);
        windColor+=vec3(.24,.241,.15)*(speedLight+.38*border+.76*chevron);
        diffuseColor.rgb=mix(diffuseColor.rgb,windColor,d*abs(breeze));
      }
      if(moonlight>0.) {
        vec3 blue=mix(vec3(.28,.432,.72),vec3(.142,.31,.52),sin(p.x*.13+p.y*.47)*.34+.44);
        vec3 slate=diffuseColor.rgb*blue+vec3(.019,.046,.128);
        diffuseColor.rgb=mix(diffuseColor.rgb,slate,moonlight*.9);
      }
      `);
  };
}

function water(time: {value:number}, flow: number) {
  const mat = new MeshPhongMaterial({ color:0xffffff, specular:0x74edff, shininess:61 });
  mat.customProgramCacheKey=()=> 'capillary-' + flow;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=time;
    shader.vertexShader = 'varying vec2 stream;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n stream=position.xy;');
    shader.fragmentShader='varying vec2 stream; uniform float clock;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `
      float t = clock * ${flow.toFixed(1)};
      vec2 p = stream;
      float ripple = sin(p.x*3.1+t*1.98+sin(7.21*p.y))*0.048+cos(p.x*1.36-p.y*1.18+t*1.1)*0.103;
      float shore = abs(p.y+ripple);
      float shallows = smoothstep(.33,2.77,shore);
      vec3 deep = vec3(.005,.281,.456);
      vec3 hue = mix(deep,vec3(.039,.677,.597),shallows);
      vec2 wave = vec2(p.x*.62+t*.71,p.y*3.4+ripple*1.56);
      float grain = cos(wave.x*3.0+sin(wave.y+t*.595))*sin(wave.y*2.6);
      float light = smoothstep(.47,.975,grain);
      hue += vec3(.016,.039,.037)*light;
      vec2 q = vec2(p.x*.84+t*.4, p.y*1.55-t*.12);
      q+=vec2(.245*sin(q.y*3.83+t*1.27), .481*sin(q.x*1.89+q.y*2.03));
      float a=sin(q.x*3.534)+sin(q.y*3.713+sin(q.x+t*.674)*1.46);
      float b=cos(q.y*3.721-t*.643)+sin(q.x*4.129-q.y*2.946);
      float strands=1.0-smoothstep(.03,.24,abs(a+.763*b));
      float dapple = smoothstep(-1.1,1.67,sin(q.x+t)+cos(q.y-t*.81));
      hue += vec3(.103,.227,.189)*(strands*.531+.314)*(dapple*.866+.133);
      float foam = smoothstep(2.42,2.49,shore)+smoothstep(.885,.999,grain)*.13*dapple;
      float lip = 1.0-smoothstep(.03,.078,abs(shore-2.27));
      hue = mix(hue,vec3(.714,.997,.898),clamp(foam*.79+lip*.327,0.,1.));
      hue *= .94+.069*sin(p.x*1.4+p.y*3.16+t);
      diffuseColor.rgb=hue;
      `);
  };
  return mat;
}

export class Ground {
  readonly group=new Group();
  readonly time={value:0};
  private jam={value:0};
  private wind={value:0};
  private night={value:0};

  update(w:Valley,at:number,reduced:boolean) {
    this.time.value=reduced?0:at/HZ;
    this.jam.value=w.round!==2?0:flood(w)?1:.1;
    this.wind.value=w.round===3||w.round===4?directions(w)*(windy(w)?1:.49):0;
    this.night.value=w.round===4?1:0;
  }
  private floor: MeshPhongMaterial;
  private land:Mesh[]=[];
  private rivers:Mesh<PlaneGeometry,MeshPhongMaterial>[]=[];
  constructor(layout:number, resolution=29) {
    this.floor=new MeshPhongMaterial({map:ground(layout,resolution),specular:new Color(0x1d0f04),shininess:8});
    glaze(this.floor,layout,this.time,this.jam,this.wind,this.night);
    const ranges=[[-height/2,-WATER],[WATER,18-WATER],[18+WATER,height/2]];
    for (const [low,high] of ranges) {
      const strip=new PlaneGeometry(width,high-low);
      const uv=strip.attributes.uv;
      for(let j=0;j<uv.count;j++)uv.setY(j,(uv.getY(j)*(high-low)-high+height/2)/height);
      const slab=new Mesh(strip,this.floor);
      slab.rotation.x=-pi/2;
      slab.position.z=(low+high)*.5;
      slab.receiveShadow=true;
      this.group.add(slab);
      this.land.push(slab);
    }
    for (let j=0;j<2;j++) {
      const sheet=new Mesh(new PlaneGeometry(width,WATER*2+.3), water(this.time,j===0?-1:1));
      sheet.receiveShadow=true;
      sheet.rotation.x=-pi/2;
      sheet.position.set(0,-.572,j*18);
      this.group.add(sheet);
      this.rivers.push(sheet);
    }
  }
  dispose() {
    this.floor.map?.dispose();
    this.floor.dispose();
    this.land.forEach(m=>m.geometry.dispose());
    this.rivers.forEach(m=>{m.geometry.dispose();m.material.dispose();});
    this.group.clear();
  }
}
