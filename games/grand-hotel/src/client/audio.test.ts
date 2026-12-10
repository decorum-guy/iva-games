import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyHotelAction, createHotelState, getHotelView } from '../engine';
import { emit } from '../game-utils';
import { HotelAudio } from './audio';
import { physicalModules } from '../games/physical';
import type { GameId, HotelState } from '../types';

// This double observes scheduled synthesis calls. It does not claim audible
// playback, sound quality or a browser autoplay-policy test.
class AudioContextDouble {
  state = 'running';
  currentTime = 0;
  destination = {};
  createGain() {
    return { gain: { value: 0, setTargetAtTime() {} }, connect() {} };
  }
  async resume() {}
  async close() {}
}
beforeEach(() => vi.stubGlobal('AudioContext', AudioContextDouble));
afterEach(() => vi.unstubAllGlobals());

function playing(gameId: GameId = 'ricochet') {
  const state = createHotelState({
    seed: 31,
    participants: [
      {
        participantId: 'human',
        playerId: 'account',
        displayName: 'Guest',
        seatIndex: 0,
        controller: { kind: 'human', playerId: 'account' },
      },
      {
        participantId: 'bot',
        playerId: null,
        displayName: 'Computer',
        seatIndex: 1,
        controller: {
          kind: 'bot',
          botProfileId: 'grand-hotel:normal',
          botVersion: '1',
          difficulty: 'normal',
        },
      },
    ],
    settings: { mode: 'custom', playlist: [{ gameId, rounds: 1 }], shuffle: false },
  });
  applyHotelAction(state, 'human', { phaseId: state.phaseId, action: { kind: 'ready' } });
  return state;
}

it('does not play historical effects when joining or resuming an ongoing round', async () => {
  const state = playing();
  state.arena.elapsed = 12;
  for (let n = 0; n < 20; n++) emit(state.arena, 'shot', 'bot');
  const audio = new HotelAudio();
  vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  expect(
    noise,
    'The retained event log must not become a burst on reconnect',
  ).not.toHaveBeenCalled();
  emit(state.arena, 'shot', 'human');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(1);
  audio.update(getHotelView(state, 'human'));
  expect(noise, 'The same snapshot must not repeat an effect').toHaveBeenCalledTimes(1);
  audio.dispose();
});

it('gives feedback for real lift boarding and boundary crashes', async () => {
  const state = playing('lift');
  const audio = new HotelAudio();
  const tone = vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  tone.mockClear(); noise.mockClear();
  state.arena.elapsed = 0.85;
  physicalModules.lift!.step(state.arena, 0.85, {});
  expect(state.arena.events.some((event) => event.type === 'board' && event.playerId === 'human')).toBe(true);
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalled();
  tone.mockClear(); noise.mockClear();
  const player = state.arena.players[0];
  player.y = 6.39; player.vy = 3.5;
  state.arena.elapsed += 0.1;
  physicalModules.lift!.step(state.arena, 0.05, {});
  expect(state.arena.events.at(-1)?.type).toBe('crash');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalled();
  expect(tone).toHaveBeenCalled();
  audio.dispose();
});

it('gives distinct feedback for real billiard paddle contact and a conceded goal', async () => {
  const state = playing('billiards');
  const audio = new HotelAudio();
  const tone = vi.spyOn(audio, 'tone').mockImplementation(() => {});
  vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  tone.mockClear();
  // The first serve waits three seconds so a new player can find their goal.
  state.arena.elapsed = 3;
  const ball = (state.arena.data.balls as { x: number; z: number; vx: number; vz: number; cooldown: number }[])[0];
  Object.assign(ball, { x: 0, z: 3.8, vx: 0, vz: 4, cooldown: 0 });
  state.arena.elapsed += 0.1;
  physicalModules.billiards!.step(state.arena, 0.1, {});
  expect(state.arena.events.at(-1)?.type).toBe('paddle-hit');
  audio.update(getHotelView(state, 'human'));
  const contact = [...tone.mock.calls];
  expect(contact.length).toBeGreaterThan(0);
  tone.mockClear();
  Object.assign(ball, { x: Math.sin(0.6) * 4.6, z: Math.cos(0.6) * 4.6, vx: Math.sin(0.6) * 4, vz: Math.cos(0.6) * 4, cooldown: 0 });
  state.arena.elapsed += 0.1;
  physicalModules.billiards!.step(state.arena, 0.05, {});
  expect(state.arena.events.at(-1)?.type).toBe('goal');
  audio.update(getHotelView(state, 'human'));
  expect(tone).toHaveBeenCalled();
  expect(tone.mock.calls).not.toEqual(contact);
  audio.dispose();
});

it('gives porcelain feedback when the actual banquet simulation breaks a placed dish', async () => {
  const state = playing('banquet');
  const audio = new HotelAudio();
  const tone = vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  tone.mockClear(); noise.mockClear();
  expect(physicalModules.banquet!.act(state.arena, 'human', { kind: 'place', target: 'cup', x: 0, z: 2 })).toBe(true);
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalled();
  tone.mockClear(); noise.mockClear();
  (state.arena.data.dishes as { x: number }[])[0].x = 4;
  state.arena.elapsed += 0.1;
  physicalModules.banquet!.step(state.arena, 0.05, {});
  expect(state.arena.events.at(-1)?.type).toBe('dish-break');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalled();
  expect(tone).toHaveBeenCalled();
  audio.dispose();
});

it('coalesces simultaneous physical impacts while keeping later contacts audible', async () => {
  const state: HotelState = playing('billiards');
  const audio = new HotelAudio();
  vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  for (let n = 0; n < 12; n++) emit(state.arena, 'paddle-hit', n % 2 ? 'human' : 'bot');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(1);
  state.arena.elapsed += 0.15;
  emit(state.arena, 'paddle-hit', 'bot');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(2);
  audio.dispose();
});

it('unmuting skips effects that happened while muted and preserves subsequent live effects', async () => {
  const state = playing();
  const audio = new HotelAudio();
  vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  emit(state.arena, 'shot', 'human');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(1);
  audio.setEnabled(false);
  for (let n = 0; n < 10; n++) emit(state.arena, 'shot', 'bot');
  audio.update(getHotelView(state, 'human'));
  audio.setEnabled(true);
  audio.update(getHotelView(state, 'human'));
  expect(noise, 'Mute must discard missed effects rather than queue them').toHaveBeenCalledTimes(1);
  emit(state.arena, 'shot', 'human');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(2);
  audio.dispose();
});

it('a same-instance reconnect skips the disconnected event history and resumes live effects', async () => {
  const state = playing();
  const audio = new HotelAudio();
  vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(state, 'human'));
  audio.setSuspended(true);
  for (let n = 0; n < 10; n++) emit(state.arena, 'shot', 'bot');
  // The application keeps ticking its last visible view during a disconnect.
  audio.update(getHotelView(state, 'human'));
  expect(noise).not.toHaveBeenCalled();
  audio.setSuspended(false);
  audio.update(getHotelView(state, 'human'));
  expect(noise, 'Restored history is a baseline, not ten simultaneous shots').not.toHaveBeenCalled();
  // Repeated connected-status notifications must not reset the live cursor.
  audio.setSuspended(false);
  emit(state.arena, 'shot', 'human');
  audio.update(getHotelView(state, 'human'));
  expect(noise).toHaveBeenCalledTimes(1);
  audio.dispose();
});

it('a restored earlier checkpoint accepts subsequent effects below the old event sequence', async () => {
  const checkpoint = playing();
  for (let n = 0; n < 5; n++) emit(checkpoint.arena, 'shot', 'bot');
  const transient = structuredClone(checkpoint);
  for (let n = 0; n < 5; n++) emit(transient.arena, 'shot', 'bot');
  const audio = new HotelAudio();
  vi.spyOn(audio, 'tone').mockImplementation(() => {});
  const noise = vi.spyOn(audio, 'noise').mockImplementation(() => {});
  await audio.unlock();
  audio.update(getHotelView(transient, 'human'));
  audio.setSuspended(true);
  audio.setSuspended(false);
  audio.update(getHotelView(checkpoint, 'human'));
  expect(noise).not.toHaveBeenCalled();
  emit(checkpoint.arena, 'shot', 'human');
  audio.update(getHotelView(checkpoint, 'human'));
  expect(noise, 'A lower restored event sequence must not mute new live shots').toHaveBeenCalledTimes(1);
  audio.update(getHotelView(checkpoint, 'human'));
  expect(noise).toHaveBeenCalledTimes(1);
  audio.dispose();
});
