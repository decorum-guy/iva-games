import test from 'node:test';
import { early, late, finale } from './qa-routes.mjs';
import assert from 'node:assert/strict';
import {
  LEVELS, ENEMY_INFO, createBattle, describe, legalActions,
  applyAction, intents, squareName,
} from './engine.js';

const kinds = {m:'move', p:'pass', r:'ring', w:'wait', s:'strike'};
function play(state, notation) {
  const kind = kinds[notation[0]];
  const action = legalActions(state).find(item => item.kind === kind && squareName(item.to) === notation.slice(1));
  assert.ok(action, `Encounter ${state.index + 1}, turn ${state.turn}: ${notation} must be legal`);
  return applyAction(state,action);
}
function playLine(state, line) {
  return line.split(' ').reduce(play,state);
}

for (const ally of ['cloth','pole']) {
  test(`${ally} can finish every map and both endings at full warmth`, () => {
    [...early,...late[ally]].forEach((line,i) => {
      const final = playLine(createBattle(i,ally),line);
      assert.equal(final.status,'won');
      assert.equal(final.hp,final.maxHp);
      assert.deepEqual(final.hero,final.exit);
      assert.equal(final.ending,null);
      assert.deepEqual(legalActions(final),[]);
      assert.ok(final.signals.every(lamp => lamp.lit));
    });
    for (const [ending,line] of Object.entries(finale[ally])) {
      const final = playLine(createBattle(7,ally),line);
      assert.equal(final.status,'won');
      assert.equal(final.phase,2);
      assert.equal(final.ending,ending);
      assert.equal(final.hp,final.maxHp);
      assert.equal(final.signals.every(lamp => lamp.lit),ending === 'relay');
    }
  });
}

test('all authored layouts have unique occupied squares, startup text, and visible legal first moves', () => {
  LEVELS.forEach((level,i) => {
    const s = createBattle(i);
    const cells = [s.hero,s.exit,...s.walls,...s.signals.map(x=>x.pos),...s.enemies.map(x=>x.pos)];
    if (s.plate) cells.push(s.plate);
    assert.equal(new Set(cells.map(squareName)).size,cells.length);
    assert.ok(cells.every(pos => pos.every(n => Number.isInteger(n) && n >= 0 && n < s.size)));
    assert.ok(legalActions(s).some(a => a.kind === 'move'));
    for (const lang of ['ru','en']) {
      assert.ok(level.title[lang] && level.brief[lang] && describe(s,lang));
      for (const enemy of s.enemies) assert.ok(ENEMY_INFO[enemy.kind].rule[lang]);
    }
  });
});

test('illegal or cancelled clicks cannot spend a turn or mutate saves', () => {
  const s = createBattle(0), saved = JSON.stringify(s);
  for (const input of [null, {}, {kind:'pass',to:[3,3]}, {kind:'move',to:[3,3]}, {kind:'move',to:[-1,5]}]) {
    assert.equal(applyAction(s,input),s);
  }
  const next=play(s,'mb4');
  assert.equal(JSON.stringify(s),saved);
  assert.deepEqual(play(JSON.parse(saved),'mb4'),next);
});

test('rook damage uses the published intention; a bell interrupts the current and next turn', () => {
  let s = play(createBattle(1),'mc1');
  const intent = intents(s)[0];
  assert.equal(intent.in,1);
  assert.ok(intent.cells.some(c => squareName(c)==='c1'));
  assert.equal(play(s,'wc1').hp,s.hp-1);
  s = play(s,'rc4');
  assert.equal(s.hp,s.maxHp);
  assert.equal(intents(s)[0].stunned,true);
  s=play(s,'wc1');
  assert.equal(s.hp,s.maxHp);
  assert.equal(intents(s)[0].stunned,false);
});

test('the second lamp waits its turn and the brake must be held for a complete beat', () => {
  let s=playLine(createBattle(2),'mc1 mc5 mb5');
  assert.equal(s.signals[1].lit,false);
  s=playLine(createBattle(3),'rb2 ma1 ma2 rb2 ma3');
  assert.equal(s.held,false);
  assert.equal(s.signals[1].active,false);
  assert.match(describe(s,'en'),/Hold/);
  s=play(s,'wa3');
  assert.equal(s.held,true);
  assert.equal(s.signals[1].active,true);
});

test('crossing the broken span requires the selected companion and one recovery turn', () => {
  for (const ally of ['cloth','pole']) {
    const s=playLine(createBattle(4,ally),'ma5 mb5');
    assert.ok(s.walls.filter(([x]) => x===2).length === s.size);
    assert.ok(legalActions(s).filter(a => a.kind==='move').every(a => a.to[0] < 2));
    const leap = ally==='cloth' ? 'pd3' : 'pd6';
    const next = play(s,leap);
    assert.equal(next.abilityCooldown,1);
    assert.ok(legalActions(next).every(a=>a.kind!=='pass'));
    assert.ok(legalActions(play(next,'w'+squareName(next.hero))).some(a=>a.kind==='pass'));
  }
});

test('the boss switches to the visible previous track; defeat freezes the position and retry restores the opening', () => {
  const start = createBattle(7,'cloth');
  const before = playLine(start,'pb2 md2 pf4');
  assert.equal(before.phase,1);
  let s=play(before,'mf5');
  assert.equal(s.phase,2);
  assert.ok(s.message.en.includes('track'));
  const echo = intents(s).find(t => t.kind==='boss');
  assert.deepEqual(echo.from,before.hero);
  assert.equal(echo.in,1);
  assert.ok(echo.cells.some(p=>squareName(p)==='f5'));
  s=playLine(s,'wf5 wf5');
  assert.equal(s.hp,0);
  assert.equal(s.status,'lost');
  assert.deepEqual(legalActions(s),[]);
  assert.deepEqual(createBattle(7,'cloth'),start);
});

test('walking from A6 to B6 cannot light the relay lamp or earn the shared ending', () => {
  const approach = playLine(createBattle(7,'cloth'),'pb2 md2 pf4 mf5 pd3 ma3 ma6');
  const onLamp = play(approach,'mb6');
  assert.equal(onLamp.status,'playing');
  assert.equal(onLamp.signals.at(-1).lit,false);
  assert.match(onLamp.message.ru,/Переправой.*Доры/);
  assert.match(onLamp.message.en,/Cross.*Dora/);
  assert.match(describe(onLamp,'en'),/Cross.*B6.*D4/);
  assert.match(describe(onLamp,'ru'),/Переправа.*B6.*D4/);
  assert.equal(play(onLamp,'wb6').signals.at(-1).lit,false);
  const atExit = playLine(onLamp,'pc5 md5 pe6 mf6');
  assert.equal(atExit.status,'playing');
  assert.equal(atExit.ending,null);
});

for (const ally of ['cloth','pole']) {
  test(`the final lamp ignites on an explicit ${ally} crossing`, () => {
    let s=createBattle(7,ally);
    for (const step of finale[ally].relay.split(' ')) {
      const wasLit=s.signals.at(-1).lit;
      s=play(s,step);
      if (!wasLit && s.signals.at(-1).lit) assert.equal(step,'pb6');
    }
    assert.equal(s.ending,'relay');
  });
}

for (const ally of ['cloth', 'pole']) {
  test('the tower guide only offers a crossing or strike on a legal turn for ' + ally, () => {
    let battle = createBattle(7, ally);
    let opportunities = 0;
    for (const move of finale[ally].relay.split(' ')) {
      battle = play(battle, move);
      if (battle.phase !== 2 || battle.signals.at(-1).lit) continue;
      const legal = legalActions(battle);
      const canLight = legal.some(a => a.kind === 'pass' && squareName(a.to) === 'b6');
      const canStrike = legal.some(a => a.kind === 'strike');
      assert.equal(describe(battle, 'ru').includes('Выберите «Переправа»'), canLight);
      assert.equal(describe(battle, 'en').includes('Choose Cross'), canLight);
      assert.equal(describe(battle, 'ru').includes('Ударьте'), canStrike);
      assert.equal(describe(battle, 'en').includes('Strike the ringer'), canStrike);
      if (battle.abilityCooldown) assert.match(describe(battle, 'en'), /recharging/);
      if (move === 'mf5') assert.match(describe(battle), ally === 'cloth' ? /C5/ : /D5/);
      opportunities += Number(canLight);
    }
    assert.equal(opportunities, 1);
  });
}
