import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { band, cord, Kiln, oval, porcelain } from './porcelain'
import type { Finish, Point, Section } from './porcelain'

const tau = Math.PI * 2

function seal(k:Kiln, x:number, z:number, power:number, height=.09) {
  const ring=(y:number,r:number):Section => [y,0,0,x*r,z*r]
  k.add('reverse',porcelain([ring(0,.86),ring(.022,.97),ring(.041,1),ring(height,.92)],32,power,1))
  k.add('gold',porcelain([ring(.025,.975),ring(.033,1.004),ring(.042,1.003)],32,power,1))
}

// Two petals open to opposite sides. The space between them belongs to the bud.
function pawn(k:Kiln) {
  seal(k,.24,.215,.86,.085)
  k.add('glaze',porcelain([[.062,0,0,.211,.184],[.101,0,0,.195,.17],[.17,0,0,.141,.13],[.232,0,0,.133,.134]]))
  for (const sign of [-1,1]) k.mount([0,0,0],sign<0?Math.PI+.20:.20,1,()=>{
    k.add(sign>0?'glaze':'reverse',porcelain([
      [.139,0,-.014,.106,.106], [.229,.065,-.027,.139,.132], [.306,.116,-.022,.138,.151],
      [.404,.134,.01,.111,.127], [.477,.115,.038,.072,.085], [.542,.058,.069,.031,.037], [.561,.03,.075,.003,.005],
    ]))
    k.add('gold',cord([[.078,.18,.085],[.122,.266,.117],[.158,.35,.127],[.169,.425,.112],[.129,.485,.103]],.011))
  })
}

function horse(k:Kiln, slip:Finish, serrated:boolean) {
  // A modelled neck carries the head across an open throat. The muzzle is an oval
  // section along the face, significantly deeper at the jaw than at the poll.
  k.add(slip,porcelain([
    [.02,-.042,0,.15,.155], [.116,-.055,0,.16,.143], [.244,-.062,0,.133,.126],
    [.368,-.032,0,.108,.11], [.479,.01,0,.103,.112], [.533,.03,0,.076,.09],
  ]))
  const skull:Section[]=[
    [-.10,0,0,.054,.091],[-.047,0,.012,.108,.123],[.027,0,.015,.123,.123],
    [.11,.010,0,.112,.109],[.183,.028,-.017,.069,.08],[.248,.04,-.023,.062,.071],[.268,.04,-.020,.043,.059],
  ]
  k.add(slip,porcelain(skull,30,.83).rotateZ(-Math.PI/2-.25).translate(.012,.464,0))
  for (const sign of [-1,1]) {
    k.add(slip,porcelain([[.507,-.02,sign*.067,.051,.038],[.55,-.027,sign*.081,.052,.037],
      [.626,-.033,sign*.103,.029,.022],[.661,-.023,sign*.12,.003,.003]]))
    k.add('gold',cord([[-.014,.543,sign*.103],[-.021,.587,sign*.113],[-.026,.626,sign*.12]],.009))
    k.add('incision',oval(.097,.487,sign*.104,.02,.017,.012))
    k.add('gold',cord([[.07,.512,sign*.109],[.09,.522,sign*.108],[.123,.503,sign*.098]],.011))
    k.add('incision',oval(.246,.379,sign*.06,.025,.011,.008))
  }
  const mane:Point[]=[[-.144,.14,0],[-.184,.231,0],[-.165,.363,0],[-.117,.478,0],[-.06,.55,0]]
  k.add('gold',cord(mane,.025))
  if(serrated) {
    for(let i=0;i<3;i++){
      const y=.204+i*.084,x=-.162+i*.016
      k.add('reverse',porcelain([[y,x,0,.027,.052],[y+.034,x-.02,0,.039,.056],
        [y+.073,x-.065,0,.009,.015]],18))
    }
  } else {
    for (const side of [-1,1]) k.add('reverse',cord([
      [-.117,.15,side*.075],[-.144,.247,side*.073],[-.114,.402,side*.068],[-.049,.505,side*.078],
    ],.02))
  }
}

function knight(k:Kiln) {
  seal(k,.3,.217,.74)
  k.add('glaze',porcelain([[.068,0,0,.262,.191],[.13,-.002,0,.241,.164],
    [.223,-.006,.014,.215,.157],[.274,-.013,.008,.175,.139]]))
  k.mount([.049,.201,.06],-.09,1.01,()=>horse(k,'glaze',true))
  k.mount([-.056,.213,-.083],Math.PI-.16,.83,()=>horse(k,'reverse',false))
}

function bishop(k:Kiln) {
  seal(k,.249,.254,1.16,.074)
  k.add('glaze',porcelain([[.054,0,0,.217,.223],[.147,0,0,.179,.17],[.255,0,0,.119,.112],
    [.327,0,0,.136,.112],[.367,0,0,.164,.107]]))
  for (const sign of [-1,1]) k.mount([0,0,0],sign>0?-.14:Math.PI-.14,1,()=>{
    const taller=sign>0?1:.89
    k.add(sign>0?'glaze':'reverse',porcelain([
      [.292,.029,0,.092,.087],[.392,.087,.003,.126,.102],[.524,.155,.004,.095,.113],
      [.662,.148,.009,.068,.096],[.764*taller+.07,.076,.002,.047,.071],[.861*taller+.035,.033,-.002,.008,.012],
    ],32,1.1))
    k.add('gold',cord([[.048,.349,.082],[.101,.402,.103],[.157,.512,.114],[.165,.636,.102],[.106,.758*taller+.037,.072]],.014))
  })
  // Lens is held across the aperture by its two bezels.
  k.add('gold',porcelain([[.513,0,0,.101,.031],[.538,0,0,.102,.031]],20,.65,1))
  k.add('gold',oval(0,.536,0,.079,.096,.044))
  k.add('enamel',oval(0,.536,0,.066,.083,.059))
}

function rook(k:Kiln) {
  seal(k,.333,.238,.67,.054)
  // One deep, two-colour palace vault. Its inner arch and notched roof follow
  // different curves, so the voussoirs grow wider at the shoulders.
  const course = (t:number,q:number,z:number):Point => {
    const angle=(t-.5)*Math.PI, c=Math.max(0,Math.cos(angle)), a=Math.abs(angle)
    const opening=.145+.29*c+.065*c**6
    const merlon=.053*Math.exp(-((a-1.04)**4)/.0009)
    const roof=.411+.263*c**.70+.035*c**12+merlon
    return [( .166+.154*q)*Math.sin(angle),opening+(roof-opening)*q,z]
  }
  for (const left of [true,false]) {
    const start=left?0:.5
    const slip=left?'reverse':'glaze'
    const arch=(t:number):Point[]=>{
      const u=start+t*.5
      return [course(u,0,-.143),course(u,.06,-.167),course(u,.88,-.174),course(u,1,-.148),
        course(u,1,.148),course(u,.88,.174),course(u,.06,.167),course(u,0,.143)]
    }
    k.add(slip,band(arch,32))
    for(const face of [-1,1]){
      const path=(q:number,z:number):Point[] => Array.from({length:17},(_,i)=>course(start+.5*i/16,q,face*z))
      k.add('gold',cord(path(.12,.169),.009))
      k.add(slip,cord(path(.27,.174),.016))
      k.add(slip,cord(path(.76,.176),.011))
    }
    k.mount([0,0,0],left?Math.PI:0,1,()=>{
      k.add(slip,porcelain([[.032,.237,0,.094,.197],[.095,.238,0,.097,.203],[.181,.23,0,.079,.185],
        [.275,.236,0,.073,.171],[.386,.251,0,.063,.16],[.442,.263,0,.043,.143]],16,.56))
      for (const face of [-1,1]) k.add(slip,cord([[.233,.064,face*.204],[.23,.125,face*.199],
        [.231,.22,face*.185],[.248,.352,face*.171]],.014))
    })
  }
  const keystone=(t:number):Point[]=>{
    const u=.471+.058*t
    return [course(u,-.012,-.152),course(u,.06,-.18),course(u,.92,-.184),course(u,1.025,-.152),
      course(u,1.025,.152),course(u,.92,.184),course(u,.06,.18),course(u,-.012,.152)]
  }
  k.add('gold',band(keystone,10))
}

function mantle(k:Kiln, broad:number) {
  seal(k,broad,.228,.83,.076)
  for(const side of [-1,1]) k.mount([0,0,0],side<0?Math.PI:.0,1,()=>{
    k.add(side>0?'glaze':'reverse',porcelain([
      [.053,.055,0,broad*.69,.185],[.121,.065,-.012,broad*.69,.165],
      [.234,.057,.008,broad*.58,.122],[.333,.036,.037,broad*.40,.094],[.424,.033,.046,broad*.32,.083],
    ],32))
    k.add('gold',cord([[.086,.057,.167],[.107,.153,.144],[.087,.265,.135],[.057,.367,.127]],.012))
  })
}
function queen(k:Kiln) {
  mantle(k,.288)
  k.add('glaze',porcelain([[.345,0,0,.097,.092],[.437,0,0,.145,.133],[.51,0,0,.164,.148]],32))
  // Five convex rays grow out of a narrow headband. Gaps between the tips
  // remain open all the way through to the concave lunar diadem behind them.
  k.add('gold',porcelain([[.465,0,0,.148,.133],[.498,0,0,.17,.153],[.53,0,0,.175,.155]],32))
  for(let i=-2;i<=2;i++) k.mount([0,0,0],i*.583,1,()=>{
    const tip=.934-.036*Math.abs(i)
    k.add('glaze',porcelain([[.492,0,.122,.056,.038],[.576,0,.167,.065,.046],
      [.671,0,.213,.070,.044],[.738,0,.248,.06,.036],[tip-.063,0,.278,.038,.024],[tip,0,.289,.003,.007]],24,.92))
    k.add('gold',cord([[0,.542,.189],[0,.643,.244],[0,.72,.273],[0,tip-.099,.289],[0,tip-.048,.30]],.011))
  })
  function crescent(t:number,edge:boolean):Point[] {
    const a=Math.PI+(t-.5)*Math.PI*1.07
    const horn=Math.abs(t-.5)*2
    const y=.692+.205*horn**2.1, lower=.49+.376*horn**2.4
    const lip=.262+.055*horn, root=.145+.16*horn**2
    const radial=(r:number,h:number):Point=>[Math.sin(a)*r,h,Math.cos(a)*r*.92]
    return edge?[radial(lip-.025,y-.018),radial(lip-.021,y+.004),radial(lip+.002,y+.004),radial(lip+.005,y-.023)]:
      [radial(root-.022,lower),radial(lip-.025,y),radial(lip,y),radial(root+.011,lower)]
  }
  k.add('reverse',band(t=>crescent(t,false),56))
  k.add('gold',band(t=>crescent(t,true),56))
  k.add('gold',oval(0,.598,.191,.056,.062,.035))
  k.add('enamel',oval(0,.598,.22,.044,.048,.021))
}

function visage(k:Kiln, slip:Finish) {
  // Section rings sculpt a forehead, a cheek ridge and a receding chin.
  k.add(slip,porcelain([
    [.38,.012,0,.09,.10],[.444,.045,.003,.125,.119],[.506,.067,.004,.145,.150],
    [.577,.063,0,.156,.164],[.642,.051,-.004,.161,.161],[.722,.036,0,.151,.147],
    [.767,.018,0,.123,.13],[.80,.012,0,.081,.108],
  ],32,.95))
  k.add(slip,porcelain([
    [.513,.196,0,.020,.030],[.538,.215,0,.044,.05],[.57,.224,0,.051,.042],
    [.612,.202,0,.04,.033],[.661,.176,0,.036,.034],[.685,.162,0,.026,.026],
  ],24))
  k.add('reverse',cord([[.185,.486,-.045],[.203,.49,-.018],[.209,.486,0],[.204,.49,.02],[.185,.486,.047]],.011))
  for(const s of [-1,1]){
    k.add('incision',cord([[.181,.611,s*.039],[.18,.604,s*.078],[.154,.606,s*.119]],.011))
    k.add(slip,cord([[.187,.638,s*.035],[.189,.637,s*.073],[.168,.637,s*.101],[.151,.631,s*.12]],.022))
    k.add('gold',cord([[.111,.697,s*.125],[.083,.744,s*.147],[.036,.756,s*.147]],.012))
    k.add(slip,oval(-.008,.58,s*.153,.035,.058,.021))
  }
}
function king(k:Kiln) {
  seal(k,.323,.252,.68)
  k.add('glaze',porcelain([[.07,0,0,.267,.202],[.13,0,0,.312,.191],[.21,-.005,0,.281,.169],
    [.28,-.006,0,.213,.143],[.34,.001,0,.113,.113],[.47,0,0,.119,.117]],32,.78))
  for(const s of [-1,1]) k.mount([0,0,0],s>0?.78:Math.PI+.78,1,()=>{
    k.add('reverse',porcelain([[.089,.146,-.02,.115,.166],[.16,.155,-.008,.136,.136],
      [.237,.13,.003,.092,.126],[.31,.071,.013,.051,.107],[.347,.045,.022,.029,.079]],28))
    k.add('gold',cord([[.018,.127,.21],[.087,.18,.20],[.125,.222,.172],[.121,.264,.136],[.075,.317,.112]],.017))
    k.mount([0,s>0?0:-.012,0],0,1,()=>visage(k,s>0?'glaze':'reverse'))
  })
  const coronet=(t:number,trim:boolean):Point[]=>{
    const a=t*tau,r=(x:number,y:number):Point=>[x*Math.sin(a)*1.09,y,x*Math.cos(a)*.86]
    const tooth=(n:number,spread:number)=>Math.max(0,1-Math.abs(Math.atan2(Math.sin(a-n),Math.cos(a-n)))/spread)
    const crest=.791+.246*tooth(.91,.72)+.12*tooth(2.88,.63)+.079*tooth(5.02,.68)
    return trim?[r(.157,crest-.032),r(.157,crest+.003),r(.181,crest+.005),r(.185,crest-.032)]:
      [r(.123,.705),r(.154,crest),r(.18,crest),r(.177,.759),r(.157,.705)]
  }
  k.add('reverse',band(t=>coronet(t,false),80))
  k.add('gold',band(t=>coronet(t,true),80))
  k.add('enamel',oval(.113,.773,.105,.037,.04,.028))
}

export const sculpture:SculptureFactory=(kind,white,style)=>{
  const k=new Kiln()
  const build=[pawn,knight,bishop,rook,queen,king][kind-1]
  build(k)
  return k.fire(white,white?style.white:style.black)
}
