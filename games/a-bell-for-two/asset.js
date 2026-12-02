// The portable edition supplies identical assets through self-contained data URLs.
export function asset(path) {
  return globalThis.BELL_ASSETS?.[path] || './assets/' + path;
}
