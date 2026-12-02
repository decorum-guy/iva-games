// node audio-src/browser-audit.mjs http://127.0.0.1:PORT/ /tmp/mix-check.webm
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { installAudioRecorder, saveAudioRecording } from './capture.mjs';
const base=process.argv[2];
if (!base) throw new Error('Supply the absolute game source server URL');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium', args:['--no-sandbox']});
const page=await browser.newPage();
try {
  await installAudioRecorder(page);
  await page.goto(new URL('music.html',base).href);
  const lengths=await page.locator('audio').evaluateAll(async audios=>{
    await Promise.all(audios.map(a=>a.readyState ? Promise.resolve() : new Promise((ok,fail)=>{a.onloadedmetadata=ok;a.onerror=fail})));
    return audios.map(a=>a.duration);
  });
  assert.equal(lengths.length,4); assert.ok(lengths.every(n=>n>95));
  await page.locator('#language').click(); assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.evaluate(async () => {
    const {sound}=await import('./sound.js');
    window.addEventListener('click',()=>sound.unlock(),{once:true});window.qaSound=sound;
    window.qaContexts=[];const NativeContext=window.AudioContext;window.AudioContext=class extends NativeContext {constructor(...a){super(...a);window.qaContexts.push(this);}};
  });
  await page.locator('h1').click();
  await page.evaluate(()=>window.qaSound.scene('intro')); await page.waitForTimeout(3800);
  for(const name of ['step','wood','cloth','metal','command','signal','hit']){
    await page.evaluate(n=>window.qaSound.fx(n),name);await page.waitForTimeout(540);
  }
  await page.evaluate(()=>{window.qaSound.scene('boss');window.qaSound.scene('boss2');window.qaSound.scene('boss2')});await page.waitForTimeout(1900);
  await page.evaluate(()=>{window.qaSound.volume(.58,.8);for(let i=0;i<10;i++)window.qaSound.fx('step');window.qaSound.pause(true)});
  await page.waitForTimeout(600);assert.equal(await page.evaluate(()=>window.qaContexts[0].state),'suspended');
  const a=await page.evaluate(()=>window.qaContexts[0].currentTime);
  await page.evaluate(()=>{
    const NativeAudio=window.Audio;window.Audio=class extends NativeAudio {constructor(...args){super(...args);window.testSample=this;}};
    window.qaSound.sample();
  });
  await page.waitForFunction(()=>window.testSample?.ended);
  assert.equal(await page.evaluate(()=>window.qaContexts[0].currentTime),a);
  assert.ok(await page.evaluate(()=>window.testSample.duration > 1.25));
  await page.evaluate(()=>window.qaSound.pause(false));await page.waitForTimeout(600);
  await page.evaluate(()=>{window.qaSound.scene('boss');window.qaSound.fx('command')});await page.waitForTimeout(1200);
  await page.evaluate(()=>{window.qaSound.scene('finale');window.qaSound.fx('metal')});await page.waitForTimeout(1900);
  await page.evaluate(()=>window.qaSound.scene('quiet'));await page.waitForTimeout(1200);
  const narration = await page.evaluate(async () => {
    const sound = window.qaSound;
    const callbacks = [];
    let requestBegan, finishRequest;
    const began = new Promise(resolve => { requestBegan = resolve; });
    const release = new Promise(resolve => { finishRequest = resolve; });
    const realFetch = window.fetch;
    window.fetch = async (url, options) => {
      if (url !== './late-narration') return realFetch(url, options);
      requestBegan(); await release;
      return realFetch('./assets/audio/river.mp3');
    };
    const stale = sound.narrate('./late-narration', () => callbacks.push('stale'));
    await began; sound.stopNarration(); finishRequest();
    window.fetch = realFetch;
    const started = await sound.narrate('./assets/audio/signal-1.wav', ok => callbacks.push(ok));
    sound.pause(true);
    await new Promise(resolve => setTimeout(resolve, 1250));
    const whilePaused = callbacks.slice();
    sound.pause(false);
    await new Promise(resolve => setTimeout(resolve, 1650));
    const staleStarted = await stale;
    const failed = await sound.narrate('./missing-audio-probe.ogg', ok => callbacks.push(ok));
    return { started, staleStarted, failed, whilePaused, callbacks };
  });
  assert.deepEqual(narration, {started:true, staleStarted:false, failed:false, whilePaused:[], callbacks:[true,false]});
  await saveAudioRecording(page,process.argv[3] || '/tmp/bell-mix.webm');
  console.log(JSON.stringify({tracks:lengths,pause:'clock frozen',capture:'saved'}));
} finally { await browser.close(); }
