// Convert a continuous test driver's aim to real keyboard directions.
// If rounding into a wall, try the adjacent diagonal which slides towards
// the waypoint. Never rewrite a position or a previously recorded stroke.
import { axis } from '../src/input.ts';
import { network, slide } from '../src/valley.ts';
export const keys=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
export const dirs=[[],[0],[0,1],[1],[1,2],[2],[2,3],[3],[3,0]];
export const steering=dirs.map(ids=>axis(new Set(ids.map(i=>keys[i]))));
export function direction(c,w,seat){
  if(Math.abs(c.x)+Math.abs(c.z)<.001)return 0;
  const code=Math.round(Math.atan2(c.z,c.x)*4/Math.PI);
  const index=angle=>(angle+8)%8+1,preferred=index(code);
  const h=w.streets[seat].row[0],boxes=network(w).boxes;
  const progress=i=>{
    const d=steering[i],b=slide(boxes,h,{x:d.x*.42,z:d.z*.42});
    return c.x*(b.x-h.x)+c.z*(b.z-h.z);
  };
  if(progress(preferred)>.005)return preferred;
  const a=index(code+1),b=index(code-1);
  if(progress(a)>.00001||progress(b)>.00001)return progress(a)>progress(b)?a:b;
  return preferred;
}
