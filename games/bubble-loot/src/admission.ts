import { SessionError, type StartMatchContext, type StartMatchRequest } from '@iva-games/session-kit';
import { CONTENT, RULES, type Controls, type Edge } from './wire';
import type { Target } from './voyage';

export function invalid():never {
  throw new SessionError('INVALID_INPUT','Проверьте параметры погружения');
}
function fields(raw: unknown, names: string[]) {
  if(!raw || typeof raw!=='object' || Array.isArray(raw) || Object.keys(raw).some(k=>!names.includes(k))) invalid();
  return raw as Record<string,unknown>;
}
function int(n: unknown, lo=0, hi=Number.MAX_SAFE_INTEGER):number {
  if(typeof n!=='number'|| !Number.isSafeInteger(n) || n<lo || n>hi) invalid();
  return n;
}
function axis(x: unknown) {
  if(typeof x!=='number'||!Number.isFinite(x)||Math.abs(x)>1) invalid();
  return x;
}
function target(raw: unknown):Target {
  const b=fields(raw,['id','hand']);
  return {id:int(b.id,1,554),hand:int(b.hand,0,1)};
}

export function controls(raw:unknown) : Controls {
  const c=fields(raw,['x','y','leg','phase','tick','paid','rest','edges']);
  if(c.phase!=='dive' && c.phase!=='vote' && c.phase!=='result') invalid();
  if(typeof c.rest!=='boolean'|| !Array.isArray(c.edges)|| c.edges.length>12) invalid();
  const edges:Edge[]=[];
  for(const entry of c.edges) {
    const e=fields(entry,['no','x','y','fish','stroke','aim','ping']);
    const edge:Edge={no:int(e.no,(edges.at(-1)?.no??0)+1),x:axis(e.x),y:axis(e.y)};
    if(e.fish===true && e.stroke===undefined && e.ping===undefined){
      edge.fish=true;
      if(e.aim!==undefined)edge.aim=target(e.aim);
    }else if(e.stroke===true && e.fish===undefined && e.ping===undefined && e.aim===undefined) {
      edge.stroke=true;
    }else if(e.ping!==undefined && e.fish===undefined && e.stroke===undefined && e.aim===undefined) {
      edge.ping=e.ping===true?true:target(e.ping);
    }else invalid();
    edges.push(edge);
  }
  return {x:axis(c.x),y:axis(c.y),leg:int(c.leg,0,5),phase:c.phase,tick:int(c.tick),
    rest:c.rest,paid:int(c.paid,0,192),edges};
}

export function settings(raw:unknown={}) {
  fields(raw,[]);
  return {};
}

export function admit(input:StartMatchRequest, context?:StartMatchContext) {
  if(!input.roomId||!input.startCommandId||input.rulesVersion!==RULES||input.contentVersion!==CONTENT) invalid();
  settings(input.settings);
  const roster=[...input.participants].sort((a,b)=>a.seatIndex-b.seatIndex);
  const n=roster.length;
  if(n<2||n>4||new Set(roster.map(p=>p.seatIndex)).size!==n||
    new Set(roster.map(p=>p.participantId)).size!==n)invalid();
  const players:(string|null)[]=[];
  const crew=roster.map(p=>{
    int(p.seatIndex,0,3);
    if(!p.participantId || typeof p.displayName!=='string')invalid();
    const c=p.controller;
    if(c.kind==='bot') {
      if(p.playerId!==null || !['easy','normal','hard'].includes(c.difficulty))invalid();
    }else if(c.kind!=='human'||!p.playerId||p.playerId!==c.playerId||players.includes(p.playerId))invalid();
    players.push(p.playerId);
    return {name:p.displayName.slice(0,64),bot:c.kind==='bot'};
  });
  const host=context?.hostPlayerId??input.hostPlayerId??players.find(Boolean);
  if(!host||!players.includes(host))invalid();
  return {crew,players,host,levels:roster.map(p=>p.controller.kind==='bot'?p.controller.difficulty:'normal')};
}
