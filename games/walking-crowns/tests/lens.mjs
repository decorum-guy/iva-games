import assert from 'node:assert/strict';
import {Lens} from '../src/camera.ts';
import {createWorld,step} from '../src/rules.ts';
import {landmarks,pickBridge,tour} from '../src/panorama.ts';
import {HZ,stop} from '../src/model.ts';
import {field,line,east,north,south} from './scenes.ts';

// Check both shoes and crown against the actual centre strips occupied by
// the clock and the receipt for the current street. Include a stop, transfer
// of the crown under motion, and a second run in the opposite direction.
let total=0;
const bad=[];
for(const [width,height,top,bottom] of [
  [1366,768,62,81],[1090,615,62,81],[915,396,43,56],[640,360,43,56],[375,660,43,60],[320,552,43,60],
]){
  const issues=[];
  for(const first of [north,south])for(const onCorner of [true,false])for(let n=1;n<=7;n++){
    const lens=new Lens();lens.resize(width,height);
    const w=field();
    line(w,0,-22,-first.z*7,onCorner?east:first,Array.from({length:n},(_,i)=>i%3));
    line(w,1,22,9,north,[0]);
    const second=first===north?south:north;
    let worst=0,frame=-1;
    for(let i=0;i<220;i++){
      const cmd=i<90?first:i===106?{...second,flip:true}:i>=106&&i<199?second:stop;
      step(w,[cmd,stop]);
      lens.update(w,0,1/HZ,false);
      const row=w.streets[0].row;
      for(const h of [row[0],row.at(-1)]){
        const crown=lens.project({...h,z:h.z-.43},h===row[0]?2.92:2.08);
        const shoe=lens.project({...h,z:h.z+.698},0);
        const overlap=Math.max(top-crown.z,shoe.z-height+bottom);
        if(overlap>worst){worst=overlap;frame=i;}
        total++;
      }
    }
    if(worst>.1)issues.push([onCorner?1:0,first.z,n,frame,Math.ceil(worst)]);
  }
  if(issues.length)bad.push([width,issues]);
}
if(bad.length)console.log(JSON.stringify(bad));
assert.equal(bad.length,0);

// Night crossing on seed 1227. The old owner runs alongside the saved
// street all the way to the gate. The last observatory sidesteps 1.34 m.
// Its boots must remain above the price and, in portrait, both thumb areas.
for(const [width,height,bottom] of [[1366,768,81],[640,360,56],[375,660,157],[320,552,157]]){
  const w=field(),camera=new Lens();
  camera.resize(width,height);
  const a=line(w,0,-22,14,north,[1,1,0,2]);
  line(w,1,-21.5,15,north,[1,0]);
  const poses=new Map([[a.row.at(-1).id,{x:0,z:1.34}]]);
  const worst=[];
  for(let i=0;i<94;i++){
    step(w,[north,north]);
    camera.update(w,0,1/HZ,false,'valley',undefined,poses);
    const tail=a.row.at(-1);
    const shoe=camera.project({...tail,z:tail.z+1.34+.698});
    const tip=camera.project({...a.row[0],z:a.row[0].z-.43},2.92);
    worst.push(shoe.z-height+bottom,43-tip.z);
  }
  assert(Math.max(...worst)<.1,'the drawn shoes or crown overlap the HUD at '+width+' by '+Math.max(...worst).toFixed(1)+'px');
}
console.log('Both ends visible through straight runs, braking, passing and turns',total);

// Two neighbours can have the same builder, even the same three families.
// Test the actual boards on a moving camera, independent of album order.
let picks=0;
for(const [width,height] of [[1366,768],[640,360],[375,660],[320,552]])for(let k=0;k<3;k++){
  const w=createWorld(4,k,k);
  w.round=5;
  w.tick=45600;
  for(const b of w.bridges){
    b.started=41000;b.opens=41090;
    b.authors=[{seat:b.gate,houses:[0,1,2].map(family=>({id:101+b.index*3+family,family}))}];
  }
  assert.equal(pickBridge(w,0,w.bridges[0]),-1);
  w.phase='result';
  const lens=new Lens();lens.resize(width,height);
  for(const seat of [0,1]) {
    const album=landmarks(w,seat);
    for(let i=0;i<album.length;i++){
      const b=album[i];
      for(const dt of [.002,.2,.9,1.81]){
        const target=tour(w,seat,i*2.39+dt,width/height,i,true);
        assert.equal(target.bridge,b.index);
        lens.update(w,seat,dt,false,'valley',target);
        for(const [x,z] of [[0,0],[1.99,2.52],[-1.99,-2.52]]){
          const p=lens.project({x:b.x+x,z:b.z+z});
          if(p.x<0||p.z<0||p.x>width||p.z>height)continue;
          assert.equal(pickBridge(w,seat,lens.onGround(p.x,p.z)),i);
          picks++;
        }
      }
    }
    assert.equal(pickBridge(w,seat,{x:0,z:13}),-1);
    assert.equal(tour(w,seat,4.7,width/height,0,true,0).bridge,undefined);
    assert.equal(tour(w,seat,4.7,width/height,0,false).bridge,undefined);
  }
  const bank=w.bridges[1];bank.started=bank.opens=-1;bank.authors=[];
  assert.equal(pickBridge(w,0,bank),-1);
}
assert(picks>1000);
console.log('Bridge taps found the author and festival on the painted tour',picks);
