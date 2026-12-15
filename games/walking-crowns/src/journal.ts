import { RULES, type World } from './model';
import { pilot, type Level, type Pilot } from './pilot';
import { createWorld, valid } from './rules';
import { tr, type Language } from './emblems';
import type { Visitor } from './wire';

export type Preferences = {count:number; level:Level; mute:boolean; reduced:boolean};
export type Solo = { rules:string; level:Level; match:string; w:World; pilots:Pilot[] };
const key='iva.walking-crowns.';
const levels=['easy','normal','hard'];
const fresh=()=>crypto.getRandomValues(new Uint32Array(1))[0];

function read<T>(slot:string):T|undefined {
  try {
    const raw=localStorage.getItem(key+slot);
    return raw?JSON.parse(raw):undefined;
  }catch{return;}
}
function write(slot:string,data:unknown) {
  try {localStorage.setItem(key+slot,JSON.stringify(data));return true;}catch{return false;}
}
export function preferences():Preferences {
  const values=read<Preferences>('preferences');
  return {
    count:values&&[2,3,4].includes(values.count)?values.count:3,
    level:values&&levels.includes(values.level)?values.level:'normal',
    reduced:typeof values?.reduced==='boolean'?values.reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
    mute:!!values?.mute,
  };
}
export function remember(options:Preferences){write('preferences',options);}
export function visitors(lang:Language,count:number): Visitor[] {
  const names=lang==='ru'?['Вы','Булка','Финик','Слива']:['You','Bun','Date','Plum'];
  return names.slice(0,count).map((name,i)=>({name,bot:i!==0}));
}
export function createSolo(prefs:Preferences,old?:Solo,repeat=false):Solo {
  const level=old?.level??prefs.level;
  const seed=old&&repeat?old.w.seed:fresh();
  const layout=old?(repeat?old.w.layout:(old.w.layout+1)%3):undefined;
  const w=createWorld(old?.w.streets.length??prefs.count,seed,layout);
  return {rules:RULES,w,level,match:crypto.randomUUID(),pilots:w.streets.map((_,i)=>pilot(i,level))};
}
export function resumeSolo():Solo|undefined {
  const saved=read<Solo>('solo');
  if(!saved||saved.rules!==RULES)return;
  try {
    const {w,pilots}=saved;
    if(!levels.includes(saved.level)||![2,3,4].includes(w.streets.length)||pilots.length!==w.streets.length||
      !Number.isInteger(w.tick)||![0,1,2].includes(w.layout)||w.pending.length>27||
      w.events.length>24||w.bridges.length!==10||![1,2,3,4,5].includes(w.round)||!valid(w))return;
    return saved;
  }catch{return;}
}
export function saveSolo(game:Solo,replace=false) {
  if(!replace){
    const old=read<Solo>('solo');
    if(old?.rules===RULES&&(old.match!==game.match||old.w.tick>game.w.tick))return 'other';
  }
  return write('solo',game)?'ok':'error';
}
export function rivalName(p:Visitor,lang:Language) {
  const role=tr(lang)('Бот','Bot');
  if (p.bot && /^(?:Бот|Bot) [1-4]$/.test(p.name)) return role+' '+p.name.slice(-1);
  return (p.bot||p.relief?role+' · ':'')+p.name;
}
