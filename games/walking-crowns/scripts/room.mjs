// Real loopback platform, public lobby and game controls. No existing profile,
// invitation, mail service or WebSocket credentials are used.
import { tabOrder } from './tabs.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { server } from './local.mjs';
import { canSteer, firstRoad } from './opening.mjs';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const qa=resolve(root,'.qa/walking-crowns');
mkdirSync(qa,{recursive:true});
const dir=mkdtempSync(resolve(qa,'friends-'));
const scratch=resolve(dir,'scratch');
const {origin,child,stop}=await server(scratch,0,'ignore');
const api=origin+'/api/platform/v1';
const seats=process.argv.includes('--four')?4:2;
const channel=process.argv.includes('--edge')?'msedge':process.argv.includes('--chrome')?'chrome':undefined;
// Windows headless shell otherwise forces software WebGL even with a GPU.
const gpu=process.platform==='win32'&&!channel?['--enable-gpu']:[];
const started=performance.now(),checks=[];
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const run=page=>page.locator('.wc-game[data-view=run]').waitFor();
let browser,step='starting local platform',faults=0;

function passed(part,data={}) {
  checks.push({part,ms:Math.round(performance.now()-started),...data});
  console.log(part);
}
async function until(test,description,timeout=14000) {
  step=description;
  const start=performance.now();
  do{
    if(await test())return;
    if(child.exitCode!==null)break;
    await wait(55);
  }while(performance.now()-start<timeout);
  throw Error('Timed out during '+description);
}

// Only the verification message created by the fresh platform in this run.
async function register({request}){
  const session=async()=>await (await request.get(api+'/session')).json();
  async function post(route,data){
    const nonce=(await session()).csrfToken;
    const answer=await request.post(api+route,{data,headers:{'X-CSRF-Token':nonce,Origin:origin}});
    assert(answer.ok(),route+' returned '+answer.status());
  }
  const handle='crowns'+Date.now().toString(36);
  const email=handle+'@example.test';
  await post('/auth/register',{email,displayName:'Клён',handle,password:randomUUID()});
  const mailbox=resolve(scratch,'mail');
  const message=readdirSync(mailbox).map(name=>readFileSync(resolve(mailbox,name),'utf8'))
    .find(text=>text.startsWith('To: '+email+'\n'));
  const link=message?.match(/https?:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0];
  assert(link&&new URL(link).origin===origin);
  await post('/auth/verify',{token:new URL(link).searchParams.get('token')});
  assert((await session()).user?.emailVerified);
}

async function profile(options){
  const ctx=await browser.newContext({locale:'ru-RU',serviceWorkers:'block',...options});
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await ctx.newPage();
  const stream={page,ctx,frames:0,turns:new Set(),pickups:new Map(),leaked:false,cover:false};
  page.setDefaultTimeout(22000);
  page.on('pageerror',()=>faults++);
  page.on('websocket',socket=>{
    if(!socket.url().endsWith('/live'))return;
    socket.on('framereceived',({payload})=>{
      const frame=JSON.parse(payload);
      if(frame.type!=='snapshot')return;
      const view=frame.view;
      stream.frames++;
      stream.leaked||=/"(seed|rng|bag|pending|serialHouse|citizens|playerId|participants|epoch|controller|pilots|email|roomId|sessionId)":/.test(JSON.stringify(view));
      stream.view=view;
      if(view.visitors[view.me].relief)stream.cover=true;
      for(const event of view.valley.events){
        if(event.kind==='flip'&&event.seat===0)stream.turns.add(event.serial);
        if(event.kind==='take'&&event.seat===view.me&&!event.relief)stream.pickups.set(event.house.id,event.tick);
      }
    });
  });
  return stream;
}

try{
  await until(async()=>{
    try{
      const answer=await fetch(origin+'/games');
      await answer.text();
      return answer.ok;
    }catch{return false;}
  },step,50000);
  step='opening isolated profiles';
  browser=await chromium.launch({channel,args:['--disable-background-networking','--mute-audio',...gpu]});
  const host=await profile({viewport:{width:1366,height:768}});
  const guest=await profile({viewport:{width:375,height:660},hasTouch:true,isMobile:true,deviceScaleFactor:1.75});
  const a=host.page,b=guest.page;
  await register(host.ctx);
  await host.ctx.grantPermissions(['clipboard-write','clipboard-read'],{origin});
  step='opening from catalogue';
  await a.goto(origin+'/games',{waitUntil:'domcontentloaded'});
  const all=button(a,'Все'),card=a.locator('.game-walking-crowns');
  await card.or(all).first().waitFor();
  if(await all.count())await all.click();
  await card.getByRole('button',{name:'Собрать друзей'}).click();
  await button(a,'Скопировать ссылку').click();
  await a.getByText('Ссылка скопирована',{exact:true}).waitFor();
  const link=await a.evaluate(async()=>{
    const s=await navigator.clipboard.readText();
    const prefix=location.origin+'/join#';
    return s.startsWith(prefix)&&s.length===prefix.length+43?s:null;
  });
  assert(link);
  passed('Invitation copied');
  step='joining from a clean mobile profile';
  await b.goto(link,{waitUntil:'domcontentloaded'});
  await b.getByLabel('Ваше имя').fill('Лён');
  await button(b,'Войти гостем').tap();
  const ready=button(b,'Я готов');
  await ready.waitFor();
  for(let n=2;n<seats;n++){
    await until(async()=>await a.locator('.seat-number').count()===n,'waiting for seat '+n);
    await a.locator('#bot-difficulty').selectOption(n===2?'normal':'hard');
    await a.locator('.add-bot button:enabled').click();
  }
  await until(async()=>await b.locator('.seat-number').count()===seats,'guest roster');
  await until(async()=>await a.locator('.seat-number').count()===seats,'owner roster');
  await ready.tap();
  passed('Guest joined',{seats,bots:seats-2});
  step='starting match';
  await a.locator('.table-panel .primary:enabled').press('Enter');
  await Promise.all([run(a),run(b)]);
  const players=[host,guest];
  await until(async()=>{
    if(!players.every(p=>canSteer(p.view)))return false;
    // On the wire a snapshot can precede its paint. Check the same two
    // blocking notices a person would wait to disappear before pressing.
    const shown=await Promise.all(players.map(p=>p.page.evaluate(()=>
      !document.hidden&&!!document.querySelector('.wc-game[data-view=run]')&&
      !document.querySelector('.wc-start,.wc-reconnect'))));
    return shown.every(Boolean)&&players.every(p=>canSteer(p.view));
  },'first festival with both seats in control',18000);
  assert.equal(host.view.me,0);
  assert.equal(guest.view.me,1);
  assert.equal(host.view.visitors.filter(p=>p.bot).length,seats-2);
  assert.equal(host.view.valley.streets.length,seats);
  const street=(stream,i)=>stream.view.valley.streets[i];
  // Starting roads rotate with the seed. Steer both profiles towards
  // their own nearest stall before checking the two input methods.
  const finger=await guest.ctx.newCDPSession(b);
  const touch=(type,...touchPoints)=>finger.send('Input.dispatchTouchEvent',{type,touchPoints});
  const road=firstRoad(host.view.valley,0),other=firstRoad(guest.view.valley,1);
  const key=road.x?(road.x<0?'ArrowLeft':'ArrowRight'):(road.z<0?'ArrowUp':'ArrowDown');
  const steer={id:2,x:144+84*other.x,y:379+84*other.z};
  const pad=await b.locator('.wc-flip').boundingBox();
  const tap={id:3,x:pad.x+pad.width*.5,y:pad.y+pad.height*.5};
  const opening=players.map((p,i)=>({tick:p.view.valley.tick,cover:p.cover,king:street(p,i).row[0].id}));
  await a.keyboard.down(key);
  await touch('touchStart',{id:2,x:144,y:379});
  await touch('touchMove',steer);
  // A rival may steal the first tail before the other profile arrives.
  // Protect each pickup as soon as its own driver can see it.
  function pickup(p,i){
    const row=street(p,i).row,tail=row.at(-1).id;
    const tick=p.pickups.get(tail);
    if(row.length<2||!canSteer(p.view)||tick===undefined||tick<=opening[i].tick)return;
    Object.assign(opening[i],{pickup:tick,tail});
    return tail;
  }
  let next,king;
  await until(async()=>{
    const keyboard=!next&&pickup(host,0);
    if(keyboard){
      next=keyboard;
      await a.keyboard.up(key);
      for(let i=0;i<5;i++)await a.keyboard.down('Space');
      await a.keyboard.up('Space');
    }
    const fingerPickup=!king&&pickup(guest,1);
    if(fingerPickup){
      king=fingerPickup;
      await touch('touchStart',steer,tap);
      await touch('touchEnd',tap);
    }
    return next&&king;
  },'first two pickups by the profiles',7200);
  await until(()=>[host,guest].every(p=>street(p,0).row[0].id===next&&p.turns.size===1),'same new king');
  passed('Five keydowns, one transfer',{tick:guest.view.valley.tick,opening});

  await until(()=>players.every(p=>street(p,1).row[0].id===king),'second finger flip');
  const z=street(host,1).row[0].z;
  await touch('touchMove',{x:144,y:295,id:2});
  await until(()=>street(host,1).row[0].z<z-.64,'steering after a two-finger flip');
  await touch('touchEnd');
  await until(()=>street(host,1).velocity.z===0,'releasing the stick');
  await a.screenshot({path:resolve(dir,'keyboard.png')});
  await b.screenshot({path:resolve(dir,'touch.png')});
  passed('Steering continued during the second touch');
  await a.keyboard.down('ArrowLeft');
  await a.keyboard.press('Escape');
  await a.keyboard.up('ArrowLeft');
  await until(()=>guest.view.visitors[0].relief,'temporary bot');
  await a.keyboard.press('Escape');
  await until(()=>!guest.view.visitors[0].relief&&street(guest,0).velocity.x===0,'neutral handover');
  const before=guest.frames;
  await b.reload({waitUntil:'domcontentloaded'});
  await run(b);
  await until(()=>guest.frames>before+2&&!host.view.visitors[1].relief,'return of the guest');
  assert.equal(guest.view.me,1);
  assert.equal(host.turns.size,1);
  assert.equal(guest.turns.size,1);
  assert(!host.leaked&&!guest.leaked);
  passed('Same seats after pause and reload',{frames:[host.frames,guest.frames]});

  if(seats===2){
    // Leave the two streets apart so another player cannot change this
    // order while we hold a focused button through the full recharge.
    const focused=()=>a.locator('.wc-flip:focus').count();
    for(let i=0;i<16&&!await focused();i++)await a.keyboard.press('Tab');
    assert(await focused(),'the crown can be reached with Tab');
    const order=street(host,0).row.map(h=>h.id);
    const recharged=()=>host.view.valley.tick>street(host,0).turnAt+3;
    await until(recharged,'first recharge');
    await a.keyboard.down('Enter');
    await until(()=>host.turns.size===2,'first Enter');
    for(let i=0;i<4;i++)await a.keyboard.down('Enter');
    await until(recharged,'holding Enter across recharge');
    await a.keyboard.down('Enter');
    await a.keyboard.up('Enter');
    const tick=host.view.valley.tick;
    await until(()=>guest.view.valley.tick>tick+12,'repeat propagated');
    assert.equal(guest.turns.size,2);
    assert.deepEqual(street(guest,0).row.map(h=>h.id),order.slice().reverse());
    await a.keyboard.press('Enter');
    await until(()=>guest.turns.size===3,'fresh Enter after release');
    assert.deepEqual(street(guest,0).row.map(h=>h.id),order);
    passed('Held Enter ignored after recharge, fresh press accepted');
  }

  step='checking spectator privacy';
  const empty=await browser.newContext();
  const room=new URL(a.url()).pathname;
  const denied=await empty.request.get(api+room+'/match');
  assert([401,403,404].includes(denied.status()));
  await empty.close();
  passed('No match data in an unrelated profile',{status:denied.status()});
  step='cancelling and confirming owner closure';
  await a.keyboard.press('Escape');
  const actions=await tabOrder(a);
  const tools=a.locator('.wc-game[data-view=pause] .room-tools-inline');
  for(let i=0;i<actions&&!await tools.evaluate(el=>document.activeElement===el);i++)await a.keyboard.press('Shift+Tab');
  assert(await tools.evaluate(el=>document.activeElement===el));
  await a.keyboard.press('Enter');
  await a.locator('dialog[open] .end-room').first().waitFor();
  await a.keyboard.press('Escape');
  await a.locator('dialog[open] .end-room').first().waitFor({state:'detached'});
  assert(await tools.evaluate(el=>document.activeElement===el));
  passed('Tab and Shift+Tab reach only the menu, Escape returns from room tools',{actions});
  await a.keyboard.press('Enter');
  const end=a.locator('dialog[open] .end-room').first();
  a.once('dialog',d=>void d.dismiss());
  await end.click();
  const check=await a.request.get(api+room);
  assert.equal((await check.json()).room.state,'playing');
  a.once('dialog',d=>void d.accept());
  await end.click();
  await Promise.all([a,b].map(p=>p.locator('.wc-game').waitFor({state:'detached'})));
  assert.equal(faults,0);
  passed('Room closed for both profiles');
}catch(error){
  // The navigation URL and response bodies may contain the ephemeral invite.
  // Never print or keep them in the QA report, even in a failing test.
  console.error('Room check failed during '+step+' ('+error.name+')');
  checks.push({failed:step});
  process.exitCode=1;
}finally{
  try{await browser?.close();}finally{stop();}
  writeFileSync(resolve(dir,'steps.json'),JSON.stringify({checks,faults},null,2));
  console.log('QA folder',dir.split(/[\\/]/).at(-1));
}
