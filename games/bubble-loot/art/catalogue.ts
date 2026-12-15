import { Stage } from '../src/stage';
import { step } from '../src/dive';
import { scene } from '../src/resort';
import { voyage, embark, still } from '../src/voyage';
import { PerspectiveCamera } from 'three';

const canvas=document.querySelector('canvas')!;
const stage=await Stage.mount(canvas);
const w=voyage([{name:'I',bot:false},{name:'II',bot:false}],223);
embark(w,2,1,false);
for(const d of w.crew) Object.assign(d,{x:d.seat?1.37:-1.37,y:1.06});
stage.resize(1200,800,1);
function postcard(tick:number,zoom:number,x:number,y:number){
  stage.lens.resize(1200,800);
  while(w.tick<tick){
    const a=still(), b=still();
    if(w.tick===1)a.fish=true;
    if(w.tick===181)b.fish=true;
    step(w,[a,b]);
  }
  const cast={...w,cargo:w.cargo.filter(b=>b.id===201)};
  stage.draw(cast,scene(w),0,1/60);
  const c=stage.lens.camera as PerspectiveCamera;
  c.setViewOffset(1200,800,1200*(.5-.5/zoom+x),800*(.5-.5/zoom+y),1200/zoom,800/zoom);
  stage.draw(cast,scene(w),0,0);
  const src=canvas.toDataURL('image/webp',.945);
  c.clearViewOffset();
  return src;
}
Object.assign(window,{postcard});
