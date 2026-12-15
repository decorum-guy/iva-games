import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../../../',import.meta.url)));
mkdirSync('.qa/walking-crowns',{recursive:true});
// Exercise a relative JS require under a walking-crowns directory even
// when this checkout has an unrelated name (as on a CI worker).
const folder=mkdtempSync(resolve('.qa/walking-crowns/require-'));
writeFileSync(resolve(folder,'database.js'),"'use strict';");
createRequire(resolve(folder,'index.js'))('./database');
for(const test of ['geometry','market','forks','streams','piers','bridge','film','album','festivals','lesson','timeline','lens','rewind','signs','receipts','feet','connection','cadence','runtime']){
  console.log('— '+test);
  await import('../tests/'+test+'.mjs');
}
