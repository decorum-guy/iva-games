import type { GameEvent } from "../core";
let context: AudioContext | undefined;
const buffers = new Map<string, AudioBuffer>();
export function unlockAudio() {
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    /* Audio remains optional. */
  }
}
export async function sound(name: string, volume = 0.35, rate = 1) {
  try {
    unlockAudio();
    if (!context) return;
    let buffer = buffers.get(name);
    if (!buffer) {
      const response = await fetch(`/assets/wildcard/audio/${name}.ogg`);
      buffer = await context.decodeAudioData(await response.arrayBuffer());
      buffers.set(name, buffer);
    }
    const source = context.createBufferSource(),
      gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain).connect(context.destination);
    source.start();
  } catch {
    /* A failed sound must not interrupt a committed turn. */
  }
}
export function playEvents(events: GameEvent[], volume: number) {
  if (!volume) return;
  const card = events.find((e) => e.type === "card");
  if (card) {
    const name =
      card.cardType === "fate"
        ? "cardFan1"
        : card.cardType === "tectonic"
          ? "cardShuffle"
          : card.cardType === "cryo" || card.cardType === "front"
            ? "chipsCollide1"
            : "cardSlide1";
    void sound(name, volume * 0.65, card.cardType === "cryo" ? 1.6 : 1);
  }
  if (events.some((e) => e.type === "capture"))
    void sound("chipsCollide1", volume * 0.7, 0.85);
  else if (events.some((e) => e.type === "move"))
    void sound("chipLay1", volume * 0.65);
  if (events.some((e) => e.type === "promotion"))
    void sound("chipsStack1", volume * 0.75, 0.8);
  if (events.some((e) => e.type === "outcome"))
    void sound("cardFan1", volume * 0.65, 0.8);
}
