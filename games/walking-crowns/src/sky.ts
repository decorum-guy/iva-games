import {
  AdditiveBlending, CanvasTexture, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, RepeatWrapping, ShaderMaterial, SRGBColorSpace, SphereGeometry, Vector3,
} from 'three';
import { type Atelier, type Batches, pi, pivot } from './atelier';
import type { InView } from './folk';
import { point } from './geometry';

/** The shoal is above the play camera. Its soft projection is built from
 * a carp's plan view. Tail, fins and hanging pennants bend into the wind. */
function silhouette() {
  const shape=document.createElement('canvas');
  shape.width=640;
  shape.height=340;
  const g=shape.getContext('2d')!;
  g.translate(320,170);
  g.fillStyle='#fff';
  g.beginPath();
  g.moveTo(291,0);
  g.bezierCurveTo(271,-99,91,-118,7,-90);
  g.bezierCurveTo(-88,-56,-132,-16,-193,-15);
  g.quadraticCurveTo(-265,-111,-302,-90);
  g.quadraticCurveTo(-264,-44,-264,0);
  g.quadraticCurveTo(-264,44,-302,90);
  g.quadraticCurveTo(-265,111,-193,15);
  g.bezierCurveTo(-132,16,-88,56,7,90);
  g.bezierCurveTo(91,118,271,99,291,0);
  g.fill();
  for(const sign of [-1,1]){
    g.save();g.scale(1,sign);
    g.beginPath();
    g.moveTo(112,67);
    g.quadraticCurveTo(31,173,-63,150);
    g.bezierCurveTo(-16,134,-24,87,38,53);
    g.fill();
    g.beginPath();
    g.moveTo(-44,51);g.quadraticCurveTo(-91,103,-145,88);
    g.quadraticCurveTo(-121,44,-80,30);g.fill();
    g.lineWidth=7;g.strokeStyle='white';
    g.beginPath();g.moveTo(257,45);
    g.bezierCurveTo(274,78,246,116,194,127);g.stroke();
    g.restore();
  }
  g.globalCompositeOperation='destination-out';
  g.lineWidth=8;
  g.strokeStyle='#fff9';
  for(let i=0;i<5;i++){
    const x=139-i*43;
    const h=78-i*7;
    g.beginPath();g.moveTo(x,h);
    g.quadraticCurveTo(x-58,0,x,-h);g.stroke();
  }
  const blurred=document.createElement('canvas');
  blurred.width=640;blurred.height=340;
  const mask=blurred.getContext('2d')!;
  mask.filter='blur(5px)';
  mask.drawImage(shape,0,0);
  return new CanvasTexture(blurred);
}

// Two cloud banks sit at different depths below the wooden shores. The
// distant air is anchored in world space, including during the bridge tour.
class Air {
  private night={value:0};
  private seconds={value:0};
  constructor(kit:Atelier) {
    const uniforms={dusk:this.night,seconds:this.seconds};
    kit.add('distance',new PlaneGeometry(1,1).rotateX(-pi/2),new ShaderMaterial({
      uniforms,
      vertexShader:`
        varying vec2 floorXZ;
        varying float rise;
        void main(){
          vec4 p=instanceMatrix*vec4(position,1.);
          floorXZ=p.xz;
          gl_Position=projectionMatrix*modelViewMatrix*p;
          rise=gl_Position.y;
        }
      `,
      fragmentShader:`
        varying vec2 floorXZ;
        varying float rise;
        uniform float dusk,seconds;
        float scatter(vec2 p){
          vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
          q+=dot(q,q.yzx+19.19);
          return fract((q.x+q.y)*q.z);
        }
        void main(){
          vec2 p=floorXZ;
          float band=p.y*.36+sin(p.x*.31+seconds*.036)*.82;
          float veil=.5+.24*sin(band)+.13*sin(band*1.433+1.6)+.14*sin(p.x*.257);
          float zenith=smoothstep(-10.,28.,rise);
          vec3 noon=mix(vec3(.35,.764,.987),vec3(.061,.423,.765),zenith);
          vec3 midnight=mix(vec3(.071,.087,.297),vec3(.01,.021,.106),zenith);
          noon+=vec3(.138,.084,.013)*veil;
          midnight+=vec3(.062,.029,.153)*veil;
          vec2 lattice=p*vec2(.273,.426)+vec2(.21*sin(.35*p.y),.089*p.x);
          vec2 cell=floor(lattice);
          float seed=scatter(cell);
          vec2 star=abs(fract(lattice)-.17-.66*vec2(seed,scatter(cell+3.1)));
          float radius=length(star);
          float flicker=.8+.2*sin(seconds*1.45+seed*57.);
          float ray=min(max(star.x*.267,star.y),max(star.x,star.y*.216));
          float glint=(1.-smoothstep(.0,.017+.009*seed,radius))*.74;
          glint+=exp(-radius*radius*237.)*.092;
          if(seed>.66)glint+=.39*(1.-smoothstep(.002,.021,ray));
          midnight+=vec3(1.,.839,.502)*glint*flicker*(.07+.93*smoothstep(.22,.91,scatter(cell+17.1)));
          gl_FragColor=vec4(mix(noon,midnight,dusk),1.);
          #include <colorspace_fragment>
        }
      `,
    }),false,false);
    kit.add('cloud',new SphereGeometry(.5,18,11),new ShaderMaterial({
      uniforms,
      vertexShader:`
        varying vec3 normalAt;
        varying float distanceDown;
        void main(){
          normalAt=normal;
          distanceDown=clamp((-instanceMatrix[3].y-4.5)/7.,0.,1.);
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }
      `,
      fragmentShader:`
        varying vec3 normalAt;
        varying float distanceDown;
        uniform float dusk;
        void main(){
          vec3 n=normalize(normalAt);
          float light=smoothstep(-.55,1.,dot(n,vec3(-.59,.76,.275)));
          float edge=smoothstep(.86,1.,dot(n,vec3(-.56,.74,-.37)));
          vec3 day=mix(vec3(.326,.663,.885),vec3(1.,.978,.883),light);
          day=mix(day,vec3(.324,.742,.936),distanceDown*.64);
          vec3 blue=mix(vec3(.036,.054,.177),vec3(.244,.319,.642),light);
          blue=mix(blue,vec3(.046,.065,.185),distanceDown*.64);
          blue+=vec3(.201,.086,.084)*edge;
          gl_FragColor=vec4(mix(day,blue,dusk),1.);
          #include <colorspace_fragment>
        }
      `,
    }),false,false);
  }

  draw(q:Batches,visible:InView,now:number,night:boolean){
    this.seconds.value=now;
    this.night.value=night?1:0;
    q.put('distance',0xffffff,0,-22,0,410,1,410);
    // Draw the far sky last among opaque surfaces. Opaque land rejects
    // these fragments before any of the stars need to be shaded.
    q.models.get('distance')!.renderOrder=25;
    const bank=(x:number,y:number,z:number,r:number,k:number)=>{
      if(!visible({x,z},r+Math.abs(y)))return;
      const wind=.47*Math.sin(k+now*.193);
      q.put('cloud',0xffffff,x+wind,y,z,1.42*r,.649*r,1.14*r);
      q.put('cloud',0xffffff,x-r*.353+wind,y+r*.091,z-.269*r,.83*r,.55*r,.848*r);
      q.put('cloud',0xffffff,x+r*.411+wind,y+.029*r,z+.153*r,.926*r,.446*r,.789*r);
      q.put('cloud',0xffffff,x+.044*r+wind,y+.121*r,z-.241*r,.743*r,.627*r,.734*r);
    };
    for(const side of [-1,1]){
      for(let j=0;j<15;j++){
        const s=Math.sin(23.8*j+side),t=Math.cos(5.47*j-side);
        const z=5.443*(j-7);
        bank(side*(50+s*2.7),-5.77+t*.86,z,5.08+t*1.09,j);
        if(t<.56)bank(side*(58+t*3),-10.1+s,1.27*z,7.44+s*1.761,j+5);
      }
      for(let j=0;j<18;j++){
        const x=5.87*(j-8.5);
        const s=Math.cos(56.85*j-side),t=Math.sin(54.29*j+side);
        bank(x,-5.51+t,side*(37.91+2.436*s),5.212+s*1.14,j);
        if(t<.47)bank(1.13*x,-10.7+s,side*(45.4+t*3),7.8+t*1.331,j+3);
      }
    }
  }
}

// The pole of the sphere points along the spine. Offset the enamel
// scales every other course and leave room for the brass gill collar.
function enamel(kit:Atelier,name:string,warm:boolean) {
  const panel=document.createElement('canvas');
  panel.width=512;
  panel.height=256;
  const g=panel.getContext('2d')!;
  const coat=warm?'#ef5228':'#127596';
  g.fillStyle=coat;
  g.fillRect(0,0,512,256);
  const gold=warm?'#ffe090':'#ffc768';
  for(let row=8;row>=0;row--){
    const y=95+row*14;
    for(let i=-1;i<=16;i++){
      const x=32*i+(row%2?16:0);
      g.beginPath();
      g.moveTo(x-16,y);
      g.bezierCurveTo(x-14,y+23,x+14,y+23,x+16,y);
      const shell=g.createLinearGradient(0,y,0,y+19);
      const pearl=(i+16)%8===row%4+1&&row%3!==0;
      shell.addColorStop(0,pearl?'#ffebc1':warm?'#ff8a45':'#44dbcf');
      shell.addColorStop(1,pearl?'#fbad60':warm?'#d93022':'#12668a');
      g.fillStyle=shell;
      g.fill();
      g.strokeStyle=gold;
      g.lineWidth=1.27;
      g.stroke();
      g.fillStyle='rgba(255,255,255,.52)';
      g.fillRect(x-5,y+6,3,2);
    }
  }
  g.fillStyle=gold;
  g.fillRect(0,91,512,4);
  g.fillRect(0,84,512,1.3);
  const map=new CanvasTexture(panel);
  map.colorSpace=SRGBColorSpace;
  map.wrapS=RepeatWrapping;
  const skin=new MeshPhongMaterial({map,specular:0x6a4838,shininess:27});
  skin.addEventListener('dispose',()=>map.dispose());
  kit.add(name,new SphereGeometry(.5,32,20),skin,false,false);
}

export class Sky {
  private air:Air;
  private clock={value:0};
  constructor(kit:Atelier){
    this.air=new Air(kit);
    enamel(kit,'vermilion',true);
    enamel(kit,'turquoise',false);
    const map=silhouette();
    const shade=new MeshBasicMaterial({map,opacity:.236,transparent:true,depthWrite:false});
    shade.addEventListener('dispose',()=>map.dispose());
    shade.customProgramCacheKey=()=> 'paper-carp';
    shade.onBeforeCompile=shader=>{
      shader.uniforms.seconds=this.clock;
      shader.vertexShader='uniform float seconds; varying vec2 floorXZ;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', `
          #include <begin_vertex>
          float tail=1.-smoothstep(-.5,.126,position.x);
          float angle=seconds*2.08+position.x*5.61;
          transformed.z+=sin(angle)*tail*tail*.151;
          transformed.z*=1.+.117*sin(angle)*smoothstep(.21,.41,abs(position.z));
          floorXZ=(instanceMatrix*vec4(transformed,1.)).xz;
        `);
      shader.fragmentShader='varying vec2 floorXZ;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>', `
          #include <map_fragment>
          vec2 shore=smoothstep(vec2(46.04,34.03),vec2(46.97,34.98),abs(floorXZ));
          diffuseColor.a*=1.-max(shore.x,shore.y);
        `);
    };
    kit.add('shade',new PlaneGeometry(1,1,29,6).rotateX(-pi/2),shade,false,false);
    const pool=new MeshBasicMaterial({map:kit.lightSpot,transparent:true,blending:AdditiveBlending,
      opacity:.319,depthWrite:false});
    kit.add('halo',new PlaneGeometry().rotateX(-pi/2),pool,false,false);
    kit.add('torch',new PlaneGeometry(),pool,false,false);
  }

  draw(q:Batches,now:number,visible:InView,night:boolean,reduced:boolean){
    this.air.draw(q,visible,reduced?0:now,night);
    if(reduced)return;
    this.clock.value=now;
    // Three different orbits. A cloud never drives or obscures a house.
    for(let i=0;i<3;i++){
      const side=i===1?-1:1;
      const x=(((now*(4.46-.31*i)+i*48+13)%136)-68)*side;
      const z=21*(i-1)+Math.sin(now*.313+i)*6.32;
      const yaw=(i===1?pi:0)-Math.cos(now*.313+i)*.37;
      if(!visible(point(x,z),13))continue;
      q.put('shade',0x153862,x,.043,z,17.4,1,9.245,0,yaw);
      for(const wing of [-1,1]){
        const root=pivot(x,.035,z,0,yaw);
        q.put('shade',0x173653,-9.6+wing*.689,0,wing*(4.19+Math.sin(now*1.7)*.441),
          5.79,1,3.073,0,.045*wing,0,root);
      }
    }
    // A lower current grazes the island ends. From the shore you can see
    // the lacquered fish itself, below the play surface among the clouds.
    for(const side of [-1,1]){
      const x=side*50.1;
      const z=side*((now*3.93+22)%90-45);
      if(!visible(point(x,z),9))continue;
      const root=pivot(x,-1.69+.67*Math.cos(1.11*now),z,.09*Math.sin(now),side===1?0:pi,.12*Math.sin(now*2));
      const coral=side===1?0xec5735:0x289cb1;
      const honey=0xffbd3f;
      q.put(side===1?'vermilion':'turquoise',0xffffff,0,0,.64,3.61,6.21,3.17,pi/2,0,0,root);
      q.put('ball',0xffdc92,0,-.69,.781,3.245,2.088,5.63,0,0,0,root);
      // The centre fin leans to the opposite side from the turning tail.
      q.put('ball',honey,0,1.43,.04,.172,.962,2.17,-.23,0,-.21*Math.sin(now*1.76),root);
      q.put('ball',coral,0,1.36,-.448,.187,.813,1.4,-.23,0,-.31*Math.sin(now*1.76),root);
      const tail=pivot(0,0,-1.884,0,.392*Math.sin(now*1.76),0,root);
      q.put('bead',0xffd26b,0,0,-.167,1.683,1.521,.783,0,0,0,tail);
      for(const sign of [-1,1]){
        const spread=.56+.092*Math.cos(now*3.52);
        const fan=pivot(0,0,-.174,0,-sign*spread,sign*.096*Math.sin(1.76*now),tail);
        q.put('ball',coral,0,0,-1.283,1.22,.381,3.135,.098,0,0,fan);
        for(let i=-1;i<=1;i++)q.put('ball',i?0xff8a30:0xffcb43,i*.253,.131,-1.312,.108,.166,
          i?1.98:2.646,.095,0,0,fan);
        const flap=.61*Math.sin(now*2.74)*sign;
        q.put('ball',honey,sign*1.862,.104,-.041,2.63,.37,1.162,.159,-sign*.57,flap,root);
        // Eyes sit above the cheek on the side seen from the bank.
        q.put('ball',0x542a24,sign*1.249,.724,2.153,1.035,1.033,1.105,0,0,0,root);
        q.put('ball',0xfffbda,sign*1.29,.819,2.222,.984,1.021,1.017,0,0,0,root);
        q.put('ball',0x1d2541,sign*1.431,1.108,2.431,.578,.547,.62,0,0,0,root);
        q.put('spark',0xfffbeb,sign*1.411,1.317,2.579,.168,.143,.174,0,0,0,root);
        q.put('ball',0xffb36e,sign*.864,.412,3.062,.61,.298,.352,0,-.366*sign,.28*sign,root);
        let last=new Vector3(sign*.433,.19,3.601);
        for(let i=1;i<=9;i++){
          const a=i/9;
          const whisker=new Vector3(sign*(.433+1.686*a),.19+.395*a+.12*Math.sin(now*1.98+a*4.3)*a,
            3.601+1.045*Math.sin(a*pi)-.514*a);
          q.rod('pole',0xffd372,last,whisker,.078-.031*a,root);
          last=whisker;
        }
        q.put('bead',honey,last.x,last.y,last.z,.149,.146,.15,0,0,0,root);
      }
    }
  }
}
