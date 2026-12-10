import Database from 'better-sqlite3';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { BenchStore } from '../src/store';

type Stage='open'|'wal'|'schema'|'validation'|'runtime';
const injected=vi.hoisted(()=>({
  stage:null as Stage|null,error:null as Error|null,remaining:0,attempts:0,
  handles:[] as Array<{id:number;db:Database.Database}>,
  trace:[] as Array<{operation:string;id:number;timeout?:number}>,
}));

// Exercise the real store constructor and SQLite handles. Only one selected
// operation throws a deliberately synthetic error; this does not reproduce
// SQLite's native recovery race (covered separately by the real worker test).
vi.mock('better-sqlite3',async importOriginal=>{
  const actual=await importOriginal<{default:typeof Database}>();
  function fail(stage:Stage,id:number){
    if(injected.stage===stage&&injected.remaining>0){
      injected.remaining--;injected.trace.push({operation:'injected-'+stage,id});throw injected.error;
    }
  }
  return {...actual,default:new Proxy(actual.default,{
    construct(target,args,newTarget){
      const id=++injected.attempts;
      injected.trace.push({operation:'open',id,timeout:(args[1] as {timeout?:number}|undefined)?.timeout});
      fail('open',id);
      const db=Reflect.construct(target,args,newTarget) as Database.Database;
      injected.handles.push({id,db});
      return new Proxy(db,{
        get(handle,key){
          const member=Reflect.get(handle,key,handle) as unknown;
          if(typeof member!=='function')return member;
          return (...values:unknown[])=>{
            if(key==='pragma'&&values[0]==='journal_mode = WAL')fail('wal',id);
            if(key==='exec')fail('schema',id);
            if(key==='close')injected.trace.push({operation:'close',id});
            const result=Reflect.apply(member,handle,values) as unknown;
            if(key!=='prepare')return result;
            const validation=values[0]==='SELECT version FROM test_bench_schema WHERE singleton=1';
            return new Proxy(result as object,{
              get(statement,method){
                const operation=Reflect.get(statement,method,statement) as unknown;
                if(typeof operation!=='function')return operation;
                return (...parameters:unknown[])=>{
                  if(validation&&method==='get')fail('validation',id);
                  else if(!validation&&['get','all','run'].includes(String(method)))fail('runtime',id);
                  return Reflect.apply(operation,statement,parameters) as unknown;
                };
              },
            });
          };
        },
      });
    },
  })};
});

beforeEach(()=>{
  injected.stage=null;injected.error=null;injected.remaining=0;injected.attempts=0;
  injected.handles.length=0;injected.trace.length=0;
});
afterEach(()=>{
  for(const {db} of injected.handles)if(db.open)db.close();
});

for(const code of ['SQLITE_BUSY','SQLITE_BUSY_RECOVERY','SQLITE_BUSY_SNAPSHOT','SQLITE_BUSY_TIMEOUT']){
  for(const stage of ['open','wal','schema','validation'] as const){
    it(`reopens after synthetic ${code} during ${stage}, closing the failed handle first`,()=>{
      injected.stage=stage;injected.remaining=1;
      injected.error=Object.assign(new Error('Synthetic transient startup failure'),{code});
      const store=new BenchStore(':memory:');
      try{
        expect(store.all()).toEqual([]);
        expect(injected.attempts).toBe(2);
        expect(injected.trace.filter(event=>event.operation==='open').map(event=>event.timeout)).toEqual([0,0]);
        if(stage!=='open'){
          expect(injected.handles[0].db.open).toBe(false);
          const closed=injected.trace.findIndex(event=>event.operation==='close'&&event.id===1);
          const reopened=injected.trace.findIndex(event=>event.operation==='open'&&event.id===2);
          expect(closed).toBeGreaterThanOrEqual(0);expect(closed).toBeLessThan(reopened);
        }
        expect(injected.handles.at(-1)!.db.pragma('busy_timeout',{simple:true})).toBe(5000);
      }finally{store.close();}
    });
  }
}

for(const [stage,code] of [['open','EACCES'],['open','SQLITE_CANTOPEN'],['schema','SQLITE_READONLY'],['schema','SQLITE_CONSTRAINT_FOREIGNKEY'],['validation',undefined]] as const){
  it(`propagates synthetic non-BUSY ${code??'schema failure'} during ${stage} without reopening`,()=>{
    injected.stage=stage;injected.remaining=1;
    injected.error=Object.assign(new Error(code?'Synthetic non-retryable error':'Unsupported Test Bench database schema'),code?{code}:{});
    expect(()=>new BenchStore(':memory:')).toThrow(injected.error);
    expect(injected.attempts).toBe(1);
    expect(injected.handles.every(handle=>!handle.db.open)).toBe(true);
  });
}

it('does not retry or close a live store for a synthetic runtime BUSY failure',()=>{
  const store=new BenchStore(':memory:');
  try{
    injected.stage='runtime';injected.remaining=1;
    injected.error=Object.assign(new Error('Synthetic runtime contention'),{code:'SQLITE_BUSY_RECOVERY'});
    expect(()=>store.all()).toThrow(injected.error);
    expect(injected.attempts).toBe(1);
    expect(injected.handles[0].db.open).toBe(true);
    expect(store.all()).toEqual([]);
  }finally{store.close();}
});
