// Run against the served game source, e.g. node audio-src/slow-turn.mjs http://127.0.0.1:4375/ /tmp/slow.webm
// The clock runs in real time for about 2m37s. A formerly repeated opening was due at 2m28s.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { installAudioRecorder, saveAudioRecording } from './capture.mjs';

const [base, path, expected = '1'] = process.argv.slice(2);
if (!base || !path) throw new Error('Provide the source URL and the output WebM file');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium', args:['--no-sandbox']});
try {
  const page = await browser.newPage();
  await installAudioRecorder(page);
  await page.goto(new URL('music.html',base).href);
  await page.evaluate(async () => {
    const {sound} = await import('./sound.js');
    const start = AudioBufferSourceNode.prototype.start;
    window.pieceOnsets = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.duration > 90) {
        window.pieceClock = this.context;
        window.pieceOnsets.push(this.context.currentTime);
      }
      return start.apply(this,args);
    };
    window.addEventListener('click',()=>{ sound.unlock(); sound.scene('intro'); },{once:true});
  });
  await page.locator('h1').click();
  await page.waitForFunction(()=>window.pieceOnsets.length > 0);
  await page.waitForFunction(()=>window.pieceClock.currentTime - window.pieceOnsets[0] > 157, null, {timeout:180000,polling:500});
  const times = await page.evaluate(()=>window.pieceOnsets);
  await saveAudioRecording(page,path);
  console.log(JSON.stringify({musicOnsets:times, recording:path}));
  assert.equal(times.length, Number(expected));
} finally { await browser.close(); }
