import { HZ, type Point, type Valley } from './model';
import { banner, colors, families, icon } from './emblems';
import { clamp, dist } from './geometry';
import type { Cast } from './folk';
import type { Lens } from './camera';
import { dock, rect, type Bounds } from './dock';

type Signal = { node: HTMLDivElement; stem: HTMLElement; side: number };
/** A short pennant exchange, attached to the particular runner. The two
 * silhouettes and the roof emblem identify the event with the text hidden. */
export function transfers(root: HTMLElement) {
  const signs = new Map<number,Signal>();
  function make(owner:number, buyer:number, family:number, side:number) {
    const node=document.createElement('div');
    node.className='wc-exchange';
    node.setAttribute('aria-hidden','true');
    node.style.setProperty('--former',colors[owner]);
    node.style.setProperty('--new',colors[buyer]);
    node.innerHTML='<i class="wc-thread"></i><div class="wc-duet"><span>'+banner(owner)+
      '</span><b>'+icon(families[family])+'</b><i></i><strong>'+banner(buyer)+'</strong></div>';
    root.appendChild(node);
    return {node,stem:node.firstElementChild as HTMLElement,side};
  }
  const badges:Bounds[]=[];
  function draw(w:Valley, cast:Cast, lens:Lens, at:number, reduced:boolean) {
    badges.length=0;
    const used=new Set<number>();
    const width=lens.width, height=lens.height;
    for(const mark of cast.foreground){
      const p=lens.project(mark,mark.y);
      const side=lens.project({x:mark.x+mark.radius,z:mark.z},mark.y);
      const size=dist(side,p)+3;
      badges.push(rect(p,size,size));
    }
    // Keep a gate price or a transfer badge from sitting on another
    // crown. In a packed frame the local king and tail still come first.
    for(const m of cast.otherCrowns){
      const p=lens.project(m,m.y);
      const size=dist(lens.project({x:m.x+m.radius,z:m.z},m.y),p)+3;
      if(p.x < -size || p.x>width+size || p.z < -size || p.z>height+size)continue;
      badges.push({...rect(p,size,size),rival:true});
    }
    // While scrubbing a replay, the title and player controls take the
    // place of the ordinary HUD. Leave the ownership pennants unobstructed.
    if(root.classList.contains('wc-replaying')&&w.events.some(e=>
      e.kind==='cut'&&at>=e.tick&&at-e.tick<1.215*HZ)){
      const ui=root.parentElement?.querySelectorAll<HTMLElement>('.wc-film>div,.wc-receipt');
      ui?.forEach(element=>{
        const area=element.getBoundingClientRect();
        if(area.width>0)badges.push(area);
      });
    }
    const fit=dock(width,height,badges);
    const size=clamp(Math.min(width/1080, height/695),.72,1.12);
    for(const e of w.events) {
      if(e.kind!=='cut') continue;
      const t=(at-e.tick)/(1.215*HZ);
      if(t<0 || t>=1) continue;
      const h=w.streets[e.seat].row.find(h=>h.id===e.house.id)??e.house;
      const r=cast.rigs.get(h.id);
      if(!r) continue;
      const foot: Point={x:h.x+r.x,z:h.z+r.z};
      const head=lens.project(foot,1.94+r.bounce);
      if (head.x<0||head.x>width||head.z<0||head.z>height) continue;
      let sign=signs.get(e.serial);
      if(!sign) {
        const side=head.x<width*.28?1:head.x>width*.72?-1:e.house.x<=e.at.x?-1:1;
        signs.set(e.serial,sign=make(e.opponent,e.seat,h.family,side));
      }
      const {node,stem,side}=sign;
      used.add(e.serial);
      const arc=reduced?0:Math.sin(Math.PI*t)*24;
      const goal={
        x:clamp(head.x+side*(120+arc)*size,72*size,width-72*size),
        z:clamp(head.z-(49+arc)*size,68*size,height-91*size),
      };
      const pin=fit(goal,78*size,30*size);
      const {x,z:y}=pin??goal;
      if(!pin)badges.push(rect(goal,78*size,30*size));
      const d=dist({x,z:y},head);
      node.style.left=x+'px';
      node.style.top=y+'px';
      node.style.opacity=String(Math.min(1,(1-t)*5));
      node.style.setProperty('--zoom',String(size*(1+(reduced?0:.15*Math.sin(Math.min(1,t*5)*Math.PI)))));
      stem.style.width=Math.max(0,d-9)+'px';
      stem.style.transform='rotate('+Math.atan2(head.z-y,head.x-x)+'rad)';
    }
    for (const [id,sign] of signs) if(!used.has(id)) {
      sign.node.remove(); signs.delete(id);
    }
  }
  return {draw,badges,dispose(){for(const sign of signs.values())sign.node.remove();signs.clear();}};
}
