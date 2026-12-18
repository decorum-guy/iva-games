// Original jointed miniatures. Y up, face towards +Z, origin at the floor.
// Call pose with absolute time in seconds. Every part is built once, outside the frame loop.
import * as T from 'three'
type P=[number,number,number]
export type Puppet={root:T.Group,head:T.Group,pose:(seconds:number,effort?:number,joy?:number)=>void}
const ink=0x291832, ivory=0xffe8be, rose=0xe87276, gold=0xffad31
const ball=new T.SphereGeometry(1,18,12)
const paints=new Map<number,T.MeshStandardMaterial>()
function paint(c:number){
 let m=paints.get(c)
 if(!m){
   m=new T.MeshStandardMaterial({color:c,roughness:c===ink?.19:c===gold?.33:.78,metalness:c===gold?.35:0})
   paints.set(c,m)
 }
 return m
}
function join(p:T.Object3D,x=0,y=0,z=0){
 const g=new T.Group();p.add(g);g.position.set(x,y,z);return g
}
function shape(p:T.Object3D,c:number,geo:T.BufferGeometry,x:number,y:number,z:number){
 const m=new T.Mesh(geo,paint(c));p.add(m);m.position.set(x,y,z);m.castShadow=true;return m
}
function dot(p:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0){
 const m=shape(p,c,ball,x,y,z);m.scale.set(w,h,d);m.rotation.z=tilt;return m
}
function curl(p:T.Object3D,c:number,r:number,...points:P[]){
 return shape(p,c,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),16,r,7,false),0,0,0)
}
function ear(p:T.Object3D,c:number,w:number,h:number,d:number){
 const path=new T.Shape()
 path.moveTo(-w,0);path.quadraticCurveTo(-w*.8,h*.7,-.12*w,h)
 path.bezierCurveTo(.15*w,h*1.1,.95*w,h*.38,w,0);path.closePath()
 return shape(p,c,new T.ExtrudeGeometry(path,{depth:d,bevelSegments:3,bevelThickness:w*.19,bevelSize:w*.15,curveSegments:7}),0,0,0)
}
const sides=[-1,1]
type Animal='mouse'|'dragon'|'cat'
function make(kind:Animal,seat:number):Puppet{
 const mouse=kind==='mouse',dragon=kind==='dragon',cat=kind==='cat'
 const accent=[0x25d4ce,0xff5856,0xffbe26,0xcd80ff][(seat-1)&3]
 const fur=mouse?0xb7a6ce:dragon?(seat===1?0x179389:0xe95c37):(seat===1?0xf78a29:0x55629b)
 const mark=mouse?0x6e5781:dragon?(seat===1?0x084d54:0xa3313c):(seat===1?0xa03928:0x272048)
 const root=new T.Group(),torso=join(root),head=join(torso,0,dragon?.79:.69,0)
 const mask=join(head,0,0,.001),tail=join(torso,.18,.21,-.12)
 const feet:T.Mesh[]=[],ears:T.Group[]=[],arms:T.Mesh[]=[]
 root.name=kind+'-'+seat
 dot(torso,fur,0,.345,0,.298,.335,.245)
 dot(torso,ivory,0,.31,.112,.206,.253,.168)
 dot(head,fur,0,0,0,cat?.494:dragon?.49:.405,dragon?.4:.37,.351)
 if(mouse){
   curl(tail,rose,.023,[0,0,0],[.35,-.1,-.12],[.405,.15,-.17],[.32,.11,-.16])
   // A folded scarf with a notched, trailing end.
   dot(torso,accent,0,.46,.025,.365,.105,.305)
   dot(torso,accent,-.28,.435,.155,.1,.104,.09)
   dot(torso,accent,-.407,.37,.09,.19,.071,.047,.46)
   dot(torso,accent,-.389,.45,.065,.16,.052,.04,-.11)
 }else if(cat){
   curl(tail,fur,.074,[0,0,0],[.32,-.05,-.04],[.446,.215,-.04],[.392,.38,-.045])
   dot(tail,ivory,.384,.394,-.041,.079,.102,.08,.53)
   for(const i of [-1,0,1]) dot(head,mark,i*.093,.272,.219-Math.abs(i)*.02,.034,i?.072:.105,.032,i*.19)
   dot(torso,accent,0,.42,.019,.34,.079,.28)
   dot(torso,gold,0,.356,.303,.076,.085,.043)
   dot(torso,ink,0,.342,.348,.039,.011,.008)
 }else{
   // A soft ruff and a contrasting ridge, both visible behind the jaw.
   for(let i=0;i<5;i++) dot(torso,ivory,0,.13+i*.08,.178,.245+.018*Math.sin(i*.9),.056,.118)
   for(let i=-1;i<=1;i++)dot(head,mark,.13*i,.345-.018*Math.abs(i),-.045,.089,.154,.1,-.36*i)
   dot(head,ivory,0,-.2,.252,.383,.18,.244)
   dot(head,fur,0,-.111,.321,.396,.193,.233)
 }
 for(const s of sides){
   feet.push(dot(torso,mouse?mark:ivory,s*.168,.091,.101,.136,.092,.183,-s*.08))
   arms.push(dot(torso,mouse?ivory:fur,s*.274,.31,.178,.091,.141,.095,s*.43))
   const a=join(head,s*(mouse?.31:.33),mouse?.235:.208,-.055);ears.push(a)
   if(mouse){
     dot(a,mark,0,0,0,.254,.266,.112)
     dot(a,0xffa892,0,0,.044,.213,.226,.083)
     dot(a,rose,0,-.04,.063,.151,.139,.074)
     dot(a,ivory,-.1,.127,.103,.038,.019,.012,.5)
   }else if(cat){
     ear(a,fur,.158,.285,.121)
     ear(a,0xf19586,.094,.174,.015).position.set(0,.026,.148)
     dot(head,mark,s*.397,-.08,.18,.062,.024,.038,.31*s)
   }else{
     const antler=join(a,0,.025,0)
     curl(antler,gold,.058,[0,0,0],[.099*s,.118,-.041],[.111*s,.291,-.113])
     dot(antler,ivory,.111*s,.29,-.113,.06,.105,.06,-s*.12)
     dot(a,fur,.125*s,-.056,-.001,.212,.091,.077,s*.43)
     dot(a,mark,.142*s,-.056,.022,.136,.048,.074,s*.43)
     dot(head,mark,s*.164,-.076,.529,.038,.023,.02,s*.35)
     curl(head,gold,.017,[.31*s,-.13,.46],[.54*s,-.19,.412],[.58*s,-.05,.315],[.522*s,-.08,.33])
     dot(head,mark,s*.227,.245,.313,.125,.043,.033,.24*s)
   }
   const x=s*(dragon?.23:mouse?.158:.206),y=dragon?.108:.042
   const pupil=join(mask,x,y,dragon?.344:.322)
   if(dragon)dot(pupil,ivory,0,0,-.041,.121,.132,.079)
   dot(pupil,ink,0,0,0,.071,.098,.057)
   dot(pupil,0xffffff,-.017,.035,.048,.023,.026,.015)
   if(!dragon){
     dot(head,0xf57972,s*(cat?.321:.253),-.066,.253,.066,.032,.024,s*.16)
     dot(head,ivory,s*.068,-.107,.306,.132,.104,.109)
     curl(head,ink,.01,[0,-.096,.422],[s*.036,-.142,.42],[s*.083,-.127,.417])
     if(cat)for(const h of [-1,1]) curl(head,ivory,.009,[s*.22,-.125,.315],[s*.366,-.123+h*.028,.308],[s*.55,-.123+h*.057,.291])
   }
 }
 if(!dragon)dot(head,mouse?ink:0x9e3951,0,-.068,.426,.068,.047,.048)
 if(mouse){
   const cap=join(head,-.029,.302,.044)
   cap.rotation.z=.115
   dot(cap,accent,0,0,0,.239,.116,.221)
   dot(cap,accent,0,-.032,.095,.266,.046,.258)
   dot(cap,gold,0,.111,0,.053,.043,.055)
   dot(cap,gold,0,.048,.201,.045,.045,.025)
 }
 const phase=seat*1.74
 function pose(t:number,effort=0,joy=0){
   const breath=Math.sin(t*3+phase),step=Math.sin(t*18+phase)*effort
   const blink=Math.max(.08,1-1.6*Math.max(0,Math.sin(t*1.51+phase+1.25)*43-42))
   for(const eye of mask.children)eye.scale.y=blink
   head.rotation.z=breath*.033+step*.055+joy*.109
   head.rotation.x=.045*Math.sin(t*2+phase)-.13*joy
   torso.scale.y=1+.016*breath-.05*Math.abs(step)+.035*joy
   torso.position.y=.045*Math.abs(step)+joy*.048
   tail.rotation.z=.22*Math.sin(t*4.4+phase)+.19*joy
   for(let i=0;i<2;i++){
     const s=sides[i]
     feet[i].position.y=.091+Math.max(0,s*step)*.091
     feet[i].position.z=.101+step*s*.092
     ears[i].rotation.z=-s*((cat?.19:.06)+.046*breath+.16*joy+.041*step)
     arms[i].rotation.z=s*(.43+.4*effort+joy*1.08)
     arms[i].position.y=.31+joy*.15-s*step*.056
   }
 }
 pose(0)
 return {root,head,pose}
}
export const mouse=(seat=1)=>make('mouse',seat)
export const dragon=(seat=1)=>make('dragon',seat)
export const cat=(seat=1)=>make('cat',seat)
