import { body, HZ, type Gate, type Point, type Span, type Valley } from './model';
import { gates, WATER } from './valley';
import { createWorld } from './rules';
import { point } from './geometry';

export type Tour = {focus:Point; angle:number; height:number; pitch?:number; ward?:Gate; bridge?:number};
export function wards(w:Valley) {
  return ([0,1,2] as const).filter(g=>w.districts.some(d=>d.gate===g));
}
export function welcome() {
  const w=createWorld(2,0);
  w.streets.length=1;
  w.tick=10*HZ;
  w.phase='run';
  w.until=w.tick+280*HZ;
  w.free=[
    {id:2,x:-9.71,z:-.69,family:2},
    {id:3,x:-6.38,z:-.85,family:1},
  ];
  w.streets[0].row=[body({id:1,family:0},point(-8,1.08))];
  Object.assign(w.bridges[0],{opens:8,started:1,
    authors:[{seat:0,houses:[{id:4,family:0},{id:5,family:1},{id:6,family:2}]}]});
  return w;
}
export function greeting(time:number,aspect:number):Tour {
  const portrait=aspect<.97;
  const height=Math.max(5.43,portrait?6.48/aspect:9.51/aspect);
  return {
    height,pitch:portrait?27:23,
    focus:portrait?point(-8, height*.33):point(-8-height*aspect*.197, .57),
    angle:Math.sin(time*.36)*.084+.116,
  };
}

export function landmarks(w:Valley,seat:number){
  const rank=(b:Span)=> (w.episode?.span===b.index?54:0) + (b.story?.kind==='steal'?18:b.story?.kind==='save'?14:b.story?7:0)
    + (b.authors.some(p=>p.seat===seat)?5:0) + (b.passages[seat]?3:0)
    + (b.story?.seat===seat||b.story?.opponent===seat?4:0);
  return w.bridges.filter(b=>b.opens>=0).sort((a,b)=>rank(b)-rank(a)||a.index-b.index);
}

/** The tour includes the last foundations, even on the final bell.
 * Indices in the album differ from the actual bridge indices. */
export function pickBridge(w:Valley,seat:number,p?:Point) {
  if(!p||w.phase!=='result')return -1;
  return landmarks(w,seat).findIndex(b=>Math.abs(p.x-b.x)<=b.width/2 && Math.abs(p.z-b.z)<=WATER);
}

export function tour(w:Valley,seat:number,time:number,aspect:number,part:number,pan:boolean,ward?:Gate,subject?:Point,covered=.72):Tour {
  if(pan&&ward!==undefined){
    const height=Math.max(11.62,8.75/aspect);
    const angle=(ward===0?-.275:.275)+Math.sin(time*.219)*.366;
    // Keep the entire footprint above the captions including in portrait.
    const z=height*(aspect<.97?.204:.089);
    return {focus:point(gates[ward]+z*Math.sin(angle),-17.26+z*Math.cos(angle)),
      height,angle,pitch:49,ward};
  }
  const places=landmarks(w,seat);
  const event=w.highlight;
  const gate:Gate=event?.kind==='deliver'?event.gate:seat%2 as Gate;
  const span=w.phase==='result'?places[part%places.length]:
    event?.kind==='deliver'&&event.span>=0?w.bridges[event.span]:undefined;
  const district=point(gates[gate],-15.09);
  const bridge=w.phase==='result'||time<6;
  const centre:Point=subject??(span&&bridge ? span : district);
  const angle=pan?time*.163:Math.sin(time*.18)*.349;
  const portrait=aspect<.97;
  const height=pan?Math.max(14.8,20/aspect):Math.max(11.13,portrait?12/aspect:18/aspect);
  const x=portrait||pan?0:height*aspect*(covered<.65?covered*.47:.173);
  // In portrait, centre the arrival in the strip above the actual score
  // sheet. The long lens foreshortens distances at the far end of the pier.
  const up=Math.min(.403,covered*.5+.013);
  const z=portrait&&!pan?height*up/(.682-.311*up):0;
  return {focus:point(centre.x-x*Math.cos(angle)+z*Math.sin(angle),centre.z+x*Math.sin(angle)+z*Math.cos(angle)),
    angle,height,pitch:pan?53:43,bridge:pan?span?.index:undefined};
}
