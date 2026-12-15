import { describe, expect, it } from 'vitest';
import { point } from './contact';
import { step } from './dive';
import { strikeKeys } from './swimmer';
import { load, still, voyage } from './voyage';

const model=()=>voyage([{name:'I',bot:false},{name:'II',bot:false}],223);

describe('The crab at the keyboard',()=>{
  it('uses the moving keyboard frame and ignores the foot, pedals and closed tail',()=>{
    const w=model(),p=load({kind:'piano',id:201},-2.1,3.8);
    for(const angle of [0,1.36,-1.47,2.38]){
      p.a=angle;
      w.tick+=20;
      const before=w.serial;
      for(const [x,y] of [[-1.39,-.08],[-1.21,-.5],[-.03,-.35],[.64,.49]]) strikeKeys(w,p,point(p,x,y));
      expect(w.serial).toBe(before);
      for(let i=0;i<13;i++){
        w.tick+=20;
        const at=point(p,-.751+(i-6)*.0834,.265);
        strikeKeys(w,p,at);strikeKeys(w,p,at);
        const cue=w.cues.at(-1)!;
        expect(cue.type).toBe('note');
        expect(cue.serial).toBe(before+i+1);
        expect((1-cue.size)*12).toBeCloseTo(i);
      }
    }
  });

  it.each([true,false])('sounds one key for a falling ring, piano first = %s',pianoFirst=>{
    const w=model();
    const p=load({kind:'piano',id:201},0,1.45);
    const buoy=load({kind:'buoy',id:231},-.751,0);
    buoy.y=p.y+p.hy+buoy.hy+.002;
    buoy.vy=-1.9;
    w.cargo=pianoFirst?[p,buoy]:[buoy,p];
    w.stock=[];w.remaining=2;
    step(w,[still(),still()]);
    expect(w.cues.filter(c=>c.type==='note')).toMatchObject([{cargo:201,size:.5}]);
    expect(w.cues.filter(c=>c.type==='bump')).toHaveLength(1);
    expect(w.bank).toBe(0);
  });
});
