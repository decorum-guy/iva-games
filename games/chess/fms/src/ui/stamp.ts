// A short spring click followed by the impact of a rubber die on the desk.
let audio: AudioContext | undefined
export function primeStamp(enabled: boolean) {
  if (!enabled) return
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume().catch(() => undefined)
  } catch { /* The paperwork also works silently. */ }
}
export function stamp(enabled: boolean) {
  if (!enabled || audio?.state !== 'running') return
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .19),audio.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 49
  for (let i=0;i<data.length;i++) {
    seed = (1664525 * seed + 1013904223) >>> 0
    const t = i / buffer.sampleRate
    const hit = t - .047
    const noise = seed / 2**31 - 1
    data[i] = noise * .062 * Math.exp(-t*170) + (hit < 0 ? 0 :
      (Math.sin(2*Math.PI*138*hit) + .52 * Math.sin(2*Math.PI*252*hit)) * .108 * Math.exp(-hit*46) +
      noise * .097 * Math.exp(-hit*111))
  }
  const impact = audio.createBufferSource()
  impact.buffer = buffer
  impact.connect(audio.destination)
  impact.onended = () => impact.disconnect()
  impact.start()
}
