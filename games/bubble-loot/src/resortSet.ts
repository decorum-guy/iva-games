import { Carving, brass, copper, glow, ink, leaf, mint, type Ink, type XYZ } from './carving';
import { auditorium } from './auditorium';
import { arcades, beach, flat, moss, out, pair, stone } from './hotel';
import { aquapark, laundry, type Hang } from './hydraulics';
import { kitchen, penthouse } from './upper';
import { HZ } from './contact';
import type { Passage, Scene } from './resort';

const {sin,cos}=Math;

/** The raised duct is behind the playing plane. Its moving chevrons are the
 * beacons of the shortcut, pit lift and the previous room's saved stream. */
function duct(a:Carving,hang:Hang,x:number,y:number,h:number,style:'memory'|'jet'|'lift') {
  const rim:Ink=style==='memory'?leaf:style==='lift'?brass:moss;
  const z=style==='lift'?-2.27:-2.93;
  const base=y-h;
  if(style!=='jet'){
    for(const i of pair) {
      a.rod(stone,[x+i*.626,y,z],.086,h*2);
      for(let j=0;j<h-.25;j++)a.ring(rim,[x+i*.626,base+.5+2*j,z],.112,.033,out,12);
    }
    a.box(copper,[x,base+.136,z],[1.588,.342,.579],.058);
    for(let i=-4;i<=4;i++)a.rod(ink,[x+i*.147,base+.322,z],.064,.141,undefined,.074,8);
    a.rod(rim,[x,base+.237,z+.302],.045,1.718,flat);
  }
  const glyphs=a.part();
  const n=Math.max(2,Math.round(h*.68));
  for(let i=0;i<n;i++) {
    const bottom=i*(h*2-.55)/n;
    for(let j=0;j<2;j++) {
      const col=style==='memory'?(j?glow:leaf):j?mint:moss;
      const py=bottom+j*.18;
      const pts:XYZ[]=[[-.326,py,0],[0,py+.182,0],[.326,py,0]];
      glyphs.pipe(col,pts,.035,6,6);
    }
  }
  hang(glyphs,[x,base,z+.069],(m,w,s)=>{
    const standBy=style==='lift'&&s.warning>0;
    m.visible=standBy||s.streams.some(j=>j.style===style);
    if(!m.visible)return;
    const t=w.elapsed/HZ;
    const v=(t*.647)%1;
    const taper=sin(v*Math.PI)**.38;
    m.scale.x=standBy?(.64+.37*cos(t*8)):.58+.42*taper;
    m.scale.z=.59+.71*taper;
    m.position.y=base+.13+v*((h*2-.55)/n-.08);
  });
  const lamp=a.part();
  for(let j=0;j<6;j++)lamp.ball(j%2?glow:mint,[(j-2.5)*.212,0,0],.062,undefined,8);
  hang(lamp,[x,base+.261,z+.34],(m,w,s)=>{
    m.visible=s.streams.some(j=>j.style===style)||(style==='lift'&&s.warning>0&&sin(w.tick*.14)>0);
  });
}

export function resortSet(a:Carving,w:Passage,s:Scene,hang:Hang) {
  switch(w.leg){
    case 0:beach(a);break;
    case 1:laundry(a,w,hang);break;
    case 2:
      auditorium(a);
      duct(a,hang,-w.route*5.85,3.85,4.05,'lift');
      break;
    case 3:aquapark(a,hang);break;
    case 4:kitchen(a,w,hang);break;
    case 5:penthouse(a,hang);break;
  }
  if(!w.lesson){
    arcades(a,s.floor,w.leg);
    duct(a,hang,0,s.floor*.502,-s.floor*.485,'jet');
    const memory=s.streams.find(j=>j.style==='memory');
    if(memory)duct(a,hang,memory.x,memory.y,memory.ry,'memory');
  }
  return a;
}
