type Cue = "select" | "move" | "capture" | "promotion" | "check" | "finish";
const gains: Record<Cue, number> = {
  select: 0.12,
  move: 0.25,
  capture: 0.25,
  promotion: 0.28,
  check: 0.22,
  finish: 0.28,
};
let enabled = true;
const playing = new Set<HTMLAudioElement>();
export function setSound(value: boolean) {
  enabled = value;
  if (!value) {
    for (const a of playing) {
      a.pause();
      a.currentTime = 0;
    }
    playing.clear();
  }
}
export function playSound(cue: Cue) {
  if (!enabled) return;
  const a = new Audio("/assets/chorus/audio/" + cue + ".ogg");
  a.volume = gains[cue];
  playing.add(a);
  a.onended = () => playing.delete(a);
  void a.play().catch(() => playing.delete(a));
}
