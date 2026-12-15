import { Carving, brass, coral, glow, enamel, ink, leaf, mint, tau, type Ink, type XYZ } from './carving';

export type Hinge = (name:string,origin:XYZ,scale?:number)=>Carving;
export const up:XYZ=[Math.PI/2,0,0];
export const canary:Ink=['#ffbf1b',.34,.04], orange:Ink=['#ff5823',.31,.04];
const berry:Ink=['#d21d53',.27,.09], blue:Ink=['#1279b2',.41,.03], icing:Ink=['#ffe9d6',.4,.02];
const {sin,cos}=Math;

/** The same ceramic duck can ride in the penthouse bath or travel solo.
 * Coordinates are local to the waterline in the tub. */
export function duck(a:Carving) {
  a.ball(canary,[.053,-.17,0],[.371,.227,.28],[0,0,-.045],21);
  a.ball(canary,[.318,-.052,0],[.16,.112,.156],[0,0,.51]);
  a.ball(canary,[-.139,.133,0],[.245,.24,.235],[0,0,.24],20);
  for(const z of [-1,1]){
    a.ball(leaf,[.117,-.114,.219*z],[.213,.118,.089],[0,0,.218]);
    a.ball(canary,[.137,-.075,.241*z],[.189,.096,.073],[0,0,.24]);
    a.ball(enamel,[-.24,.158,.18*z],[.073,.086,.051]);
    a.ball(ink,[-.257,.16,.212*z],[.056,.065,.037]);
    a.ball(glow,[-.28,.19,.243*z],.014,undefined,7);
    a.ball(coral,[-.122,.074,.213*z],[.062,.026,.014],[0,0,.25],9);
  }
  a.pipe(orange,[[-.286,.08,-.107],[-.392,.057,0],[-.298,.07,.124]],.068,9,10);
  a.ball(orange,[-.344,.011,.01],[.101,.039,.127]);
  a.ball(ink,[-.427,.053,.008],[.033,.014,.078]);
  a.pipe(canary,[[-.203,.313,0],[-.105,.368,-.01],[-.047,.315,.006]],.031,7,9);
  a.ring(blue,[-.113,-.035,.001],.195,.044,[1.55,0,.131],19);
  for(const i of [-1,1])a.ball(blue,[-.067+.073*i,-.023,.21],[.086,.072,.054],[0,0,.35*i]);
  a.ball(brass,[-.067,-.023,.25],.045);
}

export function buoy(a:Carving){
  // The contact circle follows the outside of the padded ring.
  for(let n=0;n<12;n++){
    a.ring(n%3===0?enamel:coral,[0,0,0],.292,.102,[0,0,n*tau/12],6,tau/12+.003);
  }
  const path:XYZ[]=[];
  for(let i=0;i<32;i++){
    const u=i*tau/32, r=.347+.039*cos(u*4);
    path.push([cos(u)*r,sin(u)*r,.076+.038*sin(u*4)]);
    if(i%8===0){
      a.ring(leaf,[cos(u)*.324,sin(u)*.324,.077],.038,.014,[0,0,u],10);
    }
  }
  a.pipe(leaf,path,.017,6,40,true);
  a.rod(blue,[0,-.035,0],.154,.072,up,.155,18);
  a.ring(brass,[0,-.035,.046],.152,.019,undefined,17);
  a.pipe(leaf,[[0,.047,.061],[0,-.118,.062]],.018,6,6);
  a.pipe(leaf,[[-.096,-.058,.061],[0,-.121,.064],[.096,-.058,.061]],.018,6,9);
  a.ring(leaf,[0,.062,.061],.033,.014,undefined,10);
}

export function cake(a:Carving,part:Hinge) {
  const cream:Ink=['#fd8396',.38,0],choc:Ink=['#7c2934',.43,.04];
  a.rod(brass,[0,-.343,0],.454,.061,undefined,.391,21);
  a.ring(leaf,[0,-.305,0],.438,.02,up);
  for(let tier=0;tier<2;tier++){
    const r=tier?.237:.385,base=-.312+tier*.286;
    a.rod(tier?cream:choc,[0,base+.137,0],r,.266,undefined,r,23);
    a.rod(icing,[0,base+.139,0],r+.008,.058,undefined,r+.008,22);
    a.rod(icing,[0,base+.248,0],r+.006,.057,undefined,r+.006,22);
    for(let i=0;i<14;i++){
      const u=i/14*tau, x=r*sin(u),z=r*cos(u);
      a.ball(icing,[x,base+.227,z],[tier?.045:.062,.058+(i%3)*.016,.047],[0,u,0],8);
      if(i%2!==0)continue;
      a.ball(berry,[x*.87,base+.30,z*.87],[.047,.061,.048],[0,0,.19*sin(u)],8);
    }
  }
  const top=part('Cherry',[0,.21,0]);
  top.ball(berry,[.01,.058,0],[.086,.075,.082]);
  top.pipe(ink,[[.018,.111,.013],[.003,.145,0],[-.055,.168,.015]],.012);
  top.ball(mint,[-.042,.149,.009],[.055,.019,.018],[0,0,.44],7);
}

export function cheese(a:Carving,part:Hinge) {
  const rind:Ink=['#c43c25',.46,.06],paste:Ink=['#ffcf43',.64,.01];
  a.rod(rind,[0,0,0],.564,.51,up,.564,34);
  a.ring(coral,[0,0,-.223],.53,.036,undefined,33);
  a.ring(coral,[0,0,.226],.53,.036,undefined,33);
  a.rod(paste,[0,0,.244],.508,.046,up,.508,34);
  for(const [x,y,r] of [[-.31,.14,.088],[.012,-.31,.082],[.22,.15,.113],[-.314,-.209,.057],[.08,.365,.039],
      [.32,-.17,.064],[-.024,.013,.046],[-.119,.32,.053],[-.4,-.019,.03],[.394,.087,.033]]) {
    a.ball('#ee8516',[x,y,.266],[r,r*.86,.019],undefined,12);
    a.ball('#b25315',[x,y+.01,.268],[r*.89,r*.73,.018],undefined,11);
    a.ring(canary,[x,y,.27],r,.008,undefined,12);
  }
  // A hitchhiker peeps out whenever the cheese stops rolling.
  const mouse=part('Mouse',[-.31,.14,.246]);
  mouse.ball('#9596ae',[0,0,.061],[.086,.068,.075]);
  for(const i of [-1,1]){
    mouse.ball('#8286a6',[i*.066,.048,.053],.047,undefined,9);
    mouse.ball(creamPink,[i*.069,.053,.074],.032,undefined,8);
    mouse.ball(ink,[i*.036,.013,.125],.018,undefined,9);
  }
  mouse.ball(creamPink,[0,-.021,.147],.022,undefined,8);
  a.pipe(leaf,[[-.417,-.242,.288],[-.143,-.412,.296],[.128,-.441,.292],[.328,-.331,.29]],.011);
}

const creamPink:Ink=['#ff92ab',.44,.02];
