import { useCallback, useEffect, useRef, useState } from 'react'
import { matchesSearchIdentity } from '@chess-2/engine-sdk'
import type { EngineSearchResponse, SearchIdentity } from '@chess-2/engine-sdk'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { read, write } from '@iva-games/chess-table/room'
import { engineVersion, presets, presetVersion } from './engine'
import { actor, apply, initial, validState, view } from './rules'
import type { Action, Command, Game, State } from './types'

export type Mode = 'engine' | 'hotseat'
type Match = { id: string; revision: number; mode: Mode; human: Side; level: number; state: State }
export function useMatch(game: Game, playing: boolean) {
  const storage = 'iva-table.' + game + '.match.v1'
  const load = useCallback(() => {
    const saved = read<Match | null>(storage, null)
    return saved && validState(saved.state) && saved.state.special.game === game && presets[saved.level - 1] &&
      ['engine', 'hotseat'].includes(saved.mode) && ['white','black'].includes(saved.human) ? saved : null
  }, [game, storage])
  const [match, setMatch] = useState(load)
  const current = useRef(match)
  const [storageError, setStorageError] = useState(false)
  const [botError, setBotError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  const generation = useRef(0)
  const adopt = useCallback((next: Match | null) => { current.current = next; setMatch(next) }, [])
  useEffect(() => {
    const changed = (event: StorageEvent) => { if (event.key === storage) adopt(load()) }
    const visibility = () => setVisible(!document.hidden)
    window.addEventListener('storage', changed)
    document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('storage', changed); document.removeEventListener('visibilitychange', visibility) }
  }, [storage, load, adopt])
  const save = useCallback((next: Match) => {
    setStorageError(!write(storage, next))
    adopt(next); setBotError(false)
  }, [storage, adopt])
  const issue = useCallback(async (action: Command, side: Side, expected: Match) => {
    const perform = () => {
      const currentMatch = current.current
      if (currentMatch?.id !== expected.id || currentMatch.revision !== expected.revision) return
      const disk = load()
      if (disk && (disk.id !== expected.id || disk.revision > expected.revision)) { adopt(disk); return }
      const state = apply(currentMatch.state, action, side)
      save({ ...currentMatch, state, revision: currentMatch.revision + 1 })
    }
    if (navigator.locks) await navigator.locks.request(storage, perform)
    else perform()
  }, [load, save, storage, adopt])
  function start(mode: Mode, human: Side, level: number, state = initial(game)) {
    save({ id: crypto.randomUUID(), revision: 0, mode, human, level, state })
  }
  useEffect(() => {
    if (!playing || !visible || !match || match.mode !== 'engine' || match.state.result || actor(match.state) === match.human) return
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    const side = actor(match.state)
    const identity: SearchIdentity = { requestId: crypto.randomUUID(), gameId: match.id, gameRevision: match.revision,
      sessionGeneration: ++generation.current, rulesVersion: game + '-v1', engineVersion, presetVersion, presetId: match.level }
    let active = true
    worker.onmessage = ({ data }: MessageEvent<EngineSearchResponse<Action>>) => {
      if (!active || !data || !matchesSearchIdentity(identity, data)) return
      if (data.type !== 'result' || !data.command) { setBotError(true); return }
      void issue(data.command, side, match).catch(() => setBotError(true))
    }
    worker.onerror = () => { if (active) setBotError(true) }
    const timer = setTimeout(() => worker.postMessage({ ...identity, type: 'search', publicState: view(match.state, side) }), 180)
    return () => { active = false; clearTimeout(timer); worker.terminate() }
  }, [playing, visible, match, game, issue, retry])
  return { match, start, issue, storageError, botError, retry: () => { setBotError(false); setRetry(n => n + 1) } }
}
