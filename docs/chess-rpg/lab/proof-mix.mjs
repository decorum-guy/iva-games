// Capture the built guest game, using its own Web Audio master and ordinary UI.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = new URL(process.env.PROOF_ORIGIN);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname), 'Local test server required');
const output = '.qa/rpg-pre/proof-audio';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage({ locale: 'ru-RU' });
  const cues = {}, fetched = [], errors = [];
  page.on('response', response => {
    const name = new URL(response.url()).pathname.split('/').pop();
    if (name.endsWith('.mp3')) fetched.push([name, response.status()]);
  });
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    let capture;
    AudioNode.prototype.connect = function (destination, ...args) {
      if (!capture && destination instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        const sink = this.context.createMediaStreamDestination();
        connect.call(this, sink);
        const recorder = new MediaRecorder(sink.stream, {mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:192000});
        const chunks = [];
        const blob = new Promise((resolve, reject) => {
          recorder.ondataavailable = e => chunks.push(e.data);
          recorder.onstop = () => resolve(new Blob(chunks));
          recorder.onerror = e => reject(e.error);
        });
        capture = { recorder, blob, start: performance.now(), ctx: this.context };
        recorder.start(200);
      }
      return connect.call(this, destination, ...args);
    };
    window.proofAudioMark = () => (performance.now() - capture.start) / 1000;
    window.proofAudioDone = async () => {
      const {recorder,blob,ctx} = capture;
      recorder.stop();
      const bytes = new Uint8Array(await (await blob).arrayBuffer());
      let binary='';
      for(let i=0;i<bytes.length;i+=0x4000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x4000));
      return {encoded:btoa(binary),rate:ctx.sampleRate,state:ctx.state};
    };
  });
  const button = name => page.getByRole('button', {name, exact: typeof name === 'string'}).first().click();
  const mark = async name => { cues[name] = await page.evaluate(() => window.proofAudioMark()); };
  await page.goto(new URL('/games', origin).href);
  await page.locator('article').filter({hasText:'Пробный оттиск'}).getByRole('link',{name:'Играть'}).click();
  await button('Новая игра');
  await mark('opening');
  await page.waitForTimeout(4200);
  await button('Посмотреть листок');
  await button('Вставить оттиск в раму');
  for(const square of ['A4','C4','E4']){
    if(square==='E4')await mark('finalMove');
    await button(new RegExp('^'+square+' ·'));
    await page.waitForTimeout(1000);
  }
  assert.equal(await page.getByRole('heading',{name:'Ада здесь'}).count(),1);
  await mark('paper');
  await page.waitForTimeout(1300);
  const {encoded,rate,state} = await page.evaluate(()=>window.proofAudioDone());
  const data=Buffer.from(encoded,'base64');
  assert.ok(data.length>5000);
  assert.deepEqual(errors,[]);
  assert.ok(fetched.some(([n,status])=>n.startsWith('lever-')&&status===200));
  assert.ok(fetched.some(([n,status])=>n.startsWith('slip-')&&status===200));
  assert.equal(state,'running');
  const info = {browser:browser.version(),rate,state,cues,fetched,bytes:data.length,errors};
  await writeFile(join(output,'chapter.webm'),data);
  await writeFile(join(output,'chapter.json'),JSON.stringify(info,null,2)+'\n');
  console.log(info);
} finally {
  await browser.close();
}
