import { useCallback, useEffect, useRef, useState } from 'react'
import { matchesSearchIdentity } from '@chess-2/engine-sdk'
import type { EngineSearchResponse } from '@chess-2/engine-sdk'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { opposite } from '@chess-2/engine-sdk/geometry'
import { read, write } from '@iva-games/chess-table/room'
import { apply, create, valid } from '../core/rules'
import type { Command, State } from '../core/rules'
import { evaluate, requestSearch } from '../core/engine'

export type Mode = 'hotseat' | 'engine'
type Game = { id: string; revision: number; mode: Mode; side: Side; level: number; state: State; dealSeen: boolean }
const key = 'iva-table.doubles.local.v1'

function readGame(): Game | null {
  const g = read<Game | null>(key, null)
  return g && typeof g.id === 'string' && Number.isSafeInteger(g.revision) && g.revision >= 0
    && (g.mode === 'engine' || g.mode === 'hotseat') && (g.side === 'white' || g.side === 'black')
    && Number.isInteger(g.level) && g.level >= 1 && g.level <= 10 && valid(g.state) ? g : null
}
export function useLocalGame(active: boolean) {
  const [game, setGame] = useState(readGame)
  const [saved, setSaved] = useState(true)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const generation = useRef(0)
  const current = useRef(game)
  const save = useCallback((next: Game) => {
    current.current = next
    setGame(next)
    setSaved(write(key, next))
  }, [])
  const submit = useCallback((command: Command, actor: Side) => {
    const g = current.current
    if (!g) return
    const state = apply(g.state, command, actor)
    if (state !== g.state) save({ ...g, state, revision: g.revision + 1 })
  }, [save])

  useEffect(() => {
    generation.current++
    setFailed(false)
    if (!active || !game || !game.dealSeen || game.mode !== 'engine' || game.state.end || game.state.position.turn === game.side) return
    const actor = opposite(game.side)
    if (game.state.drawOffer === game.side && evaluate(game.state, actor, 'balanced') < -75) {
      submit({ kind: 'accept-draw' }, actor)
      return
    }
    const request = requestSearch(game.state, {
      gameId: game.id, requestId: crypto.randomUUID(), gameRevision: game.revision,
      sessionGeneration: generation.current, presetId: game.level,
    })
    let open = true
    const worker = new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<EngineSearchResponse<Move>>) => {
      if (!open || !data || !matchesSearchIdentity(request, data) || current.current?.id !== request.gameId
        || current.current?.revision !== request.gameRevision || generation.current !== request.sessionGeneration) return
      if (data.type !== 'result' || !data.command) { setFailed(true); return }
      submit({ kind: 'move', move: data.command }, actor)
    }
    worker.onerror = () => { if (open) setFailed(true) }
    worker.postMessage(request)
    return () => { open = false; worker.terminate() }
  }, [active, game, retry, submit])
  function start(mode: Mode, side: Side, level: number) {
    save({ id: crypto.randomUUID(), revision: 0, mode, side, level, state: create(), dealSeen: false })
  }
  function acceptDeal() {
    if (current.current) save({ ...current.current, dealSeen: true })
  }
  return { game, start, submit, acceptDeal, saved, failed, retry: () => setRetry(n => n + 1) }
}
