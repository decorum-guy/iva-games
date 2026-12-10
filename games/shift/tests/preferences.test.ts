import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMatch } from '../src/core';
import { createLesson, practiceRoster } from '../src/ui/lesson';
import { defaultPreferences, readPreferences, writePreferences } from '../src/ui/preferences';

const preferencesKey = 'iva-shift.preferences.v1';
function legacyStorage(keys: Record<string, string>) {
  const practice = createMatch({ arena: 'depot', teamSize: 3, rotateRoles: true, difficulty: 'hard' }, practiceRoster('pilot', 3), 42);
  const lesson = createLesson('pilot');
  const retained = new Map([
    ['iva-shift.practice.v1', JSON.stringify({ state: practice })],
    ['iva-shift.lesson.v1.pilot', JSON.stringify(lesson)],
  ]);
  const values = new Map([...retained, [preferencesKey, JSON.stringify({ ...defaultPreferences, lang: 'en', volume: 0.8, keys })]]);
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
    removeItem: vi.fn((key: string) => { values.delete(key); }),
    clear: vi.fn(() => { values.clear(); }),
  };
  vi.stubGlobal('localStorage', storage);
  return { values, retained, storage };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('legacy Shift controls restore without changing game checkpoints', () => {
  it('repairs the old Space interaction binding and persists only the preferences', () => {
    const fixture = legacyStorage({ ...defaultPreferences.keys, interact: 'Space' });
    const preferences = readPreferences();
    expect(preferences.keys.interact).toBe('KeyE');
    writePreferences(preferences);
    expect(JSON.parse(fixture.values.get(preferencesKey)!).keys.interact).toBe('KeyE');
    for (const [key, value] of fixture.retained) expect(fixture.values.get(key)).toBe(value);
    expect(fixture.storage.setItem.mock.calls.map(([key]) => key)).toEqual([preferencesKey]);
  });

  it('keeps a valid custom map including its F interaction key and matching arrow controls', () => {
    const keys = { up: 'ArrowUp', left: 'ArrowLeft', down: 'ArrowDown', right: 'ArrowRight', interact: 'KeyF', ping: 'KeyP' };
    legacyStorage(keys);
    const preferences = readPreferences();
    expect(preferences.keys).toEqual(keys);
    expect(preferences.lang).toBe('en');
    expect(preferences.volume).toBe(0.8);
  });

  it('recovers duplicate movement/actions while preserving the remaining custom F binding', () => {
    legacyStorage({ ...defaultPreferences.keys, right: 'KeyW', interact: 'KeyF', ping: 'KeyF' });
    const preferences = readPreferences();
    expect(new Set(Object.values(preferences.keys)).size).toBe(6);
    expect(preferences.keys.up).toBe('KeyW');
    expect(preferences.keys.right).toBe('KeyD');
    expect(preferences.keys.interact).toBe('KeyF');
    expect(preferences.keys.ping).toBe('KeyQ');
  });

  it('does not repair one bad key by colliding with a valid remapped action', () => {
    legacyStorage({ ...defaultPreferences.keys, interact: 'Space', ping: 'KeyE' });
    const preferences = readPreferences();
    expect(preferences.keys.ping).toBe('KeyE');
    expect(preferences.keys.interact).not.toBe('Space');
    expect(preferences.keys.interact).not.toBe('KeyE');
    expect(new Set(Object.values(preferences.keys)).size).toBe(6);
  });

  it('repairs fixed Enter and crossed arrow aliases instead of activating two controls at once', () => {
    legacyStorage({ ...defaultPreferences.keys, up: 'ArrowLeft', interact: 'Enter' });
    const preferences = readPreferences();
    expect(preferences.keys.up).toBe('KeyW');
    expect(preferences.keys.interact).toBe('KeyE');
    expect(new Set(Object.values(preferences.keys)).size).toBe(6);
  });
});
