import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { RESOURCES } from '@iva-games/district/territorial';
import type { Resource, Stock, TerritoryHistoryEntry, TerritoryView } from '@iva-games/district/territorial';
import { ResourceIcon } from './TerritorialResources';

type Transfer = { ownerId: string; amount: number; direction: 'from-bank' | 'to-bank'; resource?: Resource; tileId?: string };
type Flight = Transfer & { id: string; x: number; y: number; dx: number; dy: number; delay: number };

function bankTransfers(entry: TerritoryHistoryEntry): Transfer[] {
  const movement = (stock: Stock | undefined, direction: Transfer['direction']) => RESOURCES.flatMap(resource => {
    const amount = stock?.[resource] ?? 0;
    return amount > 0 ? [{ ownerId: entry.actorId, resource, amount, direction }] : [];
  });
  switch (entry.kind) {
    case 'roll': return (entry.sources ?? []).map(source => ({ ...source, direction: 'from-bank' }));
    case 'discard': return entry.resources ? movement(entry.resources, 'to-bank') : entry.count ? [
      { ownerId: entry.actorId, amount: entry.count, direction: 'to-bank' },
    ] : [];
    case 'bank': return [...movement(entry.paid, 'to-bank'), ...movement(entry.received, 'from-bank')];
    case 'place': return movement(entry.received, 'from-bank');
    case 'route': case 'settle': case 'upgrade': case 'protect': case 'buy-card': return movement(entry.paid, 'to-bank');
    case 'play-card': return entry.cardKind === 'supply' ? movement(entry.received, 'from-bank') : [];
    default: return [];
  }
}

function center(element: Element | null) {
  const rect = element?.getBoundingClientRect();
  if (!rect?.width || !rect.height) return null;
  const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  return x >= 0 && x <= window.innerWidth && y >= 0 && y <= window.innerHeight ? { x, y } : null;
}

/** Animate new server-confirmed transfers. Reconnect and history catch-up stay quiet. */
export function TerritorialIncomeMotion({view,root,reduceMotion,disconnected}: {
  view: TerritoryView; root: RefObject<HTMLElement | null>; reduceMotion: boolean; disconnected: boolean;
}) {
  const previous = useRef<{match:string; revision:number; seenAt:number} | null>(null);
  const suspended = useRef(false);
  const [flights,setFlights] = useState<Flight[]>([]);
  useEffect(()=>{
    const suspend = () => { suspended.current=true; setFlights([]); };
    const visibility = () => { if (document.visibilityState !== 'visible') suspend(); };
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('offline',suspend);
    window.addEventListener('resize',suspend);
    return ()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('offline',suspend);window.removeEventListener('resize',suspend);};
  },[]);
  useEffect(()=>{
    const now=Date.now(), before=previous.current;
    previous.current={match:view.matchId,revision:view.revision,seenAt:now};
    if(disconnected||document.visibilityState!=='visible'||!navigator.onLine) { suspended.current=true;setFlights([]);return; }
    const quiet=suspended.current; suspended.current=false;
    if(reduceMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches) {setFlights([]);return;}
    if(!before||before.match!==view.matchId||quiet||now-before.seenAt>7000||before.revision>=view.revision||!root.current) return;
    const table = root.current;
    const bank = [...table.querySelectorAll<HTMLElement>('.territory-bank')].find(element => element.offsetWidth > 0);
    if (!bank) return;
    const entries=(view.history??[]).filter(entry=>entry.revision>before.revision);
    const next: Flight[]=[];
    for(const entry of entries) {
      for(const transfer of bankTransfers(entry)) {
        const slot = transfer.resource ? `[data-resource="${transfer.resource}"] .ta-resource-art` : null;
        const bankPoint = center(slot ? bank.querySelector(slot) : bank);
        const playerPoint = center(transfer.ownerId === view.you.participantId
          ? table.querySelector(slot ? `.territory-hand ${slot}` : '.territory-hand')
          : table.querySelector(`[data-player-anchor="${CSS.escape(transfer.ownerId)}"]`));
        if (!bankPoint || !playerPoint) continue;
        const [from, to] = transfer.direction === 'from-bank' ? [bankPoint, playerPoint] : [playerPoint, bankPoint];
        next.push({ ...transfer, id: `${entry.id}:${next.length}`, ...from, dx: to.x - from.x, dy: to.y - from.y, delay: Math.min(next.length * 100, 500) });
      }
    }
    if(next.length)setFlights(current=>[...current,...next].slice(-24));
  },[view,root,reduceMotion,disconnected]);
  useEffect(()=>{
    if(!flights.length)return;
    const ids=new Set(flights.map(f=>f.id));
    const timer=window.setTimeout(()=>setFlights(current=>current.filter(f=>!ids.has(f.id))),2300);
    return ()=>window.clearTimeout(timer);
  },[flights]);
  return <div className="territory-income-motion" aria-hidden="true">{flights.map(f=><span key={f.id} className="territory-income-flight" data-source-tile={f.tileId} data-resource={f.resource}
    data-direction={f.direction} data-counterparty-id={f.ownerId}
    style={{'--x':f.x+'px','--y':f.y+'px','--dx':f.dx+'px','--dy':f.dy+'px','--delay':f.delay+'ms'} as CSSProperties}
    onAnimationEnd={()=>setFlights(current=>current.filter(item=>item.id!==f.id))}>{f.resource ? <ResourceIcon resource={f.resource}/> : <span className="territory-flight-back"/>}{f.amount>1&&<b>{f.amount}</b>}</span>)}</div>;
}
