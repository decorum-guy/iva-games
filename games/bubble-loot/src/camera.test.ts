import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Lens } from './camera';
import { scene } from './resort';
import { voyage } from './voyage';

describe('album camera',()=>{
  it('keeps the entire group inside the print with room above the fish and below the fins',()=>{
    const w=voyage([{name:'I',bot:false},{name:'II',bot:false}],3442566082);
    const s=scene(w), lens=new Lens();
    lens.resize(800,500);
    // Hoisted gramophone, upright piano with a second diver, wide duet.
    for(const [x,y,z,dx,dy,dz] of [
      [-7.3,.01,-.51,1.8,3.98,2.38],
      [-1.4,2.1,-.38,2.3,6.12,2.78],
      [.2,-5.15,-.67,5.62,2.41,2.17],
    ]) {
      const area=new Box3(new Vector3(x,y,z),new Vector3(x+dx,y+dy,z+dz));
      lens.aim('photo',w,s,0,0,false,area);
      for(const x of [area.min.x,area.max.x])for(const y of [area.min.y,area.max.y]){
        for(const z of [area.min.z,area.max.z]){
          const pixel=lens.project({x,y},z);
          expect(Math.abs(pixel.x-400)).toBeLessThanOrEqual(360.001);
          expect(Math.abs(pixel.y-250)).toBeLessThanOrEqual(225.001);
        }
      }
      expect(lens.span).toBeLessThan(8);
    }
  });
});
