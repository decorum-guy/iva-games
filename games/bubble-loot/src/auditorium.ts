import { Carving, brass, copper, fabric, glow, leaf, tau, type Ink, type XYZ } from './carving';
import { dice } from './resort';

const {sin,cos,PI:pi}=Math;
const damask:Ink=['#ab2146',.81,.01], hem:Ink=['#ed5f56',.73,.02];
const stone:Ink=['#23535c',.61,.12], slate:Ink=['#19344d',.54,.12];
const patina:Ink=['#2f7777',.47,.37], gilt:Ink=['#c48842',.38,.49];

export function column(a:Carving,x:number,y:number,z:number,r:number,h:number){
  a.lathe(stone,[x,y,z],[[0,r*1.16],[.27,r*1.12],[.36,r],[.47,r*.84],[h-.51,r*.74],[h-.3,r],[h,r*1.21]],13);
  for(const [dy,k] of [[.28,1.14],[.52,.88],[h-.5,.82],[h-.24,1.07]]) {
    a.rod(gilt,[x,y+dy,z],r*k,.087,undefined,r*k,13);
  }
  for(let i=0;i<6;i++) {
    const angle=(i+.45)*pi/6;
    a.rod(patina,[x+.75*r*cos(angle),y+h/2,z+.75*r*sin(angle)],r*.123,h-1.11,undefined,r*.142,7);
  }
}

function swag(a:Carving,x:number,y:number,z:number,width:number,drop:number,phase:number) {
  function sheet(u:number,v:number):XYZ {
    const arc=sin(u*pi);
    const pleat=.064*sin(u*62+phase*2+v)+.109*sin(v*19);
    return [x+width*(u-.5),y-arc*(drop+.14*sin(phase))+v*(.91+(drop+.14*sin(phase))*arc),z+.33*arc+pleat+.024*v];
  }
  if(!a.baked)a.add(fabric(42,14,sheet),damask,[0,0,0]);
  const rim=(v:number)=>Array.from({length:26},(_,i):XYZ=>{
    const p=sheet(i/25,v);p[2]+=.022;return p;
  });
  a.pipe(gilt,rim(.01),.044,6,37);
  a.pipe(hem,rim(.064),.047,6,37);
  for(let i=1;i<17;i++) {
    const p=sheet(i/17,0);p[1]-=.056;
    a.ball(gilt,p,[.029,.071,.031],undefined,6);
  }
}
function drape(a:Carving,side:number) {
  function sheet(u:number,v:number):XYZ {
    const k=side>0?u:1-u;
    const gather=(v-.39)**2;
    const wave=sin(k*tau*6.4+sin(v*tau)*1.1);
    const x=side*(4.84-7.5*gather+(.92+11*gather)*k);
    const y=-2.77+9.52*v+.19*cos(k*8.46);
    const z=-5.4+.22*wave+.34*cos(v*5.3+.6*k)+.088*cos(v*4+k*19);
    return [x,y,z];
  }
  if(!a.baked)a.add(fabric(63,17,sheet),damask,[0,0,0]);
  for(const f of [.004,.08]){
    a.pipe(f<.01?gilt:hem,Array.from({length:26},(_,i)=>sheet(side>0?f:1-f,i/25)),.039,6,37);
  }
  const knot=4.97*side;
  for(let k=0;k<3;k++){
    a.pipe(leaf,[[side*4.68,1.13+.053*k,-5.43],[knot,.98+.052*k,-5.16],[side*5.55,1.01+.051*k,-5.19],[side*5.84,1.22+.051*k,-5.47]],.028);
  }
  a.pipe(brass,[[knot,1.14,-5.28],[knot-.26*side,.71,-5.13],[knot-.29*side,.37,-4.98]],.03);
  a.rod(gilt,[knot-.29*side,.22,-4.98],.049,.38,undefined,.133);
}

/** Shell-shaped candelabra and their brass crowns. */
function lamp(a:Carving,x:number,y:number,z:number){
  a.ball(brass,[x,y,z],[.216,.267,.154]);
  for(const i of [-1,0,1]){
    const end=x+.27*i, top=y+.38-.14*Math.abs(i);
    a.pipe(gilt,[[x,y,z],[end,y-.063,z+.143],[end,top-.09,z+.22]],.041,6,7);
    a.rod(copper,[end,top-.14,z+.218],.103,.107,undefined,.055,9);
    a.ball(glow,[end,top,z+.23],[.086,.171,.09],undefined,11);
  }
}

export function auditorium(a:Carving) {
  // The farther arch and fluted organ pipes are behind the blue centre light.
  for(const i of [-1,1]){
    a.box(slate,[i*11,-3.3,-10],[8.49,21.5,2]);
    for(let k=0;k<9;k++){
      const h=7.21+sin(k*.58)*1.52;
      const x=i*(3.25+k*.45);
      a.rod(patina,[x,1.56,-8.32],.182,h,undefined,.196,12);
      a.rod(gilt,[x,1.53+h*.48,-8.32],.198,.15,undefined,.219,12);
      a.box(slate,[x,1.22+h*.41,-8.123],[.25,.42,.023]);
    }
  }
  for (const [r,tint,rim] of [[5.21,slate,.42],[4.9,gilt,.11],[4.77,stone,.088],[4.51,patina,.049]] as const) {
    a.ring(tint,[0,.59,-7.95],r,rim,undefined,53,pi);
  }
  for(let j=0;j<=22;j++) {
    const t=j*pi/22;
    a.ball(gilt,[4.96*cos(t),.59+4.96*sin(t),-7.59],.092,undefined,7);
    if(j%2===0) a.pipe(patina,[[3.41*cos(t),.54+3.41*sin(t),-8.1],[3.86*cos(t),.53+3.86*sin(t),-8.1],
      [4.67*cos(t),.57+4.67*sin(t),-8.1]],.04,5,4);
    if(j%2===1){
      const sc:XYZ[]=[];
      for(let k=0;k<8;k++) {
        const q=t+(k/7-.5)*pi/11;
        const r=3.38+.34*sin(k*pi/7);
        sc.push([r*cos(q),.59+r*sin(q),-8.08]);
      }
      a.pipe(gilt,sc,.024,6,9);
    }
  }
  // Beyond the stage, four galleries cross the lower dive and the stair shafts.
  for(const side of [-1,1]){
    drape(a,side);
    column(a,side*6.27,-3.15,-4.53,.61,10.43);
    column(a,side*8.83,-11.8,-4.39,.46,20.56);
    for(let tier=0;tier<5;tier++){
      const y=5.5-tier*4.17;
      const x=side*8.21;
      a.box(slate,[x,y-.62,-4.37],[3.62,.92,1.8],.12);
      a.box(gilt,[x,y-.11,-4.37],[3.73,.119,1.88],.052);
      a.box(damask,[x,y-.51,-3.42],[3.32,.56,.14],.067);
      a.box(leaf,[x,y+.574,-3.49],[3.46,.065,.114]);
      for(let j=0;j<12;j++) {
        const u=x+(j-5.5)*.298;
        a.rod(gilt,[u,y+.24,-3.49],.032,.68,undefined,.039,6);
        if(j%2) a.ring(gilt,[u-.149,y+.26,-3.49],.146,.017,undefined,12);
      }
      lamp(a,side*6.27,y+.216,-3.93);
    }
    for(let k=0;k<2;k++) {
      const cy=-10.64+4.52*k;
      column(a,side*4.49,cy,-6,.43,4.52);
      a.ring(stone,[side*2.39,cy+1.79,-6],2.14,.28,undefined,32,pi);
      a.ring(gilt,[side*2.39,cy+1.79,-5.8],1.96,.067,undefined,32,pi);
    }
    for(let j=0;j<3;j++) {
      const z=-4.06-j*.88;
      const ledge:XYZ[]=[];
      for(let k=0;k<8;k++) {
        const x=side*(.83+k*.847)+.16*sin(j*3.2);
        const y=-8.66-j*.62+1.13*sin(k*.2);
        a.box(slate,[x,y,z],[.68,.74,.36],.105);
        ledge.push([x,y-.26,z+.161]);
        a.ball(damask,[x,y+.22,z+.132],[.354,.52,.174],undefined,9);
        a.ball(leaf,[x+.33,y+.41,z+.2],.053,undefined,7);
      }
      a.pipe(slate,ledge,.241,7,18);
      a.pipe(gilt,ledge.map(([x,y,z]):XYZ=>[x,y-.081,z+.21]),.038,6,18);
    }
  }
  for(let i=-1;i<=1;i++)swag(a,i*4.01,6.41,-4.7,4.14,1.26+.32*(1-Math.abs(i)),i+2);
  // The cutaway has a load-bearing frieze. All fabric terminates inside it.
  a.box(slate,[0,7.53,-5.84],[23.7,1.17,2.4],.053);
  a.box(gilt,[0,7.04,-4.28],[21.4,.136,.68],.045);
  a.box(stone,[0,7.42,-4.21],[21.4,.65,.78],.055);
  a.box(gilt,[0,7.69,-4.21],[21.4,.11,.868],.025);
  for(let i=-21;i<=21;i++){
    const x=i*.474;
    a.box(patina,[x,7.38,-3.777],[.29,.29,.12],.051,[0,0,pi/4]);
    if(i%2===0)a.ball(gilt,[x,7.38,-3.68],.078,undefined,8);
  }
  for(let i=-4;i<=4;i++){
    const x=i*2.35;
    a.rod(stone,[x,8.06,-4.43],.106,.84);
    a.ring(gilt,[x,8.41,-4.43],.264,.033,[pi/2,0,0],16);
  }
  // A tilted chandelier in the upper pool.
  for(let i=-2;i<=2;i++){
    const x=i*3.94+1.93;
    const y=6.01+.18*sin(i*3.63);
    a.pipe(gilt,[[x,9.21,-4.27],[x+.26,7.99,-4.27],[x,y,-4.27]],.025);
    for(let j=0;j<4;j++) {
      a.ball(j%2?gilt:glow,[x,y-j*.136,-4.18],.099-j*.013,undefined,9);
    }
  }
  // Swaying silhouettes behind the chairs, not over grips.
  for(let i=0;i<39;i++) {
    const x=(dice(4,i)-.5)*23,z=-6.1+1.94*dice(78,i),h=1.61+dice(183,i)*2.9;
    a.pipe(patina,[[x,-11.52,z],[x+.31,-11+h*.34,z],[x-.29,-11+h*.58,z-.21],[x,-11+h,z]],
      .052+.075*dice(94,i),5,7);
  }
}
