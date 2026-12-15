// Acceptance through a built, local catalogue. No profile, service credentials,
// gameplay hooks, clock changes or running server needed.
import { tabOrder } from './tabs.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { server } from './local.mjs';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const extra=Number(process.argv.find(arg=>arg.startsWith('--overshoot='))?.split('=')[1]??0);
assert(extra===0||(Number.isInteger(extra)&&extra>=500&&extra<=1500),'Use --overshoot=500 to --overshoot=1500 in ms');
const qa=resolve(root,'.qa/walking-crowns');
mkdirSync(qa,{recursive:true});
const dir=mkdtempSync(resolve(qa,'journey-'));
const log=[],errors=[],steering=[];
const {origin,child,stop}=await server(resolve(dir,'scratch'),0,'ignore');
const moment=(event,ms)=>log.push({event,ms:Math.round(ms)});
const tag=process.argv.includes('--edge')?'msedge':process.argv.includes('--chrome')?'chrome':undefined;
// Windows headless shell otherwise forces software WebGL even with a GPU.
const gpu=process.platform==='win32'&&!tag?['--enable-gpu']:[];
let browser;
try {
  const started=performance.now();
  let ready=false;
  while(performance.now()-started<35000&&child.exitCode===null){
    try{
      const answer=await fetch(origin+'/games');
      await answer.text();
      if(answer.ok){ready=true;break;}
    }catch{ /* The process is binding its loopback socket. */ }
    await wait(140);
  }
  assert(ready,'Local platform did not start. Run the local build first.');
  browser=process.argv.includes('--webkit') ? await webkit.launch() :
    await chromium.launch({channel:tag,args:['--disable-background-networking','--mute-audio',...gpu]});
  const context=await browser.newContext({locale:'ru-RU',viewport:{width:1366,height:768}});
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await context.newPage();
  // When the driver stalls, the page can receive keyup much later than
  // requested. Observe the actual key interval in the browser. The game,
  // its clock and its inputs are untouched.
  await page.addInitScript(()=>{
    for(const type of ['keydown','keyup'])window.addEventListener(type,event=>{
      if(!event.repeat&&['ArrowRight','ArrowLeft'].includes(event.code))
        performance.mark('walk-test-'+event.code+'-'+type);
    },true);
  });
  page.setDefaultTimeout(11000);
  page.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,160)));
  const view=name=>page.locator('.wc-game[data-view='+name+']').waitFor();
  const button=text=>page.getByRole('button',{name:text,exact:true});
  const word=text=>page.locator('.wc-layer').getByText(text,{exact:false}).first().waitFor();
  const press=key=>page.keyboard.press(key);
  const hold=async(key,ms)=>{
    const start=performance.now();
    await page.keyboard.down(key);
    await wait(ms);
    await page.keyboard.up(key);
    moment(key,performance.now()-start);
  };
  const across=async target=>{
    let remaining=target;
    for(let i=0;i<4&&Math.abs(remaining)>65;i++){
      if(i)await wait(250); // Brake before going back the other way.
      const sign=Math.sign(remaining),key=sign>0?'ArrowRight':'ArrowLeft';
      const requested=Math.round(Math.abs(remaining));
      await hold(key,requested);
      const held=await page.evaluate(code=>{
        const time=type=>performance.getEntriesByName('walk-test-'+code+'-'+type).at(-1).startTime;
        return time('keyup')-time('keydown');
      },key);
      assert(held>=0&&Number.isFinite(held));
      steering.push({key,requested,held:Math.round(held)});
      remaining-=sign*held;
    }
    return target-remaining;
  };
  const still=async name=>{
    await page.screenshot({path:resolve(dir,name+'.png')});
    moment(name,performance.now()-started);
  };
  const saved=()=>page.evaluate(()=>{
    const raw=localStorage.getItem('iva.walking-crowns.solo');
    if(!raw)return null;
    const {w}=JSON.parse(raw);
    return {tick:w.tick,n:w.streets.length,score:w.streets[0].score,ids:w.streets[0].row.map(h=>h.id)};
  });
  const primary=()=>page.locator('.wc-layer [data-main]').press('Enter');
  const menu=()=>page.locator('.wc-mast').waitFor();
  try{
    await page.goto(origin+'/games',{waitUntil:'domcontentloaded'});
    await page.locator('.game-walking-crowns').or(button('Все')).first().waitFor();
    if(await button('Все').count())await button('Все').click();
    const card=page.locator('.game-walking-crowns');
    await card.scrollIntoViewIfNeeded();
    await still('catalog');
    await card.locator('a[href="/games/walking-crowns"]').press('Enter');
    await menu();
    await page.evaluate(()=>document.fonts.ready);
    await still('home');
    await tabOrder(page);
    await button('Настройки').press('Enter');
    await button('4').press('Enter');
    await button('Выключить звук').or(button('Звук')).first().press('Enter');
    await primary();
    await menu();await primary();await view('run');
    await page.locator('.wc-start').waitFor({state:'hidden',timeout:12000});
    await hold('ArrowUp',3880);
    await still('recruit');
    await press('Space');await wait(520);
    await press('m');await page.locator('.wc-expanded').waitFor();
    await still('map');
    await press('Escape');await view('run');
    await press('Escape');await view('pause');
    const before=await saved();
    assert.equal(before.n,4);assert(before.ids.length>=2);
    await button('Правила').press('Enter');
    await view('rules');await still('rules');
    await press('Escape');await view('pause');
    await button('Пройти урок').press('Enter');
    await word('Подбегите');
    await press('Escape');await view('pause');
    await button('Повторить задание').press('Enter');
    await word('Подбегите');await press('Escape');
    await button('Пропустить урок').press('Enter');
    await menu();
    assert.deepEqual(await saved(),before);
    await page.reload({waitUntil:'domcontentloaded'});
    await menu();
    await button('Новая').press('Enter');await view('replace');
    await press('Escape');await menu();
    assert.deepEqual(await saved(),before);
    // Complete the lesson using only normal keys. Lose the mill, recover
    // this same house, make the wrong sale, then switch ends on the mirror.
    await page.locator('.wc-choices .wc-plain').first().press('Enter');
    await word('Подбегите');
    await across(1435);await word('золотую черту');
    await hold('ArrowUp',984);await word('Первая монета');
    await still('coin');
    await word('Бот идёт');await word('Бот увёл');await still('loss');
    const crossing=3138;
    const travelled=await across(crossing+extra);
    await word('Верните мельницу');
    await still('intercept');await hold('ArrowUp',577);
    if(extra){
      // Reproduce a long miss and actually cross back on the same road.
      await word('Зайдите сверху');await still('wide');
      await across(crossing-travelled);await wait(300);await still('lined-up');
      await hold('ArrowDown',577);
    }
    await word('Мельница снова');await word('Доставьте три');
    await across(1460);await hold('ArrowUp',964);
    await word('Три вместо шести');await still('three');
    await primary();await word('Доставьте три');
    await press('Space');await word('Теперь за воротами');
    await still('six');await hold('ArrowUp',1100);
    await word('Тройка!');await wait(1640);await still('folding');
    await word('Мост открыт!');await still('lesson');
    assert.deepEqual(await saved(),before);
    await primary();await view('run');await press('Escape');await view('pause');
    const after=await saved();
    assert.deepEqual(before.ids,after.ids);
    assert(after.tick>=before.tick&&after.tick-before.tick<2*30);
    await button('English').press('Enter');
    await button('Settings').press('Enter');
    assert.equal(await button('Sound').getAttribute('aria-pressed'),'false');
    await button('Reduce motion').press('Enter');
    await primary();
    await button('Save and exit').press('Enter');
    await menu();await page.setViewportSize({width:915,height:396});
    await still('short');
    await primary();await view('run');
    await still('continued');
    assert.deepEqual(errors,[]);
    console.log('Catalogue, settings, keyboard, price, error, recovery and return to the same solo party passed.');
  }catch(error){
    await still('failed').catch(()=>{});
    throw error;
  }
}finally{
  writeFileSync(resolve(dir,'steps.json'),JSON.stringify({log,errors,steering},null,2));
  await browser?.close();
  stop();
  console.log('QA folder',dir.split(/[\\/]/).at(-1));
}
