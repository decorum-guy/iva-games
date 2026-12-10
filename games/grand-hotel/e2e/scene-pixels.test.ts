import { describe,expect,it } from 'vitest';
import { createRequire } from 'node:module';
import { decodeScenePng,measureScenePixels,scenePixelFailures } from './scene-pixels';
import type { PixelImage,PixelRect } from './scene-pixels';

const loadUtilities=createRequire(import.meta.url);
const {PNG}=loadUtilities('playwright-core/lib/utilsBundle') as {
  PNG:{sync:{write(image:PixelImage):Buffer}}
};
type Color=[number,number,number];
function picture(color:(x:number,y:number)=>Color,width=640,height=480):PixelImage {
  const data=Buffer.alloc(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const i=(y*width+x)*4,[r,g,b]=color(x,y);
    data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=255;
  }
  return {width,height,data};
}
function pattern(x:number,y:number):Color {
  const a=Math.floor(x/12)%5,b=Math.floor(y/12)%5;
  return [40+a*45,30+b*45,20+(a+b)%5*47];
}
function analyze(image:PixelImage,excluded:PixelRect[]=[]) {
  // All images are explicitly synthetic metric fixtures, never game evidence.
  // Encoding and decoding remain in memory throughout the test.
  return measureScenePixels(decodeScenePng(PNG.sync.write(image)),excluded);
}

describe('composited canvas technical pixel gate',()=>{
  it('accepts a varied unobstructed synthetic pattern after an in-memory PNG round trip',()=>{
    expect(scenePixelFailures(analyze(picture(pattern)))).toEqual([]);
  });
  it.each<Color>([[7,26,32],[240,240,240]])('rejects a flat field (%s,%s,%s)',(r,g,b)=>{
    const metrics=analyze(picture(()=>[r,g,b]));
    expect(metrics.colors).toBe(1);
    expect(scenePixelFailures(metrics)).toContain('Missing spatially distributed contrast edges');
  });
  it('rejects a smooth colorful gradient even though color and range thresholds pass',()=>{
    const metrics=analyze(picture((x,y)=>[Math.floor(x/639*255),Math.floor(y/479*255),Math.floor((x+y)/1118*255)]));
    expect(metrics.colors).toBeGreaterThan(16);expect(metrics.range).toBeGreaterThan(55);
    expect(scenePixelFailures(metrics)).toContain('Missing spatially distributed contrast edges');
  });
  it('rejects a flat scene when the only varied pixels belong to the excluded HUD',()=>{
    const hud={left:170,top:120,right:470,bottom:360};
    const image=picture((x,y)=>x>=hud.left&&x<hud.right&&y>=hud.top&&y<hud.bottom?pattern(x,y):[7,26,32]);
    expect(scenePixelFailures(analyze(image))).toEqual([]);
    const masked=analyze(image,[hud]);
    expect(masked.colors).toBe(1);expect(masked.sharpEdges).toBe(0);
    expect(scenePixelFailures(masked)).toContain('Missing spatially distributed contrast edges');
  });
  it('rejects a mostly covered canvas instead of crediting a tiny exposed decoration',()=>{
    const metrics=analyze(picture(pattern),[{left:100,top:0,right:640,bottom:480}]);
    expect(metrics.uncoveredPixels).toBeLessThan(20_000);
    expect(scenePixelFailures(metrics)).toContain('Not enough unobstructed canvas area');
  });
  it('retains the minimum actual screenshot dimensions',()=>{
    expect(scenePixelFailures(analyze(picture(pattern,300,240)))).toContain('Canvas image must exceed 300×200 pixels');
  });
  it('does not accept an invalid screenshot buffer',()=>{
    expect(()=>decodeScenePng(Buffer.from('not a PNG'))).toThrow();
  });
});
