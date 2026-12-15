import { HZ, type Valley } from './model';

type Balance = { score:number; returns:number; sets:number; counts:number[] };
export type Statement = { total:boolean; coins:number; sets:number; counts:number[] };

export function delivered(w:Valley,seat:number){
  const counts=[0,0,0];
  for(const d of w.districts)if(d.seat===seat)
    for(let f=0;f<3;f++)counts[f]+=d.counts[f];
  return counts;
}

// Keep the last wallet actually seen on the road. During a pause the live
// socket can keep receiving new wallets on behalf of the substitute.
export class Receipts {
  private seen?: Balance;

  observe(w: Valley, seat:number):Statement|undefined {
    const {score,sets,returns}=w.streets[seat];
    if(this.seen?.score===score)return;
    const previous=this.seen && this.seen.score<score ? this.seen : undefined;
    const counts=delivered(w,seat);
    this.seen={score,sets,returns,counts};
    if(!score)return;

    // Let the ordinary receipt show the actual sale and the king who made
    // it. Older receipts can be entirely absent from the six-second feed.
    const coins=score-(previous?.score??0);
    if(previous && returns===previous.returns+1 && w.events.some(e=>
      e.seat===seat && e.kind==='deliver' && e.value===coins && w.tick-e.tick<=2*HZ
    ))return;

    // Totals on a fresh page, changes on return. Do not invent a former
    // king or recombine houses from separate deliveries into new sets.
    return {
      total:!previous, coins, sets:sets-(previous?.sets??0),
      counts:counts.map((n,f)=>n-(previous?.counts[f]??0)),
    };
  }
}
