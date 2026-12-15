// Use the very same scene inputs in platform CI and in the local Node suite.
// The two full-length SQLite marathons run separately via the workspace test.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CrownsRuntime } from '../src/runtime.ts';
import { RULES, CONTENT, HZ } from '../src/model.ts';

test('continuous ribbon sweeps and the last payable tick',async()=>{await import('./geometry.mjs')});
test('balanced starts, protected births and market supply',async()=>{await import('./market.mjs')});
test('both sides of a contested bridge for two and four',async()=>{await import('./bridge.mjs')});
test('alternate junctions and a false alarm across water',async()=>{await import('./forks.mjs')});
test('two night waves and opposite parade streams',async()=>{await import('./streams.mjs')});
test('all founder arches leave the decks passable',async()=>{await import('./piers.mjs')});
test('actual catch, transfer and receipt in the crossing replay',async()=>{await import('./film.mjs')});
test('the first street paid for this exact bridge',async()=>{await import('./album.mjs')});
test('weather, boats and the final gate',async()=>{await import('./festivals.mjs')});
test('loss, recovery and a mirrored pricing question',async()=>{await import('./lesson.mjs')});
test('the first direction survives a long first frame',async()=>{await import('./timeline.mjs')});
test('stale steering, a silent transport and an expired edge',async()=>{await import('./connection.mjs')});
test('late server ticks and participant-only intermission votes',async()=>{await import('./cadence.mjs')});
test('the crown and boots clear the HUD on six screens',async()=>{await import('./lens.mjs')});
test('seeking restores the street, camera and planted feet',async()=>{await import('./rewind.mjs')});
test('bridge countdown, value hint and conflicting pins',async()=>{await import('./signs.mjs')});
test('a late receipt survives a gap in the event stream',async()=>{await import('./receipts.mjs')});
test('boots stay on the deck',async()=>{await import('./feet.mjs')});
test('the old tab stays silent and cannot award a second crown',async()=>{
  const game=new CrownsRuntime(':memory:',false);
  try {
    const {matchId:id}=await game.createMatch({
      roomId:'courtyard',startCommandId:'one',settings:{},rulesVersion:RULES,contentVersion:CONTENT,
      participants:['a','b'].map((playerId,seatIndex)=>({
        seatIndex,participantId:'seat'+seatIndex,displayName:playerId,controller:{kind:'human',playerId},playerId,
      })),
    });
    await game.liveConnect(id,'a','first');
    game.advanceTicks(4*HZ);
    await game.liveConnect(id,'a','new');
    game.liveDisconnect(id,'a','first');
    const before=await game.liveSnapshot(id,'a','new');
    const payload={x:0,z:-1,round:1,phase:'run',tick:before.tick,ready:false,away:false,turn:0};
    assert.throws(()=>game.liveInput(id,'a',{epoch:'first',seq:7,payload}),{code:'STALE_EPOCH'});
    await assert.rejects(game.viewForPlayer(id,'guest'),{code:'FORBIDDEN'});
    let seq=0,after=before;
    while(after.view.valley.streets[0].row.length===1 && seq<60) {
      game.liveInput(id,'a',{epoch:'new',seq:++seq,payload:{...payload,tick:after.tick}});
      game.advanceTicks(4);
      after=await game.liveSnapshot(id,'a','new');
    }
    const row=after.view.valley.streets[0].row;
    assert.equal(row.length,2);
    for(let i=0;i<5;i++){
      game.liveInput(id,'a',{epoch:'new',seq:++seq,payload:{...payload,z:0,turn:1,tick:after.tick}});
    }
    game.advanceTicks(1);
    const {view:{valley},lastAcceptedSeq}=await game.liveSnapshot(id,'a','new');
    assert.equal(lastAcceptedSeq,seq);
    assert.deepEqual(valley.streets[0].row.map(h=>h.id),row.map(h=>h.id).reverse());
    assert.equal(valley.events.filter(e=>e.kind==='flip').length,1);
    assert(!('seed' in valley||'bag' in valley||'pending' in valley));
  } finally { game.close(); }
});
