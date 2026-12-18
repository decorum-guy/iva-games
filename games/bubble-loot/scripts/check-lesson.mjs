// Run from the repository root after building platform and portal.
// This uses normal keyboard input and observes the rendered, compiled client.
// The page clock, the world and browser storage stay under the game's control.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from './launch.mjs';

const options=new Set(process.argv.slice(2));
const repeat=options.has('--repeat'), duringPull=options.has('--winch');
const jam=options.has('--together')||options.has('--opposite');
const local=await preview();
let browser;
try {
  browser=await chromium.launch({channel:options.has('--chromium')?undefined:'chrome',
    headless:!options.has('--show'),args:['--disable-background-networking']});
  const p=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1,locale:'ru-RU'});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  const ax=await p.context().newCDPSession(p);
  await ax.send('Accessibility.enable');
  const press=key=>p.keyboard.press(key);
  async function activate(name) {
    const button=p.getByRole('button',{name}).first();
    await button.waitFor({state:'visible',timeout:30000});
    for(let i=0;!await button.evaluate(el=>el===document.activeElement);i++){
      assert(i<28,'Tab cannot reach '+name);
      await press('Tab');
    }
    await press('Enter');
  }
  const field=key=>p.locator('[data-bl="'+key+'"]');
  const read=key=>field(key).textContent();
  const see=(key,value,timeout=14000)=>field(key).filter({hasText:value}).waitFor({state:'visible',timeout});
  async function steer(key,ms,dash=false) {
    await p.keyboard.down(key);
    if(dash)await press('Shift');
    await p.waitForTimeout(ms);
    await p.keyboard.up(key);
  }
  await p.goto(local.origin+'/games/bubble-loot');
  await p.locator('.bl-home').waitFor();
  await p.evaluate(()=>{
    const changes=[],keys=[];
    const watch=()=>{
      const hud=document.querySelector('.bl-hud');
      if(!hud||hud.hidden)return;
      const text=k=>hud.querySelector('[data-bl="'+k+'"]').textContent.trim();
      const entry=['bank','goal','action','hint','toast'].map(text);
      if(!changes.length||entry.join('|')!==changes.at(-1).join('|'))changes.push(entry);
    };
    new MutationObserver(watch).observe(document.querySelector('.bl-app'),{
      subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden'],
    });
    window.addEventListener('keydown',e=>keys.push({time:performance.now(),real:e.isTrusted&&!e.repeat,code:e.code}),true);
    window.review={changes,keys};
  });
  await activate(/Урок/);
  await see('action','Зацепить');
  assert.match(await read('hint'),/Отправь лампу/);
  await press('Space');
  await see('hint','Балка');
  assert.equal(await read('bank'),'0');
  await press('Space');
  await see('action','Зацепить');
  await press('Space');
  await see('action','Отцепить');
  await steer('ArrowRight',139,true);
  await see('bank',/^2$/);
  if(duringPull){
    // Three genuine gestures on the leaving lamp must not steer an unseen piano.
    for(const k of ['fish','stroke','ping'])assert(await field(k).isDisabled());
    await press('Space');await press('e');await press('Shift');
  }
  await see('hint','Зацепи левый край рояля');
  for(const k of ['fish','stroke','ping'])assert(await field(k).isEnabled());
  await see('action','Зацепить');
  await p.waitForTimeout(500);
  if(!jam){
    await press('Space');
    await p.waitForTimeout(3200);
    await press('e');
  }else{
    const opposite=options.has('--opposite');
    await press('e');
    if(opposite)await p.waitForTimeout(3000);
    await press('Space');
    await see('hint','Заклинило');
    await p.waitForTimeout(1700);
    assert.match(await read('hint'),/Заклинило/);
    await press('Space');
    if(!opposite)await steer('ArrowDown',593);
    await steer('ArrowRight',opposite?224:337);
    assert.doesNotMatch(await read('hint'),/Заклинило/);
    await p.waitForTimeout(opposite?1450:1140);
    await press('Space');
  }
  await see('bank',/^9$/);
  await see('toast',/Рояль · \+7 в общую кассу/);
  await p.locator('.bl-end').waitFor();
  if(repeat){
    await activate('Ещё раз');
    await see('hint','Отправь лампу');
    assert.equal(await read('toast'),'');
    await press('Escape');
    await activate('Пропустить и в рейс');
  }else await activate('В рейс');
  await p.locator('.bl-hud').waitFor({state:'visible'});
  assert.equal(await read('bank'),'0');
  assert.equal((await read('goal')).trim(),'/ 168');
  assert.equal(await read('clock'),'3:00');
  const toast=field('toast');
  assert.equal(await toast.getAttribute('role'),'status');
  assert.equal(await toast.getAttribute('aria-live'),'polite');
  assert.equal(await toast.textContent(),'');
  const tree=await ax.send('Accessibility.getFullAXTree');
  const spoken=tree.nodes.filter(n=>!n.ignored).map(n=>n.name?.value||'').join(' ');
  assert.doesNotMatch(spoken+' '+await p.locator('.bl-app').innerText(),/\+7 |Рояль|Урок пройден/);
  const {changes,keys}=await p.evaluate(()=>window.review);
  assert(keys.every(k=>k.real));
  assert(changes.every(([bank,goal])=>bank&&goal));
  const clips=changes.filter(([,goal])=>goal==='/ 168');
  assert(clips.length&&clips.every(([bank,,,,toast])=>bank==='0'&&!toast));
  assert.equal(changes.filter(([,,,h])=>h.includes('Заклинило')).length>0,jam);
  assert.equal(changes.filter(([,,act],i)=>act==='Отцепить'&&changes[i-1]?.[2]!==act).length,jam?4:3);
  assert.deepEqual(errors,[]);
  const fish=keys.filter(k=>k.code==='Space');
  const delay=keys.findLast(k=>k.code==='KeyE').time-fish[duringPull?4:3].time;
  console.log({browser:browser.version(),repeat,jam,duringPull,signalMs:Math.round(delay),
    fishPresses:fish.length,lesson:'9/9',voyage:'0/168',receiptCleared:true});
}finally{
  await browser?.close();
  await local.close();
}
