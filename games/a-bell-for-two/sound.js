import { resumeGameAudio } from '@iva-games/session-kit/audio';
import { asset } from './asset.js';

// The first 24 four-beat bars of Under the Ice end in a rest before the split.
const split = 24 * 4 * 60 / 90;
const cues = {
  intro: { file: 'intro', once: true },
  choice: { file: 'choice', rest: 54 },
  boss: { file: 'boss', end: split, rest: 22 },
  boss2: { file: 'boss', start: split, rest: 18 },
  finale: { file: 'finale', once: true }
};
const effectLevel = { wood: .55, cloth: .67, metal: .5, step: .52, command: .51, hit: .66, signal: .75 };
const lastEffect = new Map();
const effects = new Map();
const activeEffects = new Set();
let ctx, musicBus, effectBus, ambienceBus, scoreBus, speechBus, speechDuck;
let speechGeneration = 0, speechRequest, speech;
let selected = 'quiet', token = 0, paused = false;
let musicLevel = .70, effectsLevel = .78, music, river, rest, pieceCache, preview;

function ramp(node, target, time = .05) {
  const now = ctx.currentTime;
  if (node.gain.cancelAndHoldAtTime) node.gain.cancelAndHoldAtTime(now);
  else {
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(node.gain.value, now);
  }
  node.gain.linearRampToValueAtTime(target, now + time);
}
function setLevels() {
  if (!ctx) return;
  ramp(musicBus, .63 * musicLevel);
  ramp(effectBus, .85 * effectsLevel);
  ramp(ambienceBus, .09 * effectsLevel);
}
async function decodeUrl(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Audio unavailable');
  return ctx.decodeAudioData(await response.arrayBuffer());
}
function decode(file) {
  return decodeUrl(asset('audio/' + file));
}
function source(buffer, dest, level) {
  const node = ctx.createBufferSource(), gain = ctx.createGain();
  node.buffer = buffer;
  gain.gain.value = level;
  node.connect(gain).connect(dest);
  node.addEventListener('ended', () => { node.disconnect(); gain.disconnect(); }, { once: true });
  return {node, gain};
}
function fadeOut(voice, time) {
  if (!voice) return;
  ramp(voice.gain, 0, time);
  try { voice.node.stop(ctx.currentTime + time + .035); } catch { /* Already released. */ }
}
function hush() {
  fadeOut(music, .42); music = undefined;
  fadeOut(river, .55); river = undefined;
  if (rest) { rest.onended = null; rest.stop(); rest = undefined; }
}
async function playCue(id) {
  const cue = cues[selected];
  if (!cue || id !== token) return;
  if (pieceCache?.file !== cue.file) {
    const promise = decode(cue.file + '.mp3');
    pieceCache = { file: cue.file, promise };
    promise.catch(() => { if (pieceCache?.promise === promise) pieceCache = undefined; });
  }
  const data = await pieceCache.promise;
  if (id !== token) return;
  const start = cue.start || 0, duration = (cue.end || data.duration) - start;
  const player = source(data, scoreBus, 0);
  music = player;
  const now = ctx.currentTime;
  player.gain.gain.linearRampToValueAtTime(1, now + (cue.start ? .35 : .65));
  if (cue.end) {
    player.gain.gain.setValueAtTime(1, now + duration - 1.1);
    player.gain.gain.linearRampToValueAtTime(0, now + duration);
  }
  player.node.onended = () => {
    if (id !== token || music !== player) return;
    music = undefined;
    if (cue.once) return;
    // Schedule silence on the audio clock as well, so pauses hold both score and rest.
    rest = ctx.createConstantSource();
    rest.onended = () => { rest = undefined; if (id === token) playCue(id).catch(() => {}); };
    rest.start(); rest.stop(ctx.currentTime + cue.rest);
  };
  player.node.start(now, start, duration);
}
async function playRiver(id) {
  const file = 'river.mp3';
  if (!effects.has(file)) effects.set(file, decode(file));
  const buffer = await effects.get(file);
  if (id !== token || selected === 'quiet' || selected === 'finale') return;
  river = source(buffer, ambienceBus, 0);
  river.node.loop = true; river.node.start(); ramp(river.gain, 1, 1.05);
}
function activate() {
  token++;
  if (!ctx) return;
  hush();
  if (cues[selected]) playCue(token).catch(() => {});
  if (selected === 'water' || (cues[selected] && selected !== 'finale')) {
    playRiver(token).catch(() => { effects.delete('river.mp3'); });
  }
}

export const sound = {
  async unlock() {
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      const master = ctx.createDynamicsCompressor();
      master.threshold.value = -6; master.knee.value = 3; master.ratio.value = 4;
      master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.connect(master);
      speechDuck = ctx.createGain(); speechDuck.connect(musicBus);
      scoreBus = ctx.createGain(); scoreBus.connect(speechDuck);
      speechBus = ctx.createGain(); speechBus.gain.value = .82; speechBus.connect(master);
      effectBus = ctx.createGain(); effectBus.connect(master);
      ambienceBus = ctx.createGain(); ambienceBus.connect(master);
      setLevels(); activate();
    }
    if (!paused) await resumeGameAudio(ctx).catch(() => {});
  },
  volume(musicValue, fxValue) {
    if (Number.isFinite(musicValue)) musicLevel = Math.max(0, Math.min(1, musicValue));
    if (Number.isFinite(fxValue)) effectsLevel = Math.max(0, Math.min(1, fxValue));
    setLevels();
    if (preview) preview.volume = .85 * effectLevel.signal * effectsLevel;
  },
  stopNarration() {
    speechGeneration++;
    speechRequest?.abort();
    speechRequest = undefined;
    if (speech) {
      speech.node.onended = null;
      if (ctx.state === 'running') fadeOut(speech, .025);
      else speech.node.stop();
      speech = undefined;
    }
    if (speechDuck) ramp(speechDuck, 1, .2);
  },
  async narrate(url, onEnd) {
    sound.stopNarration();
    const generation = speechGeneration;
    const request = new AbortController();
    speechRequest = request;
    try {
      await sound.unlock();
      if (generation !== speechGeneration) return false;
      if (!ctx || !url) throw new Error('Narration unavailable');
      const buffer = await decodeUrl(url, request.signal);
      if (generation !== speechGeneration) return false;
      speechRequest = undefined;
      speech = source(buffer, speechBus, 1);
      ramp(speechDuck, .51, .12);
      speech.node.onended = () => {
        if (generation !== speechGeneration) return;
        speech = undefined;
        ramp(speechDuck, 1, .3);
        onEnd?.(true);
      };
      speech.node.start();
      return true;
    } catch {
      if (generation === speechGeneration) {
        speechRequest = undefined;
        onEnd?.(false);
      }
      return false;
    }
  },
  sample() {
    // Settings can audition the entire three-note reply while the game clock stays frozen.
    preview?.pause();
    preview = new Audio(asset('audio/signal-1.wav'));
    preview.volume = .85 * effectLevel.signal * effectsLevel;
    preview.play().catch(() => {});
  },
  scene(name) {
    if (selected === name) return;
    selected = name; activate();
  },
  pause(value) {
    paused = Boolean(value);
    preview?.pause();
    if (ctx) (paused ? ctx.suspend() : resumeGameAudio(ctx)).catch(() => {});
  },
  async fx(name) {
    if (!ctx || paused || !(name in effectLevel) || effectsLevel === 0) return;
    const now = ctx.currentTime, last = lastEffect.get(name);
    if (last && now - last.when < .075) return;
    const variant = ((last?.variant || 0) % 3) + 1;
    lastEffect.set(name, { when: now, variant });
    const id = token, file = `${name}-${variant}.wav`;
    try {
      if (!effects.has(file)) effects.set(file, decode(file));
      const data = await effects.get(file);
      if (paused || id !== token || ctx.currentTime - now > .45) return;
      if (activeEffects.size >= 7) fadeOut(activeEffects.values().next().value, .032);
      const player = source(data, effectBus, effectLevel[name]);
      activeEffects.add(player);
      player.node.onended = () => activeEffects.delete(player);
      if (name === 'hit' || name === 'signal') {
        // Step and cloth never pump the score. Only a warning or a reply briefly clears space.
        const at = ctx.currentTime;
        const reply = name === 'signal', floor = reply ? .43 : .56;
        ramp(scoreBus, floor, .023);
        scoreBus.gain.setValueAtTime(floor, at + (reply ? .90 : .24));
        scoreBus.gain.linearRampToValueAtTime(1, at + (reply ? 1.22 : .59));
      }
      player.node.start();
    } catch { effects.delete(file); }
  }
};
