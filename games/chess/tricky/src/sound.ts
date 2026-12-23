import { resumeGameAudio, releaseGameAudio } from '@iva-games/session-kit/audio'
import { Chess } from 'chess.js'
import { play, type State } from './core.ts'
const bank = ['move', 'capture', 'check', 'rotation', 'promotion', 'activate', 'finish', 'mate'] as const
type Fx = (typeof bank)[number]
let ctx: AudioContext | undefined,
  on = false
const buffers: Partial<Record<Fx, Promise<AudioBuffer | null>>> = {}
function load(a: AudioContext, id: Fx) {
  return (buffers[id] ??= fetch('/assets/tricky/sounds/' + id + '.wav')
    .then((r) => r.arrayBuffer())
    .then((v) => a.decodeAudioData(v))
    .catch(() => null))
}
function wake() {
  if (!on || !window.AudioContext) return
  try {
    const a = (ctx ??= new AudioContext())
    void resumeGameAudio(a).catch(() => {})
    for (const id of bank) void load(a, id)
  } catch {
    /* Sound is optional when unavailable */
  }
}
export function toggle(enabled: boolean) {
  on = enabled
  if (!on && ctx) {
    releaseGameAudio(ctx)
    void ctx.close().catch(() => {})
    ctx = undefined
  }
}
export function listen() {
  for (const e of ['pointerdown', 'keydown', 'touchend', 'click']) window.addEventListener(e, wake, true)
  return () => {
    for (const e of ['pointerdown', 'keydown', 'touchend', 'click']) window.removeEventListener(e, wake, true)
    toggle(false)
  }
}
export function fx(id: Fx) {
  if (document.hidden || !on) return
  wake()
  const a = ctx
  if (!a) return
  void load(a, id)
    .then((b) => {
      if (ctx !== a || !b || !on || a.state !== 'running' || document.hidden) return
      const source = a.createBufferSource(),
        gain = a.createGain()
      gain.gain.value = 0.48
      source.buffer = b
      source.connect(gain)
      gain.connect(a.destination)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
      }
      source.start()
    })
    .catch(() => {})
}
export function hear(before: State, after: State) {
  if (after.end) return fx(after.end.reason === 'mate' ? 'mate' : 'finish')
  if (!after.moves.length && before.moves.length) return fx('activate')
  if (after.moves.length !== before.moves.length + 1) return
  const m = play(new Chess(before.position.fen), after.moves.at(-1)!)
  fx(
    m.promotion
      ? 'promotion'
      : m.san.endsWith('+')
        ? 'check'
        : m.isKingsideCastle() || m.isQueensideCastle()
          ? 'rotation'
          : m.captured
            ? 'capture'
            : 'move',
  )
}
