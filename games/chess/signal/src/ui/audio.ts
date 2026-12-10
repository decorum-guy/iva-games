type Cue =
  'move' | 'capture' | 'connect' | 'disconnect' | 'check' | 'finish' | 'promotion' | 'select'
const buffers = new Map<Cue, AudioBuffer>()
let context: AudioContext | undefined
export function unlockAudio() {
  try {
    context ??= new AudioContext()
    void context.resume()
  } catch {
    /* Browsers without audio keep the game playable. */
  }
}
export async function playCue(cue: Cue, enabled: boolean) {
  if (!enabled) return
  unlockAudio()
  if (!context) return
  try {
    let buffer = buffers.get(cue)
    if (!buffer) {
      const response = await fetch(`/assets/signal/audio/${cue}.wav`)
      if (!response.ok) return
      buffer = await context.decodeAudioData(await response.arrayBuffer())
      buffers.set(cue, buffer)
    }
    const source = context.createBufferSource(),
      gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = 0.65
    source.connect(gain)
    gain.connect(context.destination)
    source.start()
  } catch {
    /* Muted or unavailable audio never blocks a move. */
  }
}
