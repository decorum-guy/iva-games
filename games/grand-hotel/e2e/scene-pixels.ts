import { createRequire } from 'node:module';

export interface PixelImage { width:number;height:number;data:Uint8Array }
export interface PixelRect { left:number;top:number;right:number;bottom:number }
export interface ScenePixelMetrics {
  width:number;height:number;uncoveredPixels:number;samples:number;
  colors:number;range:number;sharpEdges:number;edgeTiles:number;
}

// Playwright 1.65 explicitly exports this module in package.json and already
// bundles pngjs. No extra dependency, native image process or media file.
const loadUtilities=createRequire(import.meta.url);
const {PNG}=loadUtilities('playwright-core/lib/utilsBundle') as {
  PNG:{sync:{read(buffer:Buffer):PixelImage}}
};

export function decodeScenePng(buffer:Buffer):PixelImage {
  return PNG.sync.read(buffer);
}

/** Analyze only unobstructed pixels of the composited canvas. Excluded HUD
 * rectangles are read from the real DOM and expressed in screenshot pixels.
 * The vignette/grain remain visible, so a second spatial-contrast criterion
 * rejects a smooth background decorated only by those CSS effects.
 */
export function measureScenePixels(image:PixelImage,excluded:PixelRect[]):ScenePixelMetrics {
  const {width,height,data}=image;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0||data.length!==width*height*4)
    throw new Error('Invalid decoded screenshot dimensions');
  const masked=new Uint8Array(width*height);
  for(const rect of excluded) {
    const left=Math.max(0,Math.floor(rect.left)),right=Math.min(width,Math.ceil(rect.right));
    const top=Math.max(0,Math.floor(rect.top)),bottom=Math.min(height,Math.ceil(rect.bottom));
    if(right<=left||bottom<=top)continue;
    for(let y=top;y<bottom;y++) masked.fill(1,y*width+left,y*width+right);
  }
  const left=Math.floor(width*.12),right=Math.floor(width*.9);
  const top=Math.floor(height*.15),bottom=Math.floor(height*.9);
  let uncoveredPixels=0,samples=0,darkest=765,brightest=0,sharpEdges=0;
  const colors=new Set<number>(),edgeTiles=new Set<number>();
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)
    if(!masked[y*width+x]&&data[(y*width+x)*4+3]>=240)uncoveredPixels++;
  for(let y=top;y<bottom;y+=7)for(let x=left;x<right;x+=7) {
    const pixel=y*width+x,i=pixel*4;
    if(masked[pixel]||data[i+3]<240)continue;
    samples++;
    const sum=data[i]+data[i+1]+data[i+2];
    darkest=Math.min(darkest,sum);brightest=Math.max(brightest,sum);
    colors.add((data[i]>>4)<<8|(data[i+1]>>4)<<4|data[i+2]>>4);
    let edge=false;
    for(const [dx,dy] of [[4,0],[0,4]]) {
      if(x+dx>=right||y+dy>=bottom)continue;
      const neighbor=(y+dy)*width+x+dx,j=neighbor*4;
      if(masked[neighbor]||data[j+3]<240)continue;
      if(Math.abs(data[i]-data[j])+Math.abs(data[i+1]-data[j+1])+Math.abs(data[i+2]-data[j+2])>60)edge=true;
    }
    if(edge) {
      sharpEdges++;
      edgeTiles.add(Math.floor(x/width*4)+4*Math.floor(y/height*4));
    }
  }
  return {width,height,uncoveredPixels,samples,colors:colors.size,range:samples?brightest-darkest:0,
    sharpEdges,edgeTiles:edgeTiles.size};
}

export function scenePixelFailures(metrics:ScenePixelMetrics):string[] {
  const errors:string[]=[];
  if(metrics.width<=300||metrics.height<=200)errors.push('Canvas image must exceed 300×200 pixels');
  if(metrics.uncoveredPixels<20_000||metrics.samples<250)errors.push('Not enough unobstructed canvas area');
  if(metrics.colors<=16)errors.push('Insufficient rendered color variation');
  if(metrics.range<=55)errors.push('Canvas is a blank or low-range field');
  if(metrics.sharpEdges<30||metrics.edgeTiles<3)errors.push('Missing spatially distributed contrast edges');
  return errors;
}
