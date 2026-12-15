// Render the catalogue art from the rigs and the real two-grip performance.
// Run from the repository root. By default only a proof is written to .qa.
import { build } from 'vite';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';

const directory=resolve('.qa/bubble-loot/cover');
const proof=process.argv.includes('--proof');
const accept=process.argv.includes('--replace');
await mkdir(directory,{recursive:true});
const result=await build({configFile:false,publicDir:false,logLevel:'error',build:{
  outDir:directory,write:false,emptyOutDir:false,minify:false,target:'es2022',
  rolldownOptions:{input:resolve('games/bubble-loot/art/catalogue.ts'),output:{entryFileNames:'entry.js'}}}});
const chunks=new Map(result.output.map(f=>['/'+f.fileName,f.type==='chunk'?f.code:f.source]));
const browser=await chromium.launch({channel:process.argv.includes('--chrome')?'chrome':undefined,headless:true,
  args:['--disable-background-networking']});
try {
  const page=await browser.newPage({viewport:{width:1200,height:800}});
  const media={'.js':'text/javascript','.glb':'model/gltf-binary'};
  await page.route('**/*',route=>{
    const file=new URL(route.request().url()).pathname;
    if(file==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><canvas></canvas><script src="/entry.js" type="module"></script>'});
    const body=chunks.get(file);
    return body?route.fulfill({contentType:media[extname(file)],body}):route.abort();
  });
  page.on('pageerror',console.error);
  await page.goto('http://127.0.0.1/');
  await page.waitForFunction(()=>window.postcard);
  for(const [tick,z,x,y] of proof?[[111,1.87,0,.026],[150,1.83,.012,.048],[175,1.69,0,.003],
    [202,1.72,.005,.033],[222,1.74,0,.031],[257,1.56,0,.025]]:[[150,1.68,.012,.048]]){
    const src=await page.evaluate(opts=>window.postcard(...opts),[tick,z,x,y]);
    const image=Buffer.from(src.split(',')[1],'base64');
    if(image.subarray(8,12).toString()!=='WEBP')throw Error('Missing WebP encoder');
    await writeFile(resolve(directory,tick+'.webp'),image);
    if(!proof&&accept)await writeFile(resolve('games/bubble-loot/src/cover.webp'),image);
    console.log(tick,image.length);
  }
}finally{await browser.close();}
