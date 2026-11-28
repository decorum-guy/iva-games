import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { applyHotelAction, createHotelState, getHotelView } from '../engine';
import { emit } from '../game-utils';
import { HotelAudio } from './audio';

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

function playing() {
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
    settings: { mode: 'custom', playlist: [{ gameId: 'ricochet', rounds: 1 }], shuffle: false },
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
