import type { Language } from './copy';
export interface Preferences { lang: Language; mode: '3d' | '2d'; quality: 'low' | 'high'; reducedMotion: boolean; effects: boolean; volume: number; ambience: number; sensitivity: number; textScale: number; keys: Record<'up' | 'left' | 'down' | 'right' | 'interact' | 'ping', string>; }
export const defaultPreferences: Preferences = { lang: 'ru', mode: '3d', quality: 'high', reducedMotion: false, effects: true, volume: 0.5, ambience: 0.12, sensitivity: 1, textScale: 1, keys: { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', interact: 'KeyE', ping: 'KeyQ' } };
type KeyAction = keyof Preferences['keys'];
const keyActions = Object.keys(defaultPreferences.keys) as KeyAction[];
export function isAllowedKeyBinding(action: KeyAction, code: unknown): code is string {
  if (typeof code !== 'string' || !code || ['Tab', 'Escape', 'Space', 'Enter'].includes(code) || /^(Meta|Control|Alt|Shift)/.test(code)) return false;
  const arrowAction = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, KeyAction>)[code];
  return !arrowAction || arrowAction === action;
}
function restoreKeys(saved: unknown): Preferences['keys'] {
  const source = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved as Record<string, unknown> : {};
  const keys = {} as Preferences['keys'], used = new Set<string>();
  // Preserve all valid custom controls before selecting fallbacks. Resetting one
  // invalid key to its default must not collide with another valid saved action.
  for (const action of keyActions) {
    const code = Object.hasOwn(source, action) ? source[action] : defaultPreferences.keys[action];
    if (isAllowedKeyBinding(action, code) && !used.has(code)) { keys[action] = code; used.add(code); }
  }
  for (const action of keyActions) if (!keys[action]) {
    const code = [defaultPreferences.keys[action], ...Object.values(defaultPreferences.keys)].find(value => isAllowedKeyBinding(action, value) && !used.has(value))!;
    keys[action] = code; used.add(code);
  }
  return { ...defaultPreferences.keys, ...keys };
}
export function readPreferences(initialLanguage?: Language): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem('iva-shift.preferences.v1') || 'null') as Partial<Preferences> | null;
    return { ...defaultPreferences, lang: initialLanguage || defaultPreferences.lang, quality: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'low' : 'high', reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, ...saved, keys: restoreKeys(saved?.keys) };
  } catch { return { ...defaultPreferences, lang: initialLanguage || defaultPreferences.lang, keys: { ...defaultPreferences.keys } }; }
}
export function writePreferences(value: Preferences) { try { localStorage.setItem('iva-shift.preferences.v1', JSON.stringify(value)); } catch { /* Private storage can be disabled. */ } }
export function keyLabel(code: string) { return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Arrow', ''); }
