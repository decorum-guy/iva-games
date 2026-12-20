type MountOptions = {
  resumeGameAudio?: (ctx: AudioContext) => Promise<void>
  lang: 'ru' | 'en'
  images: {court: string; fleet: string}
  invite: (lang: 'ru' | 'en') => Promise<boolean>
  room?: {
    exit: () => void
    rematch: () => unknown
    voted: () => boolean
    canVote: () => boolean
    call: (command?: {payload: unknown}) => Promise<{matchId: string}>
  }
}
export function mountValet(root: ShadowRoot, options: MountOptions): {refresh(): void; dispose(): void}
