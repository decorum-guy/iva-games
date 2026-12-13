import { Sculpture, TAU, random } from './geometry';
import type { Point, Ring } from './geometry';

const honey = 0xffae51, gold = 0xffca71, coal = 0x221b36, cream = 0xfff1ce, fur = 0xe96628;
const red = 0xd91e38;
const sides = [-1,1];

export function lantern(m: Sculpture, x: number, y: number, z: number, size: number, bright = true) {
  const panel = bright ? 0xfff6ac : 0xff973d;
  const rings: Ring[] = [];
  for(let i=0;i<9;i++){
    const a= i/8;
    rings.push([x,y+size*(a-.5),z,size*(.21+.171*Math.pow(Math.sin(a*Math.PI),.56))]);
  }
  m.sweep(rings,[0xff7431,0xffac37,panel,panel,panel,panel,panel,0xffac37,0xff7431],12,1);
  for(const s of sides) {
    m.rod([x,y+s*size*.48,z],[x,y+s*size*.57,z],size*.25,coal,size*.25,.15);
    m.rod([x,y+s*size*.48,z],[x,y+s*size*.5,z],size*.26,honey,size*.26,.55);
  }
  for(let i=1;i<8;i++){
    const [a,b,c,r] = rings[i];
    m.rod([a,b,c],[a,b+size*.011,c],r*1.014,honey,r*1.014,.82,12);
  }
  m.rod([x,y-size*.5,z],[x,y-size*.78,z],size*.018,gold);
  m.rod([x,y-size*.68,z],[x,y-size*.93,z],size*.035,red,size*.09,.36);
}

// Local origin is the eye of the crook. Rope, paper ribs and the light source
// must swing around the very same point, including in the reflection pass.
export function pendant() {
  const m = new Sculpture();
  m.rod([0,0,0],[0,-.31,0],.011,gold);
  m.oval([0,-.221,0],[.045,.04,.045],red,.4);
  lantern(m,0,-.54,0,.51);
  return m.geo();
}

export function skiff() {
  const m = new Sculpture(), rand = random(724);
  // Raised, gold-edged gunwales with a recessed deck and a tapered keel.
  function hull(u: number, s: number, h: number): Point {
    const end = Math.pow(Math.abs(u),3.7);
    return [s*(.53+.23*h)*(.025+.975*Math.pow(Math.max(0,1-u*u),.69)),
      -.13+h*.52+(.44+.09*h)*end, u*1.73*(.88+.12*h)];
  }
  for(const s of sides) {
    const marks = [0,.28,.49,.52,.78,.85,.93,1];
    const colors = [coal,0x762939,gold,0x9b2e31,0xc67332,0x3c1f32,gold];
    for(let i=0;i<32;i++){
      const a=i/16-1, b=(i+1)/16-1;
      for(let j=0;j<colors.length;j++) {
        const l=marks[j], h=marks[j+1];
        const pts: [Point,Point,Point,Point] = [hull(a,s,l),hull(b,s,l),hull(b,s,h),hull(a,s,h)];
        if(s<0) pts.reverse();
        m.quad(...pts,colors[j],colors[j]===gold?.43:.15);
      }
      m.rod(hull(a,s,1),hull(b,s,1),.027,0xffcf76,.027,.48);
      m.quad(hull(a,s,1),hull(b,s,1),hull(b,s,.63),hull(a,s,.63),0x6d352b);
      if (i%2===0) m.oval(hull(a,s,.82),[.023,.023,.023],gold,.55);
    }
    for(let i=0;i<7;i++) {
      const u = .15+i*.104;
      m.rod(hull(u,s,.84),hull(u+.024,s,.96),.018,coal);
    }
  }
  for(let i=0;i<22;i++){
    const a=i/11-1,b=a+1/11;
    m.quad(hull(a,-1,.64),hull(b,-1,.64),hull(b,1,.64),hull(a,1,.64),i%2?0x9b4831:0x7d3527,.13);
    const p = hull(a,-1,.64), q = hull(a,1,.64);
    if(i>1 && i<21) {
      m.rod(p,q,.009,coal);
      for(let j=0;j<3;j++){
        const w = q[0]*rand();
        const off = rand()*.08;
        m.rod([-w,p[1]+.005,p[2]+off],[w,p[1]+.005,p[2]+off],.004,0xbd6939);
      }
    }
  }
  for(const s of sides) {
    m.rod([0,.66,1.51*s],[0,.97,1.78*s],.076,coal,.041);
    m.oval([0,.97,1.78*s],[.064,.087,.064],gold,.56);
  }
  // Crooked lamp hook and cord, offset from the face.
  m.sweep([[.54,.29,-.48,.036],[.62,1.35,-.49,.032],[.68,1.58,-.49,.029],
    [.88,1.69,-.49,.023],[1.04,1.64,-.49,.022],[1.08,1.58,-.49,.013]],0x693331,9);
  for(let i=0;i<5;i++) m.rod([.548,.39+i*.046,-.48],[.55,.418+i*.046,-.48],.049,honey,.049,.46);
  m.oval([1.08,1.58,-.49],[.036,.04,.036],gold,.7);
  // Seated fox and the brush of its tail.
  for(const s of sides) {
    m.oval([s*.246,.425,.08],[.166,.2,.208],fur,.18);
    m.oval([s*.18,.315,-.36],[.097,.085,.134],coal);
  }
  m.sweep([[0,.25,.072,.15],[0,.32,.073,.32,.31],[0,.49,.04,.356,.32],
    [0,.74,-.034,.292,.283],[0,.91,-.085,.227],[0,1,-.06,.105]],fur,22,.22);
  m.sweep([[0,.44,.28,.084],[.12,.425,.49,.147],[.155,.442,.73,.208],[.015,.49,.95,.236],
    [-.258,.58,1.02,.224],[-.44,.68,.968,.193],[-.566,.794,.866,.139],[-.582,.908,.767,.075],[-.552,1,.68,.01]],
    [fur,fur,fur,honey,0xf2892f,cream,cream,cream,cream],18,.21);
  m.oval([0,.838,-.031],[.372,.122,.36],red,.51,[.04,.03,.096]);
  m.oval([0,.89,-.035],[.355,.129,.367],0xf73129,.41);
  m.oval([-.218,.855,.266],[.116,.104,.104],0xff3527,.35);
  return m.geo();
}

export function foxHead() {
  const m = new Sculpture();
  m.oval([0,.095,0],[.427,.389,.39],fur,.27);
  m.oval([0,-.013,-.254],[.339,.204,.221],cream,.36);
  for(const s of sides) {
    m.sweep([[s*.22,.294,.015,.193,.13],[s*.258,.41,.035,.15,.1],
      [s*.33,.585,.05,.083,.05],[s*.382,.722,.079,.014,.011]],
      [fur,0xe76726,0x432136,coal],16,.32);
    m.triangle([s*.116,.33,-.08],[s*.349,.31,-.069],[s*.362,.623,.003],0xffb697,.6);
    m.sweep([[s*.18,-.034,-.174,.154],[s*.321,-.063,-.11,.138],
      [s*.408,-.058,-.05,.081],[s*.525,.027,-.001,.004]],cream,12,.32);
    m.oval([s*.214,.123,-.336],[.041,.056,.031],coal);
    m.oval([s*.212,.144,-.366],[.014,.012,.014],0xffffff,1);
    m.oval([s*.227,.224,-.279],[.066,.022,.035],cream,.51,[0,0,s*.17]);
  }
  m.oval([0,.036,-.461],[.072,.048,.045],coal);
  return m.geo();
}

// Ribbon vertices are streamed into a single geometry so the scarf bends along
// its length with the apparent wind instead of swinging as a rigid object.
export function scarf() {
  const m = new Sculpture();
  for(let i=0;i<=24;i++) {
    for(let j=0;j<4;j++) {
      m.pos.push(0,0,0);
      m.norm.push(0,1,0);
      m.ink.push(1,j===0||j===3?.64:.055,.094,.66);
      const k = 4*i+j;
      if(i && j) m.index.push(k-5,k-4,k,k,k-1,k-5);
    }
  }
  return m.geo();
}
export function rippleScarf(array: Float32Array, t: number, turn: number) {
  for(let i=0;i<=24;i++){
    const u=i/24, a=u*TAU*1.15-t*5.2;
    for(let j=0;j<4;j++){
      const s=[-1,-.8,.8,1][j], k=(4*i+j)*3;
      array[k]=-.22-u*(.62+turn*.44)+u*.089*Math.cos(a)+s*.077;
      array[k+1]=.85+u*(.21+.132*Math.sin(a))+.065*s*Math.sin(a*.5);
      array[k+2]=.23+1.24*u+s*.044;
    }
  }
}
