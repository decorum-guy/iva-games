// Local, read-only viewer for record.mjs and for the public history from a
// browser test. No session, live controller or service in the portal.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { build } from 'vite';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const types={'.js':'text/javascript;charset=utf-8','.css':'text/css;charset=utf-8',
  '.glb':'model/gltf-binary','.woff2':'font/woff2','.woff':'font/woff'};

export async function watch(path, tick, seat=1) {
  if(tick!==undefined&&(!Number.isSafeInteger(tick)||tick<0||!Number.isInteger(seat)||seat<1||seat>4)){
    throw Error('Use watch.mjs file.json.gz [tick [seat 1–4]].');
  }
  if(!path?.endsWith('.json.gz'))throw Error('Pass the path to a local Bubble Salvage replay (.json.gz).');
  const data=await readFile(resolve(path));
  const parsed=JSON.parse(gunzipSync(data,{maxOutputLength:96*1024*1024}).toString());
  if(parsed.version===1)throw Error('This earlier prototype needs a fresh recording. Run record.mjs.');
  if(!(parsed.version===3&&Array.isArray(parsed.changes)&&Array.isArray(parsed.expected))&&
     !(parsed.version===2&&Array.isArray(parsed.frames)))throw Error('Not a Bubble Salvage recording');
  const assets=await build({root,configFile:false,publicDir:false,logLevel:'error',build:{
    write:false,emptyOutDir:false,target:'es2022',assetsInlineLimit:100,
    rolldownOptions:{input:fileURLToPath(new URL('watch.ts',import.meta.url)),output:{entryFileNames:'screen.js'}},
  }});
  const files=new Map();
  let css='';
  for(const f of assets.output) {
    files.set('/'+f.fileName,[types[extname(f.fileName)]||'application/octet-stream',f.type==='chunk'?f.code:f.source]);
    if(f.fileName.endsWith('.css'))css+='<link rel="stylesheet" href="/'+f.fileName+'">';
  }
  files.set('/take',['application/json',data]);
  files.set('/',['text/html;charset=utf-8',`<!doctype html>
<html lang="ru"><head><meta charset="UTF-8"><title>Всплывёт — продадим! · Повтор</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${css}</head>
<body><main class="bl-stage"><canvas id="gl"></canvas><canvas id="ink"></canvas><div id="hud"></div></main>
<footer><button id="play">Пуск</button><button id="speed">1×</button><button id="seat">№1</button>
<output></output><input aria-label="Такт" type="range"><button id="lang">EN</button></footer>
<script type="module" src="/screen.js"></script></body></html>`]);
  const server=createServer((req,res)=>{
    const path=req.url.split('?')[0];
    const hit=files.get(path);
    if(req.method!=='GET'||!hit||req.headers.host!=='127.0.0.1:'+server.address().port){
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{'Content-Type':hit[0],'Cache-Control':'no-store',
      'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff',
      ...(path==='/take'?{'Content-Encoding':'gzip'}:{})});
    res.end(hit[1]);
  });
  for(let i=0;i<60;i++){
    await new Promise((ok,fail)=>{
      const denied=e=>['EACCES','EADDRINUSE'].includes(e.code)?ok():fail(e);
      server.once('error',denied);
      server.listen(randomInt(24500,40490),'127.0.0.1',()=>{server.off('error',denied);ok()});
    });
    if(server.listening)break;
  }
  if(!server.listening)throw Error('Cannot open a local replay port');
  const jump=tick===undefined?'':'#tick='+tick+'&seat='+seat;
  return {url:'http://127.0.0.1:'+server.address().port+'/'+jump,close:()=>server.close()};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [file,tick,seat]=process.argv.slice(2);
  const show=await watch(file,tick===undefined?undefined:Number(tick),seat===undefined?1:Number(seat));
  process.once('SIGINT',show.close);process.once('SIGTERM',show.close);
  console.log(show.url,'· Space ▶/Ⅱ · ←/→ ±1 · Shift ±60 · V ◇ · M ♫');
}
