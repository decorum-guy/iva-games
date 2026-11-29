import{describe,expect,it}from'vitest';
import{viewmodelDepth,viewmodelDepthScale,VIEWMODEL_MAX_DEPTH,VIEWMODEL_NEAR}from'../src/client/viewmodelProjection';
describe('near-companion viewmodel projection',()=>{
  it('preserves strict surface ordering instead of flattening triangles at the near plane',()=>{
    for(const clearance of [.045,.06,.12,.3,.8]){
      const scale=viewmodelDepthScale(clearance);let previous=VIEWMODEL_NEAR;
      for(let depth=.041;depth<=VIEWMODEL_MAX_DEPTH;depth+=.001){
        const projected=viewmodelDepth(depth,scale);
        expect(projected).toBeGreaterThan(previous);expect(projected).toBeLessThan(clearance-.0029);previous=projected;
      }
    }
  });
  it('leaves ordinary world depth unchanged when no retraction is needed',()=>{
    for(const depth of [.041,.1,.3,.8,1.5,2])expect(viewmodelDepth(depth,1)).toBeCloseTo(depth,12);
  });
});
