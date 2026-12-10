/** Isolated real HTTP/SQLite quotes. Prepared four-seat position; no external messages. */
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import Database from 'better-sqlite3';
import {chromium,expect} from '@playwright/test';
import {createFeedbackHarness} from './district-feedback-fixtures.mjs';

const h=await createFeedbackHarness({scenarioIds:['patrol']});
const artifacts=join(process.cwd(),'.qa','district-revote');
await mkdir(artifacts,{recursive:true});
const [a,b]=h.clients;
let browser;
const stock=values=>({wood:0,brick:0,grain:0,wool:0,ore:0,...values});
const current=async client=>(await client.request(`/rooms/${room.roomId}/match`)).view;
async function post(client,payload) {
  for(let i=0;i<3;i++) {
    const v=await current(client);
    try {return (await client.request(`/rooms/${room.roomId}/actions`,{actionId:randomUUID(),expectedRevision:v.revision,payload:{phaseId:v.phaseId,...payload}})).view;}
    catch(error) {if(i===2 || !/STALE_REVISION/.test(error.message)) throw error;}
  }
}
let room;
try {
  room=(await a.request('/rooms',{gameId:'district',capacity:4,title:'TEST compact quotes',settings:{mapId:'two-shores',mapVersion:'2',newsPreset:'medium'}})).room;
  const path='/rooms/'+room.roomId;
  for(let i=0;i<2;i++) room=(await a.request(path+'/bots',{difficulty:'normal',expectedRevision:room.revision})).room;
  const invitation=(await a.request(path+'/invitations',{playerId:b.user.playerId})).invitation;
  await b.request('/invitations/'+invitation.invitationId+'/accept',{});
  room=(await b.request(path+'/join',{})).room;
  for(const c of [a,b]) await c.request(path+'/ready',{ready:true,expectedRevision:room.revision});
  room=(await a.request(path+'/start',{expectedRevision:room.revision})).room;
  await h.stop();
  const database=join(h.directory,'runtime.sqlite');
  let db=new Database(database);
  const baseline=JSON.parse(db.prepare('SELECT state_json FROM district_territorial_matches WHERE match_id=?').pluck().get(room.matchId));
  db.close();
  const owner=baseline.participants.find(p=>p.controller.playerId===a.user.playerId).participantId;
  const other=baseline.participants.find(p=>p.controller.playerId===b.user.playerId).participantId;
  const bots=baseline.participants.filter(p=>p.controller.kind==='bot');
  async function reset(noneAgree=false,bankReady=false) {
    await h.stop();
    const s=structuredClone(baseline);
    s.phase='play';s.turn=1;s.round=1;s.activeIndex=0;s.deadlineAt=Date.now()+150_000;
    s.offers=[];s.offerHistory=[];s.history=[];s.offerNumber=0;delete s.botSchedule;
    s.news.processedRound=1;s.news.nextRound=1000;
    for(const p of s.participants) s.players[p.participantId].hand=stock({});
    s.players[owner].hand=bankReady?stock({wood:4}):stock({wood:1,brick:1,ore:1});
    s.players[other].hand=stock({brick:1});if(!noneAgree) s.players[bots[0].participantId].hand=stock({brick:1});
    for(const key of Object.keys(s.bank)) s.bank[key]=s.rules.stockPerResource-Object.values(s.players).reduce((n,p)=>n+p.hand[key],0);
    // Stable wide gap between the two bot replies makes the delayed-POST regression deterministic.
    let seed=0;
    const draw=(offer,id)=>parseInt(createHash('sha256').update(JSON.stringify([String(seed),offer,id])).digest('hex').slice(0,8),16)%401;
    while(draw('offer-5',bots[0].participantId)>20 || draw('offer-6',bots[1].participantId)<380)seed++;
    db=new Database(database);db.prepare('UPDATE district_territorial_matches SET state_json=?,bot_seed=? WHERE match_id=?').run(JSON.stringify(s),String(seed),room.matchId);db.close();
    await h.start();
    return s;
  }
  browser=await chromium.launch({headless:true,args:['--mute-audio'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
  const before=await reset();
  const contexts=await Promise.all([0,1].map(i=>browser.newContext({storageState:h.manifest.accounts[i].storageState,viewport:{width:i?390:1280,height:844},hasTouch:!!i})));
  for(const context of contexts)await context.addInitScript(()=>localStorage.setItem('iva.portal.language','en'));
  const pages=await Promise.all(contexts.map(c=>c.newPage()));
  for(const page of pages){await page.goto(h.origin+path);await expect(page.locator('.territorial-board')).toBeVisible();await page.evaluate(()=>document.fonts.ready);}
  for(const page of pages){await expect(page.getByRole('button',{name:'With bank',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'With bank',exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'With players',exact:true})).toBeVisible();}
  const sent=await post(a,{type:'offer',targetId:other,give:stock({wood:1,ore:1}),receive:stock({brick:1})});
  const offer=sent.offers.find(o=>o.targetId===other);
  const incoming=pages[1].locator(`[data-offer-id="${offer.id}"]`);
  const outgoing=pages[0].locator(`[data-offer-id="${offer.id}"]`);
  await expect(incoming).toBeVisible();
  await expect(outgoing).toBeVisible();
  const actionRoute = `**/api/platform/v1/rooms/${room.roomId}/actions`;
  const staleResponses = [];
  await pages[1].route(actionRoute, async route => {
    const command = route.request().postDataJSON();
    if (command.payload.type === 'decline' && staleResponses.length === 0) {
      await post(b,{type:'offer',targetId:owner,give:stock({brick:1}),receive:stock({grain:1})});
    }
    const response = await route.fetch();
    staleResponses.push(response.status());
    if (response.status() === 409) assert.equal((await response.json()).error.code, 'STALE_REVISION');
    await route.fulfill({response});
  });
  const box=await outgoing.boundingBox();
  async function clickReply(type){
    await incoming.getByRole('button',{name:type==='accept'?'Accept':'Decline',exact:true}).scrollIntoViewIfNeeded();
    const reply=pages[1].waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/actions')&&r.status()!==409);
    await incoming.getByRole('button',{name:type==='accept'?'Accept':'Decline',exact:true}).tap();
    const response=await reply;assert.equal(response.status(),200,JSON.stringify(await response.json()));
    await expect(outgoing).toHaveAttribute('data-offer-status',type==='accept'?'agreed':'declined');
    assert.deepEqual((await current(a)).you.hand,before.players[owner].hand);
    assert.deepEqual((await current(b)).you.hand,before.players[other].hand);
    const now=await outgoing.boundingBox();assert.equal(now.width,box.width);assert.equal(now.height,box.height);
  }
  await clickReply('decline');
  assert.deepEqual(staleResponses,[409,200]);
  await pages[1].unroute(actionRoute);
  await expect(incoming).not.toContainText('The response was not confirmed');
  await outgoing.getByRole('button',{name:/ · Declined$/}).click();
  await expect(pages[0].locator('.territory-floating-text')).toHaveText('Declined');
  await pages[1].reload();await expect(incoming).toHaveAttribute('data-offer-status','declined');
  await clickReply('accept');await clickReply('decline');await clickReply('accept');
  await pages[1].screenshot({path:join(artifacts,'revote-mobile.png')});
  await expect.poll(async()=>{const v=await current(a);return v.serverNow>=offer.responseDeadlineAt;},{timeout:12000}).toBe(true);
  await expect(incoming.getByRole('button',{name:'Decline',exact:true})).toBeDisabled();
  const selected=await post(a,{type:'accept',offerId:offer.id});
  assert.deepEqual(selected.you.hand,stock({brick:2}));assert.deepEqual((await current(b)).you.hand,stock({wood:1,ore:1}));
  const missing = await post(a, {type:'offer',targetId:other,give:stock({brick:1}),receive:stock({wool:1})});
  const missingOffer=missing.offers.find(o=>o.targetId===other);
  const missingCard=pages[1].locator(`[data-offer-id="${missingOffer.id}"]`);
  await expect(missingCard.getByRole('button',{name:'Accept',exact:true})).toBeDisabled();
  await expect(missingCard.getByText('Missing: 1 Wool',{exact:true})).toBeVisible();
  await expect(missingCard.getByRole('button',{name:'Decline',exact:true})).toBeEnabled();
  await reset(false,true);await pages[0].reload();await expect(pages[0].getByRole('button',{name:'With bank',exact:true})).toBeEnabled();await pages[0].getByRole('button',{name:'With bank',exact:true}).click();await expect(pages[0].getByRole('region',{name:'Bank exchange',exact:true})).toBeVisible();await pages[0].screenshot({path:join(artifacts,'bank-entry-desktop.png')});
  await writeFile(join(artifacts,'result.json'),JSON.stringify({passed:true,realHttp:true,touchEmulation:true,physicalDevice:false,staleResponses,missingWoolShown:true,changes:['decline','accept','decline','accept'],refreshPreserved:true,originalDeadline:offer.responseDeadlineAt,noPaymentUntilSelection:true},null,2));
  console.log(JSON.stringify({passed:true,artifacts}));
} finally {await browser?.close();await h.stop();}
