import type { TutorialGame } from './tutorial-openings'

// A frame describes a teaching decision, not a match save. Games reconstruct
// positions from their own fixtures and legal actions when reading a frame.
export type Decoder<F> = (raw: unknown) => F | null
export const lessonKey = (game: TutorialGame) => 'iva.chess.lesson.' + game + '.v2'
const limit = 256

export function readFrames<F>(source: string, decode: Decoder<F>): F[] {
  try {
    const values: unknown = JSON.parse(source)
    if (!Array.isArray(values) || values.length > limit) return []
    const frames: F[] = []
    for (const raw of values) {
      const frame = decode(raw)
      if (frame === null) return []
      frames.push(frame)
    }
    return frames
  } catch {
    return []
  }
}

export function appendFrame<F>(frames: readonly F[], next: F) {
  return [...frames.slice(1 - limit), next]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function indexIn(value: unknown, length: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < length
}

export function optionalSquare(value: unknown): value is number | undefined {
  return value === undefined || indexIn(value, 64)
}
