import { describe, expect, it, vi } from 'vitest';
import { voyage, finishLeg } from './voyage';
import { tick } from './crew';
import { decode, encode, Logbook, practiceCrew } from './profile';

describe('The practice berth',()=>{
  it('resumes the exact water and the intentions of ordinary bots',()=>{
    for(const n of [2,3,4]){
      const w=voyage(practiceCrew(n,'ru'),201+n);
      for(let j=0;j<327;j++)tick(w);
      const restored=decode(encode(w))!;
      expect(restored.tick).toBe(w.tick);
      for(let j=0;j<660;j++){tick(w);tick(restored);}
      expect(encode(restored)).toBe(encode(w));
      finishLeg(w);
      expect(encode(decode(encode(w))!)).toBe(encode(w));
      const broken=JSON.parse(encode(w));
      broken.w.routeLog[0]=null;
      expect(decode(JSON.stringify(broken))).toBeUndefined();
    }
  });
  it('isolates lessons and detects a newer save made in another tab',()=>{
    const store=new Map();
    vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,s:string)=>store.set(k,s),
      removeItem:(k:string)=>store.delete(k)});
    try{
      const voyageA=voyage(practiceCrew(2,'en'),675);
      const tabA=new Logbook(), tabB=new Logbook();
      expect(tabB.outdated).toBe(false);
      tabA.remember(voyageA);
      // The title or an independent lesson in B hasn't tried to write yet.
      expect(tabB.outdated).toBe(true);
      const raw=encode(voyageA);
      for(let i=0;i<20;i++)tick(voyageA);
      tabB.remember(voyageA);
      expect(tabB.state).toBe('changed');
      const lesson=voyage(practiceCrew(2,'ru'),223,true);
      tabA.remember(lesson,true);tabB.refresh();
      expect(tabB.outdated).toBe(false);
      expect(encode(tabB.saved!)).toBe(raw);
      expect(()=>encode(lesson)).toThrow();
      expect(decode(raw.replace('"goal":168','"goal":99'))).toBeUndefined();
      expect(decode(raw.substring(0,200))).toBeUndefined();
      voyageA.phase='result';
      tabA.remember(voyageA,true);
      expect(tabB.outdated).toBe(true);
      expect(new Logbook().saved).toBeUndefined();
    }finally{vi.unstubAllGlobals();}
  });
});
