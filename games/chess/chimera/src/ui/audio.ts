const cache = new Map<string, HTMLAudioElement>();
export function playCue(cue: string, volume: number) {
  if (volume <= 0) return;
  let original = cache.get(cue);
  if (!original) {
    original = new Audio("/assets/chimera/audio/" + cue + ".ogg");
    cache.set(cue, original);
  }
  const player = original.cloneNode(true) as HTMLAudioElement;
  player.volume = Math.max(
    0,
    Math.min(1, volume * (cue === "move" ? 0.38 : 0.55)),
  );
  void player.play().catch(() => undefined);
}
