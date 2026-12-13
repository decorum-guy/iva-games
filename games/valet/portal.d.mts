import type { GameRegistration } from '../../apps/platform/src/types'
export function valet(path: string): { registration: GameRegistration; close(): void }
