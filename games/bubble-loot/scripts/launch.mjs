// Local acceptance preview. Bind only loopback, use an empty database and a
// file-only mailbox. Nothing from .env is loaded. Close with Ctrl+C.
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const host='127.0.0.1';
async function freePort(){
  for(let n=0;n<50;n++) {
    const probe=createServer();
    try{
      const port=randomInt(24500,40490);
      probe.listen(port,host);
      await once(probe,'listening');
      await new Promise(resolve=>probe.close(resolve));
      return String(port);
    }catch(error){
      if(!['EADDRINUSE','EACCES'].includes(error.code))throw error;
    }
  }
  throw Error('Could not reserve a loopback port');
}

export async function preview() {
  const dist=resolve(root,'apps/portal/dist');
  const main=resolve(root,'dist-platform/main.js');
  await Promise.all([access(main),access(join(dist,'index.html'))]).catch(()=>{
    throw Error('Build the local app first. Run npm run build:foundation.');
  });
  const port=await freePort();
  const temp=resolve(tmpdir());
  const dir=await mkdtemp(join(temp,'iva-bubble-preview-'));
  const mailbox=join(dir,'mail');
  const origin='http://'+host+':'+port;
  const env={};
  for(const name of ['PATH','SystemRoot','TEMP','TMP','TMPDIR','HOME','USERPROFILE','LOCALAPPDATA','LANG']){
    if(process.env[name])env[name]=process.env[name];
  }
  Object.assign(env,{
    NODE_ENV:'development', PLATFORM_HOST:host, PLATFORM_PORT:port, PORTAL_ORIGIN:origin,
    PLATFORM_ALLOWED_HOSTS:host+':'+port, PLATFORM_ALLOWED_ORIGINS:origin,
    PLATFORM_DATABASE_PATH:join(dir,'portal.sqlite'),PLATFORM_LAB_DATABASE_PATH:join(dir,'games.sqlite'),
    MAIL_MODE:'file',MAIL_FILE_DIRECTORY:mailbox,PORTAL_DIST_DIRECTORY:dist,
    TELEGRAM_ENABLED:'false',TELEGRAM_AUTH_ENABLED:'false',RAYON_NUM_THREADS:'2',GOMAXPROCS:'2',
  });
  const child=spawn(process.execPath,[main],{cwd:root,env,windowsHide:true,stdio:['ignore','ignore','inherit']});
  let alive=true;
  const kill=()=>{if(alive)child.kill('SIGTERM');};
  process.once('exit',kill);
  const closed=once(child,'close').then(([code])=>code).finally(async()=>{
    alive=false;
    process.off('exit',kill);
    // Only the fresh private directory created for this invocation. Wait for
    // SQLite and the file mailbox to be released even on a failed startup.
    if(dirname(resolve(dir))===temp&&dir.startsWith(join(temp,'iva-bubble-preview-'))) {
      await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:120}).catch(()=>{
        console.warn('Local preview stopped. Its temporary files are still in',dir);
      });
    }
  });
  const close=()=>{kill();return closed;};
  for(let n=0;n<500&&alive;n++) {
    try{
      const r=await fetch(origin+'/api/platform/v1/session',{signal:AbortSignal.timeout(2500)});
      await r.arrayBuffer();
      if(r.ok&&alive)return {origin,close,closed,mailbox};
    }catch{ /* The local platform is starting. */ }
    await sleep(120);
  }
  await close();
  throw Error('Could not start the local platform');
}

// Only synthetic identities made inside this isolated preview. The normal
// register, verify and login flow still enforces the portal's permissions.
export async function testHost(context,local){
  const handle='diver'+randomUUID().replaceAll('-','').slice(0,10);
  const email=handle+'@example.test';
  const base=local.origin+'/api/platform/v1';
  const session=async()=>await (await context.request.get(base+'/session')).json();
  const post=async(path,data)=>{
    const headers={'X-CSRF-Token':(await session()).csrfToken,Origin:local.origin};
    const r=await context.request.post(base+path,{data,headers});
    if(!r.ok())throw Error(path+' '+r.status());
  };
  await post('/auth/register',{email,displayName:'Капитан',handle,password:randomUUID()});
  for(const file of await readdir(local.mailbox)){
    const letter=await readFile(join(local.mailbox,file),'utf8');
    if(!letter.startsWith('To: '+email+'\n'))continue;
    const url=letter.match(/http:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0];
    if(!url||new URL(url).origin!==local.origin)continue;
    await post('/auth/verify',{token:new URL(url).searchParams.get('token')});
    if((await session()).user?.emailVerified)return;
  }
  throw Error('Unable to verify synthetic local host');
}

async function start(){
  const local=await preview();
  let browser;
  process.once('SIGINT',local.close);
  process.once('SIGTERM',local.close);
  try{
    console.log(local.origin+'/games',local.origin+'/games/bubble-loot');
    if(process.argv.includes('--host')){
      const { chromium }=await import('playwright');
      browser=await chromium.launch({channel:process.argv.includes('--chromium')?undefined:'chrome',
        headless:false,args:['--disable-background-networking']});
      const context=await browser.newContext({viewport:null});
      await testHost(context,local);
      const page=await context.newPage();
      await page.goto(local.origin+'/games');
      browser.once('disconnected',local.close);
    }
    await local.closed;
  }finally{
    await browser?.close();
    await local.close();
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await start();
