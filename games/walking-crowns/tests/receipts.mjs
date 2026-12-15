import assert from 'node:assert/strict';
import { branch } from './bridge.ts';
import { HZ } from '../src/model.ts';
import { snapshot } from '../src/wire.ts';
import { Receipts } from '../src/receipts.ts';
import { quantity } from '../src/emblems.ts';

assert.deepEqual([0,1,3,111,113,121,134,158].map(n=>quantity('ru',n,'house')),
  ['0 домов','1 дом','3 дома','111 домов','113 домов','121 дом','134 дома','158 домов']);
assert.deepEqual([1,2,12,43].map(n=>quantity('ru',n,'set')),['1 тройка','2 тройки','12 троек','43 тройки']);
assert.equal(quantity('en',1,'set'),'1 set');
assert.equal(quantity('en',3,'house'),'3 houses');

const wallet=new Receipts();
const before=branch(false,1),crossed=branch(false,15);
assert.equal(wallet.observe(before,0),undefined);
assert.equal(wallet.observe(crossed,0),undefined); // normal three-second receipt
assert.equal(wallet.observe(crossed,0),undefined);

const later=structuredClone(crossed);
later.tick+=14*HZ;
const {valley}=snapshot(later,0,[]);
assert.deepEqual(valley.events,[]);
const asleep=new Receipts();
assert.equal(asleep.observe(before,0),undefined);
const expected={total:false,coins:6,counts:[1,1,1],sets:1};
assert.deepEqual(asleep.observe(valley,0),expected);
assert.equal(asleep.observe(valley,0),undefined);
assert.equal(wallet.observe(valley,0),undefined);
assert.deepEqual(new Receipts().observe(valley,0),{...expected,total:true});
assert.equal(new Receipts().observe(valley,1),undefined);

// Three one-house trips on different streets do not pay a triple.
// The same families in another owner's quarter have no bearing on the bill.
const town=structuredClone(valley);
town.districts.push({gate:1,seat:0,counts:[1,0,0]},{gate:1,seat:1,counts:[4,3,3]});
town.streets[0].score+=3;
town.streets[0].returns+=3;
town.districts[0].counts[1]++;
town.districts[0].counts[2]++;
assert.deepEqual(asleep.observe(town,0),{...expected,coins:3,sets:0});
assert.deepEqual(new Receipts().observe(town,0),{total:true,coins:9,sets:1,counts:[2,2,2]});
assert.equal(asleep.observe(town,0),undefined);
