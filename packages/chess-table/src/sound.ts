import type { TableTheme } from './theme'
export type Cue = 'move' | 'capture' | 'ability' | 'result'
let context: AudioContext | undefined
export function unlockSound(enabled: boolean) {
  if (!enabled) return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => undefined)
  } catch { /* Silent play remains available when Web Audio is unavailable. */ }
}
export function playSound(theme: TableTheme, cue: Cue, enabled: boolean) {
  if (!enabled || !context || context.state !== 'running') return
  const audio = context, now = audio.currentTime
  const sequence = cue === 'ability' ? [0, 2, 1, 3] : cue === 'result' ? [1, 2, 3] : cue === 'capture' ? [2, 0] : [1]
  sequence.forEach((note, i) => {
    const start = now + i * (cue === 'ability' ? 0.075 : 0.105)
    const length = cue === 'move' ? 0.11 : cue === 'ability' ? 0.29 : 0.24
    const main = audio.createOscillator(), overtone = audio.createOscillator()
    const envelope = audio.createGain(), partial = audio.createGain()
    const frequency = theme.notes[note]
    main.type = cue === 'move' ? 'sine' : theme.timbre
    main.frequency.setValueAtTime(frequency, start)
    main.frequency.exponentialRampToValueAtTime(frequency * (cue === 'capture' ? 0.48 : 0.92), start + length)
    overtone.frequency.setValueAtTime(frequency * 2.013, start)
    partial.gain.value = cue === 'ability' ? 0.13 : 0.24
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(cue === 'move' ? 0.085 : 0.062, start + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
    main.connect(envelope); overtone.connect(partial).connect(envelope); envelope.connect(audio.destination)
    main.start(start); overtone.start(start); main.stop(start + length); overtone.stop(start + length)
    main.onended = () => { main.disconnect(); partial.disconnect(); overtone.disconnect(); envelope.disconnect() }
  })
}
