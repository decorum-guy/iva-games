import type { CastData } from './carving';
import type { Passage, Route } from './resort';
import type { World } from './voyage';

export const site=(w:Passage)=>[w.leg,w.seed,w.route,w.lesson,w.inherited].join('/');

/** Prepare both exits once the lock has shut. No hidden game state, no advance
 * vote and a fully synchronous fallback for a fresh join or absent workers. */
export class Studio {
  private worker?:Worker;
  private desired=new Map<string,CastData[]|null>();
  private disabled=false;
  private vote='';
  // Only the two first rooms have invariant scenery. The actual cargo,
  // contacts and water always come from the chosen seed.
  prepareStart(){
    if(this.vote==='menu')return;
    this.request('menu',[true,false].map(lesson=>({
      leg:0,seed:0,route:1,open:false,inherited:false,elapsed:0,lesson,
    })));
  }
  warm(w:World){
    const lesson=w.lesson&&w.leg===0;
    if(!lesson&&w.phase!=='vote')return;
    const token=[site(w),w.open].join('/');
    if(this.vote===token)return;
    const routes:Route[]=lesson?[1]:[-1,1];
    this.request(token,routes.map(route=>({
      leg:lesson?2:w.leg+1,seed:lesson?223:w.seed,route,inherited:lesson?false:w.open,
      open:false,elapsed:0,lesson,
    })));
  }
  private request(token:string,plans:Passage[]){
    if(this.disabled||typeof Worker==='undefined')return;
    this.vote=token;
    this.desired.clear();
    try{
      if(!this.worker){
        const worker=new Worker(new URL('./studio.worker.ts', import.meta.url),{type:'module'});
        worker.onmessage=(event:MessageEvent<{key:string;data:CastData[]}>)=>{
          const {key,data}=event.data;
          if(this.desired.has(key))this.desired.set(key,data);
        };
        worker.onerror=()=>{this.disabled=true;this.close();};
        this.worker=worker;
      }
      for(const plan of plans){
        const key=site(plan);
        this.desired.set(key,null);
        this.worker.postMessage({key,plan});
      }
    }catch{this.disabled=true;this.close();}
  }
  take(w:Passage){
    const key=this.vote==='menu'&&w.leg===0?site({...w,seed:0}):site(w);
    const data=this.desired.get(key);
    this.desired.clear();
    this.vote='';
    return data??undefined;
  }
  close(){
    this.worker?.terminate();this.worker=undefined;this.desired.clear();this.vote='';
  }
}
