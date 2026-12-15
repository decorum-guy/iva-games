import { describe, expect, it } from 'vitest';
import { feelWater } from './actors';
import { scene, water } from './resort';

describe('the puffer reads the water at its own position',()=>{
  it('distinguishes the cross flow below the floor from the washer upstairs',()=>{
    const s=scene({leg:1,seed:3442566082,route:-1,inherited:true,open:true,elapsed:23203-11580,lesson:false});
    // The bath has passed and another catch is brushing the return duct.
    const pin={x:-7.9192,y:-2.9587}, diver={x:-7.4119,y:-3.5833};
    // The old cue sampled the water several metres above the swimmer.
    expect(water(s,diver.x,3.35).x).toBeCloseTo(-.31);
    expect(feelWater(s,1,pin).x).toBeGreaterThan(.45);
    for(let i=0;i<36;i++) {
      const x=-9+i*.5;
      for(let y=-10;y<0;y+=.5)expect(feelWater(s,1,{x,y})).toEqual(water(s,x,y));
    }
  });
  it('anticipates the opera door from either grip before the first lift',()=>{
    for(const seed of [223,225])for(const inherited of [false,true])for(const open of [false,true]){
      const s=scene({leg:2,seed,route:1,inherited,open,elapsed:160,lesson:false});
      for(const x of [-1.27,1.27]){
        const sample=feelWater(s,2,{x,y:.51});
        expect(sample.x).toBe(seed===223?-.12:.12);
        expect(sample.y).toBe(water(s,x,.51).y);
      }
    }
  });
});
