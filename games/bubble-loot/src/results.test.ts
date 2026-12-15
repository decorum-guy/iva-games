import { describe, expect, it } from 'vitest';
import { book, embark, finishLeg, voyage } from './voyage';
import { big } from './resort';
import { retry } from './words';

function log(n:number,closed=-1){
  const w=voyage(Array.from({length:n},(_,i)=>({name:String(i),bot:i>0})),1);
  for(let i=0;i<6;i++) {
    if(i)embark(w,i,i%2?1:-1,true);
    if(i!==closed)w.open=true;
    if(i!==1){
      book(w,w.cargo.find(b=>b.id===w.gateId)!,0);
      book(w,w.cargo.find(b=>!big(b.kind))!,0);
    }
    finishLeg(w);
  }
  return w;
}

describe('Rematch ideas reflect the crew’s voyage',()=>{
  it('uses the crew size for the small-finds ceiling and handles a completely empty boat',()=>{
    for(const n of [2,3,4]){
      const w=log(n);
      w.sales=w.sales.filter(s=>!big(s.kind));
      expect(retry('ru',w)).toContain(String(n*72));
      expect(retry('en',w)).toContain('safe together');
      w.sales=[];
      expect(retry('ru',w)).toContain('лампу');
    }
  });
  it('names the blocked jet, or suggests a different inherited current in a low-earning district',()=>{
    const w=log(2,1);
    expect(retry('ru',w)).toContain('Ванна на люке');
    w.routeLog[1].open=true;
    expect(retry('ru',w)).toContain('Район 2 · +0. Слева');
    w.routeLog[1].route=-1;
    expect(retry('en',w)).toContain('right jet');
    w.bank=w.goal;
    expect(retry('ru',w)).toBe('');
  });
});
