export type Role = 'ruta' | 'lev';
export type Evidence = 'thumb' | 'laundry' | 'foundry' | 'seal' | 'ada' | 'ruta';
export type Phase = 'scene' | 'board' | 'proof' | 'lost' | 'ending';
export type Action = { type: 'turn'; role: Role; to: number } | { type: 'next' | 'retry' };
export interface Block { at: number; offset: number }
export interface Form {
  start: [number, number | null]; stops: number[]; blocks: Block[];
  type: Partial<Record<number, Evidence>>; press: number; limit: number;
}
export const forms: Form[] = [
  { start: [20, null], stops: [7, 17], blocks: [{at: 8, offset: 1}], type: {5:'thumb'}, press: 9, limit: 8 },
  { start: [21, 20], stops: [7,11,13], blocks: [{at: 8,offset: 2},{at: 15,offset: 3}], type: {1:'laundry',14:'foundry'}, press: 4, limit: 9 },
  { start: [20, 23], stops: [6,12,16], blocks: [{at: 8,offset: 2},{at: 10,offset: 0},{at: 18,offset: 3}], type: {2:'seal',0:'ada',14:'ruta'}, press: 4, limit: 10 },
];
export interface State {
  chapter: number; phase: Phase; page: number; turn: number; sheets: number;
  pieces: Record<Role,number|null>; blocks: Block[]; found: Evidence[]; edition: Evidence[];
  last: { role: Role; from: number; to: number; hit: number; lifted: boolean; mark?: Evidence } | null;
}
export const pageCounts = [2,2,2];
function begin(chapter: number, edition: Evidence[]): State {
  const f = forms[chapter];
  return {chapter,phase:'scene',page:0,turn:0,sheets:chapter===2 && edition.includes('foundry')?4:3,
    pieces:{ruta:f.start[0],lev:f.start[1]},blocks:f.blocks.map(b=>({...b})),found:[],edition,last:null};
}
export function fresh(){return begin(0,[]);}
export function limit(s:State){return forms[s.chapter].limit + (s.chapter===2 && s.edition.includes('laundry') ? 3 : 0);}
export function ready(s:State){return s.chapter<2 ? s.found.length>0 : s.found.includes('seal') || (s.found.includes('ada') && s.found.includes('ruta'));}
export function remainingMark(s:State,at:number):Evidence|undefined {
  const mark=forms[s.chapter].type[at];
  if (!mark || s.found.includes(mark) || (s.chapter===1 && s.found.length)) return;
  if (s.chapter===2 && (s.found.includes('seal') || (mark==='seal' && s.found.length))) return;
  return mark;
}
export function coord(at:number){return 'ABCDE'[at%5]+(5-Math.floor(at/5));}
const directions = [[1,0],[0,1],[-1,0],[0,-1]];
function ray(at:number,dx:number,dy:number){
  const cells:number[]=[];
  for(let x=at%5+dx,y=Math.floor(at/5)+dy;x>=0 && y>=0 && x<5 && y<5;x+=dx,y+=dy) cells.push(y*5+x);
  return cells;
}
export function danger(s:State, blocks=s.blocks) {
  const form=forms[s.chapter], cells=new Set<number>();
  for(const block of blocks){
    const [dx,dy]=directions[(s.turn+block.offset)%4];
    for(const at of ray(block.at,dx,dy)){
      if(form.stops.includes(at) || blocks.some(b=>b.at===at)) break;
      cells.add(at);
    }
  }
  return cells;
}
export function aim(s:State,b:Block){return ['→','↓','←','↑'][(s.turn+b.offset)%4];}
export function moves(s:State,role:Role){
  const from=s.pieces[role]; if(from===null || s.phase!=='board') return [];
  const other=s.pieces[role==='ruta'?'lev':'ruta'], stops=forms[s.chapter].stops;
  if(role==='lev') return Array.from({length:25},(_,n)=>n).filter(n=>{
    const dx=Math.abs(n%5-from%5),dy=Math.abs(Math.floor(n/5)-Math.floor(from/5));
    return dx*dy===2 && n!==other && !stops.includes(n);
  });
  const result:number[]=[];
  for(const [dx,dy] of directions) for(const n of ray(from,dx,dy)){
    if(n===other || stops.includes(n)) break;
    result.push(n); if(s.blocks.some(b=>b.at===n)) break;
  }
  return result;
}
export function advance(s:State,a:Action):State {
  if(a.type==='retry') return s.phase==='lost' ? {...begin(s.chapter,s.edition),phase:'board'} : s;
  if(a.type==='next'){
    if(s.phase==='scene') return s.page+1<pageCounts[s.chapter]?{...s,page:s.page+1}:{...s,phase:'board'};
    if(s.phase==='proof'){
      const edition=[...s.edition,...s.found];
      return s.chapter===2 ? {...s,phase:'ending',edition} : begin(s.chapter+1,edition);
    }
    return s;
  }
  if(a.type!=='turn' || !moves(s,a.role).includes(a.to)) return s;
  const blocks=s.blocks.filter(b=>b.at!==a.to), mark=remainingMark(s,a.to);
  const pieces={...s.pieces,[a.role]:a.to}, dangerCells=danger(s,blocks);
  const hit=Object.values(pieces).filter(at=>at!==null && dangerCells.has(at)).length;
  const next:State={...s,pieces,blocks,turn:s.turn+1,sheets:Math.max(0,s.sheets-hit),found:mark?[...s.found,mark]:s.found,
    last:{role:a.role,from:s.pieces[a.role]!,to:a.to,hit,lifted:blocks.length<s.blocks.length,mark}};
  if(!next.sheets) next.phase='lost';
  else if(a.to===forms[s.chapter].press && ready(next)) next.phase='proof';
  else if(next.turn>=limit(next)) next.phase='lost';
  return next;
}
export function restore(raw:string|null): {state:State; log:Action[]}|null {
  if(!raw) return null;
  try {
    const data=JSON.parse(raw);
    if(data?.v!==1 || !Array.isArray(data.log) || data.log.length>6000) return null;
    let state=fresh();
    for(const a of data.log){
      if(!a || !['next','retry','turn'].includes(a.type) || (a.type==='turn' && (!['ruta','lev'].includes(a.role)||!Number.isInteger(a.to)))) return null;
      const next=advance(state,a); if(next===state) return null; state=next;
    }
    return {state,log:data.log};
  } catch {return null;}
}
