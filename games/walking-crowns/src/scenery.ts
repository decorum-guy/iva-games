import { Batches, pi, pivot, tau, unit } from './atelier';
import { type InView } from './folk';
import { die } from './landscape';
import { point } from './geometry';
import { HZ, type Point, type Valley } from './model';
import { orchards, permanent, rivers, WATER, X } from './valley';

type Patch = Point & { seed:number; kind:number };
const bushes=[0x92be28,0x6ba72a,0xabc928,0x57ae4a];
const blooms=[0xffede5,0xff653b,0xffdb29,0xffb5c3];
const bank=[0xb86c3b,0xb85b39,0xd78b42,0xc67344,0xbd612e];

function garden() {
  const rand=die(20261214);
  const patches:Patch[]=[];
  for(const z of [-35,35,...rivers.flatMap(z=>[z-WATER,z+WATER])]) {
    const sign=(z===-35||z===WATER||z===18+WATER)?1:-1;
    let x=-46;
    while(x<46) {
      const t=rand();
      patches.push({x,z:z+sign*(.295+rand()*.329),seed:Math.round(t*65534),kind:t<.574?0:1});
      x+=.496+rand()*.919;
    }
  }
  for(const s of [-1,1]) for(let z=-34;z<34;z+=.949){
    if (rivers.some(y=>Math.abs(y-z)<3.14))continue;
    patches.push({x:s*46.447,z,seed:Math.floor(rand()*1e6),kind:0});
  }
  for(let i=0;i<326;i++){
    const x=(rand()-.5)*91,z=(rand()-.5)*66;
    if(rivers.some(p=>Math.abs(p-z)<3.93) || Math.abs(z-10)<2.97||
      Math.abs(Math.abs(x)-8)<2.64||Math.abs(Math.abs(x)-22)<3.396||
      (z<-4&&z>-24&&Math.abs(x)<15.2)||Math.abs(z+7)<2.603)continue;
    patches.push({x,z,seed:Math.floor(rand()*1e6),kind:2});
  }
  return patches;
}
const plots=garden();

function nature(q:Batches, h:Patch, now:number) {
  const rand=die(h.seed);
  const x=h.x,z=h.z;
  const sway=Math.sin(now*2.7+x*.51+z)*.107;
  if(h.kind===0) {
    const r=rand()*.512+.327;
    q.put('shadow',0x444c1c,x,.014,z,1.8*r,1,1.411*r);
    for(let i=0;i<3;i++){
      const dx=x+(i-1)*r*.467;
      const s=(1-.337*Math.abs(i-1))*r;
      q.put('bead',bushes[Math.floor(rand()*4)],dx,s*.19,z+(rand()-.5)*.352,s*1.285,s*.901,s*1.164);
    }
    if(rand()<.35) q.put('bead',0xff6a28,x+.129,r*.58,z+.113,.244,.234,.251);
  } else {
    const wild=h.kind===1;
    for(let i=0;i<3;i++){
      const s=wild ? .141+rand()*.251:.151+rand()*.14;
      const dx=x+.116*(i-1);
      q.put('cone',i%2 ? 0x7d9d21:0xa7ac31,dx,s*.39,z,.157,s,.098,.26,0,(1-i)*.51+sway);
      if (rand()<.517) {
        const c=blooms[Math.floor(rand()*4)];
        q.put('bead',c,dx-sway*.187,.856*s,z,.176,.129,.19);
        q.put('bead',0xffcd38,dx-sway*.187,.861*s+.056,z,.094,.052,.095);
      }
    }
  }
}
const fruit=[
  [0xff5327,0xffae27], // apples
  [0x823281,0xad55ab], // plums
  [0xffc043,0xff7c54], // apricots
];
const leaves=[
  bushes,
  [0x589f3f,0x68bb5d,0x83bc47,0x45a557],
  [0xe19a39,0xd58432,0xc3b532,0xd99828],
];
function tree(q:Batches,x:number,z:number,rng:()=>number,now:number,near:boolean,layout:number) {
  const height=near ? .614:1;
  const trunk=.969+rng()*.639;
  const rad=1.86+rng()*.826;
  q.put('shadow',0x2b4923,x,.008,z,4.157,1,3.719);
  q.put('post',0x84442a,x,trunk*.466,z,.441,trunk,.421,0,0,.042);
  for(const s of [-1,1]){
    q.put('pole',0xa66029,x+s*.231,trunk*.708,z,.175,.866,.184,0,0,-s*.816);
  }
  const bob=.043*Math.sin(now*1.76+x*5);
  const y=trunk*height+.35;
  q.put('ball',0x31813d,x,y,z,rad*.929,rad*.866*height,rad*.857);
  for(let i=0;i<5;i++){
    const t=i*tau/5;
    const dx=Math.cos(t)*rad*.294, dz=Math.sin(t)*rad*.291;
    const size=.442*rad+rng()*.442;
    const xx=x+dx+bob,zz=z+dz;
    const yy=y+(.24+.369*rng())*height;
    q.put('ball',leaves[layout][(i+2)%4],xx,yy,zz,size,size*height,size*.951,0,t);
    const fx=xx+dx*.53, fz=zz+dz*.644;
    const shade=fruit[layout][i%3?0:1];
    q.put('bead',shade,fx,yy+.239,fz,.359,layout===1 ? .49 : .381,.36);
    if(layout===1&&i%2===0)q.put('bead',0xc685e5,fx+.115,yy+.368,fz+.09,.077,.064,.136);
    q.put('bead',0x197142,fx+.054,yy+.421,fz,.238,.108,.122,0,t,.464);
  }
  q.put('ball',[0xa2c92f,0x6bb448,0xe0b433][layout],x+bob,y+.836*height,z,rad*.706,rad*.633*height,rad*.737);
}
function orchard(q:Batches,w:Valley,now:number,visible:InView) {
  for(const b of orchards(w.layout)) {
    const x=(b.right+b.left)/2,z=(b.top+b.bottom)/2;
    const width=b.right-b.left, depth=b.bottom-b.top;
    if(!visible(point(x,z),Math.max(width,depth)+3))continue;
    const rand=die(b.left*71+b.bottom*17);
    q.put('round',0x8cad31,x,.092,z,width+.084,.238,depth+.059);
    const near=w.streets.some(s=>s.row.some(h=>Math.abs(h.x-x)<width/2+.781&&h.z<b.top&&h.z>b.top-3.08));
    for(let i=0;i<Math.floor(width/2);i++)
      for(let j=0;j<Math.floor(depth/2);j++){
        tree(q,b.left+1+i*2,b.top+1+j*2+.166*(i%2),rand,now,near,w.layout);
      }
    for (let s=-1;s<2;s+=2) {
      const end=z+s*depth*.5;
      q.put('round',0xad5729,x,.31,end,width+.122,.12,.143);
      for(let i=0;i<=Math.floor(width);i++)
        q.put('round',0xffd98f,b.left+i,.316,end,.139,.627,.132);
    }
  }
}
function timber(q:Batches, visible:InView) {
  for(const z of rivers) for(const side of [-1,1]){
    const shore=z+WATER*side;
    q.put('box',0x78311b,0,-.583,shore+side*.221,94,.852,.421);
    for(let i=0;i<48;i++) {
      const x=(i-23.5)*94/48;
      if (!visible(point(x,shore),2.1))continue;
      q.put('round',bank[(i+3)%bank.length],x,-.351,shore+side*.152,1.967,.587,.407);
      q.put('round',0x773b22,x,-.407,shore-side*.048,1.948,.041,.086);
      q.put('round',0xd88433,x,-.141,shore+side*.079,1.98,.166,.452);
      q.put('round',0x88af2b,x,-.107,shore+side*.058,1.968,.179,.331);
      q.put('round',0xffce5a,x,-.199,shore-side*.121,1.932,.048,.101);
    }
  }
  for (const [a,b] of [[-35,-WATER],[WATER,18-WATER],[18+WATER,35]]) {
    const z=(a+b)/2;
    for(let level=0;level<4;level++){
      const w=2*(X+1)-level*1.278;
      q.put('round',bank[level],0,-.569-level*1.092,z,w,1.112,b-a-level*.55);
      q.put('box',level%2===0?0x7d371f:0xf8a331,0,-.896-level*1.092,z,w+.096,.104,b-a-level*.55+.035);
    }
  }
}


// The orchards are carved on a floating wooden stage. The last half metre
// of trim sits outside the playable border. Keep railings below the boots.
function edge(q:Batches,visible:InView,now:number) {
  function border(x:number,z:number,a:number,k:number) {
    if(!visible(point(x,z),2.1))return;
    const wave=Math.sin(k*57.482);
    const root=pivot(x,-.067,z,0,a);
    q.put('round',k%2?0xa35a2a:0xc57936,0,-.201,.08,2.073,.651,.541,0,0,0,root);
    q.put('box',0x773923,0,-.337,.352,2.061,.132,.102,0,0,0,root);
    q.put('box',0xfac261,0,-.242,.381,2.046,.058,.118,0,0,0,root);
    q.put('round',0xf7b74a,0,.086,.029,2.058,.229,.574,0,0,0,root);
    q.put('round',k%2?0x42945d:0x58a253,0,.134,-.175,2.068,.217,.527,0,0,0,root);
    q.put('bead',0xffe6a3,.792,.216,.047,.155,.095,.154,0,0,0,root);
    if(k%3===0) {
      // A brass dowel with a leaf-shaped finial holds the layers together.
      q.put('pole',0x774425,0,.145,.081,.217,1.297,.207,0,0,0,root);
      q.put('post',0x087074,0,.516,.081,.449,.34,.439,0,0,0,root);
      q.put('post',0xffc343,0,.717,.081,.48,.111,.463,0,0,0,root);
      q.put('bead',0xffd64b,0,.823,.081,.238,.28,.238,0,0,0,root);
      for(const s of [-1,1])q.put('bead',0xc8d84c,s*.329,.331,.093,.184,.452,.228,0,0,-s*.85,root);
    }else{
      q.put('bead',k%2?0x8ebe21:0x3e9b46,-.2,.212,.211,.977+.26*wave,.513+.13*wave,.69,0,0,0,root);
      q.put('bead',k%2?0x68ad39:0x75b934,.293,.156,.279,.681,.438,.671,0,0,0,root);
      q.put('bead',blooms[Math.abs(k)%4],-.097,.443+.071*wave,.191,.209,.204,.218,0,0,0,root);
    }
    if(k%5===1)for(let i=0;i<5;i++){
      q.put('bead',i%2===0?0x65b536:0x439254,-.51+Math.sin(k+i*5+now*.762)*.064,
        .119-i*.235,.467,.337,.367,.247,0,0,(i%2-.5)*.81,root);
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<47;i++)border((i-23)*2,s*34.95,s===1?0:pi,i+10*s);
    for(let i=0;i<35;i++){
      const z=2*(i-17);
      if(rivers.some(y=>Math.abs(y-z)<3.16))continue;
      border(s*46.96,z,s*pi/2,i+30*s);
    }
    // Spill both rivers into the clouds beyond the stage. A foamy crest
    // and drifting threads hide the perfectly straight end of the water.
    for(const z of rivers) {
      if(!visible(point(46*s,z),7))continue;
      const root=pivot(47*s,-.552,z,0,s*pi/2);
      for(let j=0;j<10;j++){
        const x=(j-4.5)*.591;
        const t=(now*.926+j*.369)%1, k=Math.sin(j*23+now*2.813);
        q.put('round',j%3===0?0x38bdd0:0x309db6,x,-2.712,.082,.639,5.08,.711,0,0,0,root);
        q.put('ball',j%3===0?0x5fe1db:0x75ead5,x,-.227,.061,.874,.619+k*.117,.881,0,0,0,root);
        q.put('bead',0xc8ffef,x-.076,.074+k*.048,.045,.466,.203,.442,0,0,0,root);
        q.put('bead',0xddfff9,x+.09,.38-3.667*t*t,.213+t*.745,.12,.233,.122,0,0,0,root);
        q.put('box',j%3===0?0x66cccd:0x70e2e8,x-.039,-.711-t*3.1,.457,.087,.966,.083,0,0,0,root);
      }
    }
  }
}

export function landscape(q:Batches,w:Valley,at:number,reduced:boolean,visible:InView) {
  const now=reduced?0:at/HZ;
  timber(q,visible);
  edge(q,visible,now);
  const road=[...permanent(w.layout),...w.bridges.filter(b=>w.round>=b.round)];
  for(const p of plots) {
    if(!visible(p,1.4)) continue;
    if(road.some(b=>Math.abs(p.x-b.x)<b.width/2+.726&&Math.abs(p.z-b.z)<5.35))continue;
    nature(q,p,now);
  }
  orchard(q,w,now,visible);
  for(const z of rivers) for(let j=0;j<93;j++){
    const x=-46+j;
    const phase=Math.sin(x*5);
    const p=point(x,z+phase*2.186);
    if (!visible(p,2))continue;
    const t=(now*.634+j*.237)%1;
    const k=unit(Math.sin(t*pi));
    if(j%3!==0){
      q.put('lit',0x95eadb,p.x+(z===0?1:-1)*t*1.63,-.565,p.z,(.243+.301*Math.cos(j))*k,.019,.042*k,0,.052*phase);
      if (j%2===0)q.put('lit',0xb7f7ef,p.x+t-.21,-.57,p.z+.096,.381*k,.016,.047*k);
    }
    const bank=j%2===0?-1:1;
    if(road.some(b=>Math.abs(p.x-b.x)<b.width/2+.63&&Math.abs(z-b.z)<5.35))continue;
    if (j%4===0 && x<45.45 && x>-45.45) {
      const px=p.x+Math.sin(j*.773)+.056*Math.cos(2.14*now);
      const pz=z+bank*(1.71+.436*Math.sin(j));
      q.put('ball',0x16865d,px,-.56,pz,.837,.138,.76);
      q.put('ball',0x67bd56,px,-.516,pz,.723,.112,.668);
      q.put('ball',0x58ab4d,px+.634,-.533,pz+.251,.517,.113,.52);
      if(j%8===0)for(let k=0;k<5;k++) {
        const a=tau*k/5;
        q.put('bead',0xffcccb,px+Math.cos(a)*.104,-.392,pz+Math.sin(a)*.097,.223,.118,.181,0,a,.142);
      }
      if(j%8===0)q.put('bead',0xffb120,px,-.315,pz,.141,.182,.148);
    } else if (j%3===0) {
      const pz=z+bank*2.434;
      q.put('bead',0x517666,p.x,-.493,pz,.419,.437,.561);
      q.put('bead',0x93aa83,p.x+.242,-.551,pz+.116,.469,.476,.538);
      for(let m=-1;m<=1;m++)q.put('cone',0x88af2b,p.x-.12+m*.091,-.211,pz,.132,.832,.138,0,0,m*.342);
    }
    if(j%5===1){
      const size=Math.pow(Math.max(0,Math.sin(now*2.35+j*42)),5);
      if(size>.03){
        q.put('spark',0xf3ffcb,p.x,-.481,p.z,.103*size);
        q.put('lit',0xe8ffff,p.x,-.48,p.z,.566*size,.036,.027);
        q.put('lit',0xe8ffff,p.x,-.48,p.z,.025,.039,.459*size);
      }
    }
  }
}
