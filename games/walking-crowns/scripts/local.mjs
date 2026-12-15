// Standalone loopback entry for the real Iva platform and the complete catalogue.
// No inherited mail/account configuration or external notification services.
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {existsSync,mkdirSync,realpathSync} from 'node:fs';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=realpathSync.native(fileURLToPath(new URL('../../../',import.meta.url)));
const environment=Object.fromEntries(Object.entries(process.env).filter(([name])=>
  /^(path|systemroot|windir|comspec|pathext|tmp|temp|tmpdir|home|userprofile|localappdata|appdata|lang)$/i.test(name)));

export function build() {
  const npm=process.env.npm_execpath;
  if(!npm)throw Error('Use npm run local --workspace @iva-games/walking-crowns -- --build');
  for(const name of ['check:registry','typecheck:platform','build:platform','build:portal','build:realtime-clients']){
    const child=spawnSync(process.execPath,[npm,'run',name],{cwd:root,windowsHide:true,stdio:'inherit',
      env:{...environment,...(process.env.IVA_BUILD_SHA ? { IVA_BUILD_SHA:process.env.IVA_BUILD_SHA } : {}),RAYON_NUM_THREADS:'2',GOMAXPROCS:'2'}});
    if(child.error)throw child.error;
    if(child.status!==0)throw Error(name+' failed');
  }
}

export async function server(data=resolve(root,'.qa/walking-crowns/local'),port=0,stdio='inherit'){
  for(const name of ['dist-platform/main.js','apps/portal/dist/index.html']){
    if(!existsSync(resolve(root,name)))throw Error('Build first with npm run local --workspace @iva-games/walking-crowns -- --build');
  }
  const host='127.0.0.1';
  const socket=createServer();
  socket.listen(port,host);
  await once(socket,'listening');
  const bound=socket.address().port;
  const origin='http://'+host+':'+bound;
  await new Promise(resolve=>socket.close(resolve));
  mkdirSync(data,{recursive:true});
  const child=spawn(process.execPath,['dist-platform/main.js'],{cwd:root,stdio,windowsHide:true,
    env:{...environment,NODE_ENV:'development',PLATFORM_HOST:host,PLATFORM_PORT:String(bound),
      PORTAL_ORIGIN:origin,PLATFORM_DATABASE_PATH:resolve(data,'portal.sqlite'),
      PLATFORM_LAB_DATABASE_PATH:resolve(data,'games.sqlite'),PORTAL_DIST_DIRECTORY:resolve(root,'apps/portal/dist'),
      TELEGRAM_ENABLED:'false',TELEGRAM_AUTH_ENABLED:'false',MAIL_MODE:'file',MAIL_FILE_DIRECTORY:resolve(data,'mail')}});
  const stop=()=>{if(child.exitCode===null&&child.signalCode===null)child.kill();};
  process.once('exit',stop);
  child.once('close',()=>process.off('exit',stop));
  return {origin,child,stop};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  if(process.argv.includes('--build')||process.argv.includes('--build-only'))build();
  if(!process.argv.includes('--build-only')){
    const arg=process.argv.find(s=>s.startsWith('--port='));
    const {origin,child,stop}=await server(undefined,arg?Number(arg.slice(7)):0);
    for(const sig of ['SIGINT','SIGTERM'])process.once(sig,stop);
    console.log('Iva Games · '+origin+'/games');
    console.log('Королевство на вынос · '+origin+'/games/walking-crowns');
    const [exit]=await once(child,'close');
    process.exitCode=exit||0;
  }
}
