import { architecture } from './architecture';
import { Pattern } from './carving';
import { scene, type Passage } from './resort';

// No match data crosses the worker boundary. Only immutable geometry is returned.
self.onmessage=(event:MessageEvent<{key:string; plan:Passage}>)=>{
  const {key,plan}=event.data;
  const pattern=new Pattern();
  architecture(plan,scene(plan),pattern,()=>{});
  const data=pattern.finish();
  const transfer=data.flatMap(shape=>[shape.p.buffer,shape.n.buffer,shape.c.buffer,shape.f.buffer,shape.idx.buffer]);
  self.postMessage({key,data},{transfer:transfer as ArrayBuffer[]});
};
