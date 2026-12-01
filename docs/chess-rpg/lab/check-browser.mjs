/** Interactive preproduction stand only. Start its Vite server first. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  boards,
  prepare,
  choices,
  transition,
  describe,
  label,
  terminal,
} from './board.mjs';
import { exitWitness } from './tactics.mjs';

const server = process.env.RPG_LAB_ORIGIN ?? 'http://127.0.0.1:54628';
const output = resolve(process.env.RPG_QA_OUTPUT ?? '.qa/rpg-pre/browser');
const sha = (data) => createHash('sha256').update(data).digest('hex');
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const fixture = prepare(boards.ford);
const saveKey = 'iva.grass.preproduction.ford.1';
const assets = [
  'gate.wav',
  'gate.webp',
  'lead-ewe.glb',
  'lika.glb',
  'sheepdog.glb',
  'lika-bust.png',
  'dog-bust.png',
  'pasture.webp',
  'valley.webp',
].map((name) => 'assets/' + name);
const labDir = fileURLToPath(new URL('.', import.meta.url));
const versions = {};
for (const name of [
  ...assets,
  'scene.js',
  'scene.css',
  'index.html',
  'ewe.js',
  'yard.js',
  'board.mjs',
]) {
  versions[name] = sha(await readFile(resolve(labDir, name)));
}
const reports = [],
  start = new Date();
await mkdir(output, { recursive: true });
const windowed = process.env.RPG_QA_WINDOW === '1';
const browser = await chromium.launch({
  channel: 'chromium',
  headless: !windowed,
  args: [
    '--auto-select-tab-capture-source-by-title=Высота травы',
    '--allow-http-screen-capture',
    '--disable-features=Translate',
    '--use-angle=metal',
  ],
});
const button = (p, name) => p.getByRole('button', { name, exact: true });
const noOverflow = async (p) =>
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
const readSave = (p) =>
  p.evaluate((key) => JSON.parse(localStorage.getItem(key)), saveKey);
const touchOrClick = (loc, touch) => (touch ? loc.tap() : loc.click());
const screenshot = (p, file) =>
  p.screenshot({ path: resolve(output, file), type: 'jpeg', quality: 85 });

// The game constructs a detached HTMLAudioElement. Retain the real element so
// a hidden browser can observe its native playback without opening a capture picker.
function observeGameAudio() {
  window.Audio = new Proxy(window.Audio, {
    construct(Target, args, newTarget) {
      const element = Reflect.construct(Target, args, newTarget);
      if (
        new URL(element.src, location.href).pathname.match(
          /\/gate(?:-[^/]+)?\.wav$/,
        )
      ) {
        window.grassCue = element;
      }
      return element;
    },
  });
}

async function startOnArtClick(useTab) {
  function start(stream, label, ctx) {
    const tracks = stream.getAudioTracks();
    if (tracks.length !== 1) throw Error('Expected exactly one audio track');
    const recorder = new MediaRecorder(new MediaStream(tracks), {
      mimeType: 'audio/webm;codecs=opus',
    });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.start();
    return { recorder, chunks, stream, label, ctx };
  }
  async function capture() {
    if (useTab) {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: true,
        preferCurrentTab: true,
      });
      return start(stream, stream.getAudioTracks()[0]?.label);
    }
    const cue = window.grassCue;
    if (!cue) throw Error('The game did not create its gate cue');
    const ctx = new AudioContext();
    await ctx.resume();
    const tap = ctx.createMediaStreamDestination();
    cue.addEventListener(
      'playing',
      () => {
        const source = ctx.createMediaElementSource(cue);
        source.connect(ctx.destination);
        source.connect(tap);
      },
      { once: true },
    );
    return start(tap.stream, 'Game media element (Web Audio)', ctx);
  }
  document.querySelector('.art').addEventListener(
    'click',
    () => {
      window.grassRecorder = capture();
      window.grassRecorder.catch(() => {});
    },
    { once: true },
  );
}

async function recordGameCue() {
  const c = await browser.newContext({ locale: 'ru-RU' });
  let track, base64, elementPlayback;
  try {
    if (!windowed) await c.addInitScript(observeGameAudio);
    const p = await c.newPage();
    await p.goto(server);
    await button(p, 'Новая игра').waitFor();
    await p.evaluate(startOnArtClick, windowed);
    await p.getByRole('img').click();
    track = await p.evaluate(async () => {
      let timer;
      try {
        const capture = await Promise.race([
          window.grassRecorder,
          new Promise((_, reject) => {
            timer = setTimeout(
              () =>
                reject(Error('Audio capture did not start within 8 seconds')),
              8000,
            );
          }),
        ]);
        return capture.label;
      } finally {
        clearTimeout(timer);
      }
    });
    assert.equal(
      track,
      windowed ? 'Tab audio' : 'Game media element (Web Audio)',
    );
    await button(p, 'Новая игра').click();
    await delay(8500);
    if (!windowed) {
      await p.waitForFunction(() => window.grassCue.ended, undefined, {
        timeout: 5000,
      });
      elementPlayback = await p.evaluate(() => ({
        ended: window.grassCue.ended,
        mediaSeconds: window.grassCue.currentTime,
        volume: window.grassCue.volume,
        src: new URL(window.grassCue.currentSrc).pathname,
      }));
      assert.ok(elementPlayback.ended && elementPlayback.mediaSeconds >= 7.8);
    }
    base64 = await p.evaluate(async () => {
      const r = await window.grassRecorder;
      await new Promise((done) => {
        r.recorder.addEventListener('stop', done, { once: true });
        r.recorder.stop();
      });
      r.stream.getTracks().forEach((t) => t.stop());
      if (r.ctx) await r.ctx.close();
      return new Promise((done, reject) => {
        const reader = new FileReader();
        reader.onload = () => done(reader.result.split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(new Blob(r.chunks, { type: 'audio/webm' }));
      });
    });
  } finally {
    await c.close();
  }
  const stem = windowed ? 'gate-tab' : 'gate-element';
  const mediaPath = resolve(output, stem + '.webm'),
    wavPath = resolve(output, stem + '.wav');
  await writeFile(mediaPath, Buffer.from(base64, 'base64'));
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-i',
    mediaPath,
    '-ac',
    '1',
    '-ar',
    '24000',
    wavPath,
  ]);
  const source = await readFile(wavPath);
  const chunk = source.indexOf(Buffer.from('data', 'ascii'));
  assert.ok(chunk > 0);
  let peak = 0,
    sum = 0,
    count = 0;
  for (let i = chunk + 8; i + 1 < source.length; i += 2) {
    const s = source.readInt16LE(i) / 32768;
    peak = Math.max(peak, Math.abs(s));
    sum += s * s;
    count++;
  }
  const rms = Math.sqrt(sum / count);
  assert.ok(rms > 0.005 && peak < 0.98 && count / 24000 > 7.8);
  return {
    track,
    elementPlayback,
    file: stem + '.wav',
    seconds: count / 24000,
    peak,
    rms,
    wavSha256: sha(source),
  };
}

async function exercise(lang, narrow, exit) {
  const pre = performance.now(),
    id = lang + (narrow ? '-narrow' : '-desktop');
  const c = await browser.newContext({
    locale: lang === 'ru' ? 'ru-RU' : 'en-GB',
    viewport: narrow
      ? { width: 390, height: 844 }
      : { width: 1220, height: 800 },
    deviceScaleFactor: narrow ? 2 : 1,
    hasTouch: narrow,
    isMobile: narrow,
    reducedMotion: id === 'en-narrow' ? 'reduce' : 'no-preference',
  });
  try {
    const p = await c.newPage(),
      errors = [],
      received = {};
    p.setDefaultTimeout(7000);
    p.on('pageerror', (e) => errors.push(e.message));
    const assetsReady = [];
    p.on('response', (r) => {
      const path = new URL(r.url()).pathname.replace(/^\//, '');
      const canonical = assets.find(
        (name) =>
          name === path ||
          (path.startsWith(name.slice(0, name.lastIndexOf('.')) + '-') &&
            path.endsWith(name.slice(name.lastIndexOf('.')))),
      );
      if (
        r.ok() &&
        canonical &&
        ['media', 'image', 'fetch', 'xhr'].includes(r.request().resourceType())
      ) {
        assetsReady.push(
          r
            .body()
            .then((data) => {
              received[canonical] = sha(data);
            })
            .catch(() => {}),
        );
      }
    });
    const ui = async (ru, en) =>
      touchOrClick(button(p, lang === 'ru' ? ru : en), narrow);
    const text = (ru, en) => (lang === 'ru' ? ru : en);
    await p.goto(server);
    await button(p, 'Новая игра').waitFor();
    assert.equal(await readSave(p), null);
    if (lang === 'en') await touchOrClick(button(p, 'English'), narrow);
    await ui('Новая игра', 'New game');
    assert.match(
      await p.locator('.dialogue').innerText(),
      lang === 'ru' ? /Смотри на гвоздь/ : /Watch the nail/,
    );
    await noOverflow(p);
    await screenshot(p, id + '-dialogue.jpg');
    await ui('Прислушаться', 'Listen');
    await ui('Подойти к Яне', 'Go to Yana');
    assert.match(
      await p.locator('.aside').innerText(),
      lang === 'ru' ? /продать собаку/ : /dog must be sold/,
    );
    await ui('Открыть калитку', 'Open the gate');
    await p.locator('.overlay[data-visible="1"]').waitFor();
    const gpu = await p.locator('.overlay').evaluate((o) => {
      const gl = o.querySelector('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
        clip: o.dataset.clip,
        crew: [o.dataset.lika, o.dataset.dog],
        duration: Number(o.dataset.seconds),
      };
    });
    assert.match(gpu.version, /WebGL 2/);
    assert.equal(gpu.clip, 'Listen and step');
    assert.equal(gpu.duration, 1);
    assert.deepEqual(gpu.crew, ['Show the gate', 'Gather and leap']);
    let s = fixture.initial;
    const verify = async (state) => {
      const flock = p.locator('#sq-' + label(state.flock));
      assert.match(
        await flock.getAttribute('aria-label'),
        lang === 'ru' ? /ягнята/ : /lambs/,
      );
      for (const [i, name] of [
        text('Лика', 'Lika'),
        text('Собака', 'Dog'),
      ].entries()) {
        assert.ok(
          (
            await p
              .locator('#sq-' + label(state.pieces[i]))
              .getAttribute('aria-label')
          ).includes(name),
        );
      }
      await noOverflow(p);
    };
    const restore = async () => {
      const before = await readSave(p),
        beforeText = await p.locator('.eyebrow').innerText(),
        heading = await p.locator('h2').innerText();
      await p.reload();
      await ui('Продолжить', 'Continue');
      await p.locator('.overlay[data-visible="1"]').waitFor();
      assert.deepEqual(await readSave(p), before);
      assert.equal(await p.locator('h2').innerText(), heading);
      assert.equal(await p.locator('.eyebrow').innerText(), beforeText);
      await verify(s);
    };
    const route =
      exit === 'e3'
        ? ['rook@d1', 'rook@e1', 'dog@c3+']
        : exitWitness('ford', exit);
    const timings = [];
    for (const [index, token] of route.entries()) {
      const a = [...choices(fixture, s)].find((x) => describe(x) === token);
      assert.ok(a);
      const target = label(a.to);
      await ui(...(a.actor === 0 ? ['Лика', 'Lika'] : ['Собака', 'Dog']));
      const square = p.locator('#sq-' + target);
      assert.match(await square.getAttribute('class'), /reachable/);
      if (!narrow && index === 0) {
        await square.focus();
        await p.keyboard.press('Enter');
      } else await touchOrClick(square, narrow);
      const order = p.locator('[data-order="' + token + '"]');
      const capture = id === 'ru-desktop' && index === route.length - 1;
      if (capture) await screenshot(p, 'motion-0.jpg');
      await touchOrClick(order, narrow);
      const t = performance.now();
      if (capture) {
        assert.equal(
          await p.locator('.cell:disabled').count(),
          25,
          'Block the next order while moving',
        );
        assert.equal(
          await p.getByRole('heading', { name: 'К ночи' }).count(),
          0,
          'Wait for the flock to reach the exit',
        );
        for (const [i, targetTime] of [
          80, 220, 390, 560, 850, 1200,
        ].entries()) {
          await delay(Math.max(0, targetTime - (performance.now() - t)));
          const began = performance.now() - t;
          await screenshot(p, 'motion-' + (i + 1) + '.jpg');
          timings.push([Math.round(began), Math.round(performance.now() - t)]);
        }
      }
      s = transition(fixture, s, a);
      // The game may finish animation before painting the next turn.
      if (terminal(fixture, s) === 'playing') {
        await button(p, text('Лика', 'Lika')).waitFor();
        await p.waitForFunction(
          () => document.querySelector('.board .cell:disabled') === null,
        );
        await p.waitForFunction(
          ({ prefix, n }) =>
            document
              .querySelector('.eyebrow')
              ?.textContent.includes(prefix + n + ' /'),
          { prefix: text('Ход ', 'Turn '), n: s.turn + 1 },
        );
      }
      if (index === 0) {
        await restore();
        await screenshot(p, id + '-restored.jpg');
      }
    }
    await p
      .getByRole('heading', { name: text('К ночи', 'By nightfall') })
      .waitFor();
    assert.equal(terminal(fixture, s), 'home');
    assert.equal(label(s.flock), exit);
    await verify(s);
    assert.equal(await p.locator('.cell.intent').count(), 0);
    assert.match(
      await p.locator('.eyebrow').innerText(),
      lang === 'ru' ? /Вечер/ : /Evening/,
    );
    assert.deepEqual((await readSave(p)).moves, route);
    const words = await p.locator('.details').innerText();
    assert.match(words, exit === 'e3' ? /Дета|Deta/ : /поводок|lead/);
    await restore();
    assert.equal(await p.locator('.details').innerText(), words);
    await ui('Закрыть сцену', 'Close the scene');
    await ui('Новая игра', 'New game');
    await ui('Назад', 'Back');
    assert.deepEqual((await readSave(p)).moves, route);
    await Promise.all(assetsReady);
    for (const name of assets)
      assert.equal(received[name], versions[name], name);
    assert.deepEqual(errors, []);
    return {
      id,
      exit,
      route,
      gpu,
      timings,
      elapsedSeconds: (performance.now() - pre) / 1000,
    };
  } finally {
    await c.close();
  }
}

try {
  const audio = await recordGameCue();
  console.log(audio.track, audio);
  for (const args of [
    ['ru', false, 'e3'],
    ['en', true, 'e3'],
    ['en', false, 'c5'],
    ['ru', true, 'c5'],
  ]) {
    const entry = await exercise(...args);
    reports.push(entry);
    console.log(entry.id, entry.exit);
  }
  await writeFile(
    resolve(output, 'summary.json'),
    JSON.stringify(
      {
        start,
        end: new Date(),
        browser: browser.version(),
        versions,
        audio,
        reports,
      },
      null,
      2,
    ) + '\n',
  );
} finally {
  await browser.close();
}
