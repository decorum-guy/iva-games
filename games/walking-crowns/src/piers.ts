import { permanent, spans } from './valley';
import type { Span } from './model';

/** Mount the builders' arch beside the deck, including bridges that will
 * appear later. The two central parade piers share a narrow channel and
 * alternate along its length. None of these props changes walkable space. */
function berths(layout:number){
  const decks=spans(layout);
  const all=[...decks,...permanent(layout)];
  return decks.map(b=>{
    const room=(side:number)=>{
      let free=Infinity;
      for(const other of all)if(other.z===b.z&&(other.x-b.x)*side>0)
        free=Math.min(free,Math.abs(other.x-b.x)-(other.width+b.width)*.5);
      return free;
    };
    const outside=Math.sign(b.x);
    const side=room(outside)>=3.4||room(outside)>=room(-outside)?outside:-outside;
    const space=room(side), tight=space<3.4;
    return {
      x:side*(b.width/2+(tight?space*.5:1.591)),
      z:tight?Math.sign(b.x)*1.24:-.39,
      yaw:side*(tight?-.26:-.191), side,
      scale:tight?Math.min(.93,(space-.301)/2.58):1, tight,
    };
  });
}
const charts=[0,1,2].map(berths);
export const pier=(layout:number,b:Span)=>charts[layout][b.index];
