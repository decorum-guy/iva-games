import { describe, expect, it } from 'vitest';
import { HZ } from './contact';
import { Box3, Matrix4, Vector3 } from 'three';
import { Glaze } from './glaze';
import { Net } from './net';
import { MOUTH, scene } from './resort';
import { step } from './dive';
import { embark, load, still, voyage } from './voyage';
import { winch } from './winch';
import { receipt, balance } from './words';

function performance() {
  const w=voyage([{name:'I',bot:false},{name:'II',bot:false}],223);
  embark(w,2,1,false);
  for(const d of w.crew) Object.assign(d,{x:d.seat?1.37:-1.37,y:1.06});
  for(let i=0;i<453;i++)step(w,[{...still(),fish:i===1},{...still(),fish:i===181}]);
  return w;
}

describe('the shared receipt and the visible winch',()=>{
  it('charges once at the centre, then pulls up the actual low corner at full size',()=>{
    const w=performance();
    expect(w.sales).toHaveLength(0);
    expect(w.bank).toBe(0);
    step(w,[still(),still()]);
    expect(w.tick).toBe(454);
    expect(w.bank).toBe(7);
    expect(receipt('ru','piano',7)).toBe('Рояль · +7 в общую кассу');
    expect(balance('ru',w)).toContain('161');
    const sale=w.sales[0];
    const start=winch(sale,454);
    expect(start.y).toBeCloseTo(sale.y);
    expect(start.a).toBeCloseTo(sale.a);
    expect(start.x).toBeCloseTo(sale.x);
    let heel=start.y-start.height;
    for(let i=455;i<=482;i++){
      const load=winch(sale,i);
      expect(load.scale).toBe(1);
      expect(load.y-load.height).toBeGreaterThan(heel);
      heel=load.y-load.height;
      if(i>=474)expect(heel).toBeGreaterThan(MOUTH+.19);
      step(w,[still(),still()]);
    }
    expect(w.sales).toHaveLength(1);
    expect(w.bank).toBe(7);
  });
  it('keeps the side latch behind a passing safe and the lines on the moving hoop',()=>{
    const w=performance(),glaze=new Glaze(),net=new Net(glaze);
    try{
      const s=scene(w);
      let turn=0;
      for(let t=453;t<=519;t+=3){
        while(w.tick<t)step(w,[still(),still()]);
        net.update(w,s,0,t/HZ);
        net.root.updateMatrixWorld(true);
        // z = -.588 is the back of the deepest model, measured on the two tubs.
        for(const m of [net['rack'],...net['pawls']]){
          expect(new Box3().setFromObject(m,true).max.z).toBeLessThan(-.648);
        }
        const basket=net['net'];
        for(const {wheel,cord,eye} of net['hoists']){
          const point=new Vector3().fromBufferAttribute(basket.geometry.getAttribute('position'),eye);
          const joint=new Vector3(0,0,1).applyMatrix4(cord.matrixWorld);
          expect(joint.distanceTo(point.applyMatrix4(basket.matrixWorld))).toBeLessThan(1e-5);
          turn=Math.max(turn,Math.abs(wheel.rotation.z));
        }
      }
      expect(turn).toBeGreaterThan(1);
      expect(w.bank).toBe(7);
    }finally{
      net.close();glaze.close();
    }
  });
  it('lets a safe in from either side without the lip or cords piercing its case',()=>{
    const glaze=new Glaze(),net=new Net(glaze);
    // Within the rounded safe body in furniture.ts. Test in local space:
    // a world-axis box would report a hit even outside a tilted door.
    const shell=new Box3(new Vector3(-.96,-.36,-.48),new Vector3(.96,.665,.48));
    const point=new Vector3();
    try{
      for(const side of [-1,1]){
        const w=voyage([{name:'I',bot:false},{name:'II',bot:false}],223);
        const s=scene(w);
        // Aquapark at tick 56307 relative to the mouth, then its mirror.
        const b=load({kind:'safe',id:303},s.nets[0]+side*1.3802,8.4973);
        Object.assign(b,{a:-side*1.6494,vx:-side*1.51,vy:.45,w:side*.11});
        w.cargo=[b];
        for(let t=0;t<=70;t++){
          if(t)step(w,[still(),still()]);
          if(t<=1)expect(w.bank).toBe(t*7);
          const pose=t?winch(w.sales[0],w.tick):{...b,scale:1,z:0};
          const local=new Matrix4().makeRotationZ(pose.a).scale(new Vector3().setScalar(pose.scale))
            .setPosition(pose.x,pose.y,pose.z).invert();
          net.update(w,s,0,t/HZ);
          net.root.updateMatrixWorld(true);
          for(const mesh of [net['hoop'],net['net']]){
            const into=local.clone().multiply(mesh.matrixWorld);
            const vertices=mesh.geometry.getAttribute('position');
            let pierced=false;
            for(let i=0;i<vertices.count&&!pierced;i++){
              pierced=shell.containsPoint(point.fromBufferAttribute(vertices,i).applyMatrix4(into));
            }
            expect(pierced,`side ${side}, tick ${t}`).toBe(false);
          }
        }
        expect(w.sales).toHaveLength(1);
        expect(w.bank).toBe(7);
      }
    }finally{
      net.close();glaze.close();
    }
  });
  it('keeps the approved lift at the same time and pose at 30, 60 and 120 fps',()=>{
    const w=performance();
    step(w,[still(),still()]);
    const sale=w.sales[0];
    for(const i of [1,3,7,10,14,21,26,34]){
      const frames=[30,60,120].map(fps=>winch(sale,sale.tick+Math.round(i/30*fps)*HZ/fps));
      expect(frames[0]).toEqual(frames[1]);
      expect(frames[1]).toEqual(frames[2]);
    }
  });
});
