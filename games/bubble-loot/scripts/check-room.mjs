// Built portal, genuine guest accounts in fresh browser contexts. No playback
// hooks or injected game actions. Only the local invitation's own write is observed.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { preview, testHost } from './launch.mjs';

const options=new Set(process.argv.slice(2)), count=options.has('--four')?4:2;
const local=await preview();
const live=[], pages=[], errors=[];
const button=(root,name)=>root.getByRole('button',{name,exact:true});
async function waitFor(test,why){
  const limit=performance.now()+24000;
  while(!await test()){
    if(performance.now()>limit)throw Error(why);
    await sleep(45);
  }
}
let browser;
async function client(i){
  const viewport=i?{width:844,height:390}:{width:1366,height:768};
  const context=await browser.newContext({locale:'ru-RU',viewport,hasTouch:!!i});
  assert.equal((await context.cookies()).length,0);
  if(!i){
    await testHost(context,local);
    await context.grantPermissions(['clipboard-write'],{origin:local.origin});
  }
  const p=await context.newPage();
  pages.push(p);
  p.on('pageerror',()=>errors.push('Page '+i));
  p.on('websocket',ws=>{
    if(!ws.url().endsWith('/live'))return;
    ws.on('framereceived',({payload})=>{
      const frame=JSON.parse(String(payload));
      if(frame.type!=='snapshot')return;
      const v=frame.view;
      if(['stock','brain','players','nextGoods','nextHeavy','host','sockets'].some(k=>k in v)||
          v.crew.some(d=>'playerId' in d||'participantId' in d))errors.push('Private field');
      live[i]=v;
    });
  });
  return p;
}

try{
  browser=await chromium.launch({channel:options.has('--chromium')?undefined:'chrome',
    headless:true,args:['--disable-background-networking']});
  const host=await client(0);
  await host.goto(local.origin+'/games');
  const all=button(host,'Все');
  if(await all.count())await all.click();
  const card=host.locator('article.game-bubble-loot');
  if(options.has('--direct'))await button(card,'Собрать друзей').click();
  else{
    await card.getByRole('link',{name:'Играть'}).click();
    await button(host,'С другом').click();
  }
  await button(host,'Скопировать ссылку').waitFor();
  let invitation;
  await host.exposeFunction('localInvite',value=>{if(new URL(value).origin===local.origin)invitation=value;});
  await host.evaluate(()=>{
    const write=navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText=async value=>{await write(value);await window.localInvite(value);};
  });
  await button(host,'Скопировать ссылку').click();
  await host.getByText('Ссылка скопирована',{exact:true}).waitFor();
  await waitFor(()=>invitation,'No local invitation');
  for(let i=1;i<count;i++){
    const p=await client(i);
    await p.goto(invitation);
    await p.getByLabel('Ваше имя',{exact:true}).fill('Лоцман '+i);
    await button(p,'Войти гостем').click();
    await button(p,'Я готов').waitFor();
  }
  for(const p of pages){
    await waitFor(async()=>await p.locator('.room-detail .seat-row').count()===count,'Roster incomplete');
    if(p===host)continue;
    await button(p,'Я готов').click();
    await button(p,'Пока не готов').waitFor();
  }
  await button(host,'В рейс').click();
  for(const p of pages)await p.locator('.bl-hud').waitFor({state:'visible'});
  await waitFor(()=>pages.every((_,i)=>live[i]?.crew.length===count&&live[i].crew.every(d=>!d.bot&&!d.substitute)),'Missing player');
  assert.equal(new Set(live.map(v=>v.me)).size,count);
  assert(live.every(v=>v.goal===84*count&&v.seed===live[0].seed));
  await Promise.all(pages.map(async p=>{
    await p.keyboard.down('Space');
    await p.keyboard.down('Space');
    await sleep(130);
    await p.keyboard.up('Space');
  }));
  await waitFor(()=>live.every(v=>v.ack>=1&&v.crew.every(d=>d.hook)),'Missing hook');
  for(const v of live){
    assert.equal(v.ack,1);
    assert.equal(new Set(v.crew.map(d=>d.hook.id+'/'+d.hook.hand)).size,count);
  }
  await host.keyboard.press('Space');
  await waitFor(()=>live.every(v=>!v.crew[0].hook&&v.crew[1].hook),'Release affected the wrong diver');
  const guest=pages.at(-1), seat=live.at(-1).me;
  const room=p=>p.getByRole('dialog',{name:'Мои комнаты'});
  await guest.keyboard.press('Escape');
  await button(guest.locator('.bl-app'),'Комната').click();
  await button(room(guest),'Продолжить').waitFor();
  assert.equal(await button(room(guest),'Закрыть для всех').count(),0);
  await waitFor(()=>live[0].crew[seat].substitute,'Missing temporary bot');
  await button(room(guest),'Продолжить').click();
  await button(guest.locator('.bl-app'),'Продолжить').click();
  await waitFor(()=>live.every(v=>v.crew.every(d=>!d.substitute)),'Guest did not regain control');
  assert.equal(live.at(-1).me,seat);
  await host.keyboard.press('Escape');
  await button(host.locator('.bl-app'),'Комната').click();
  host.once('dialog',d=>d.accept());
  await button(room(host),'Закрыть для всех').click();
  for(const p of pages)await p.getByText(/Комната (закрыта|изменилась)/).first().waitFor();
  assert.deepEqual(errors,[]);
  console.log({clients:count,uniqueGrips:true,independentRelease:true,sameGuestReturned:true,closed:true});
} catch(error) {
  // Avoid exposing a private test invite in Playwright error messages.
  console.error(String(error.message).replace(/(?:https?|wss?):\/\/\S+/g,'[local]'));
  process.exitCode=1;
} finally {
  await browser?.close();
  await local.close();
}
