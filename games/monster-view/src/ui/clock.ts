import { useLayoutEffect, useRef, useState } from 'react'
import { windows, type Trip } from '../core/play'
import { type Band, soundtrack } from '../foley'

type Projection = {
  trip: Trip
  token: string
  elapsed: () => number
  rate?: number
  live?: boolean
  paused?: boolean
  offset?: number
}

/** Film time only drives presentation. A room cannot display a paid
 * balance until it has received a settlement from the server. */
export function useFilm(band: Band, projection?: Projection) {
  const [frame, set] = useState({ token:'', ms:-1 })
  const latest = useRef(projection)
  const id = projection?.token
  useLayoutEffect(() => { latest.current = projection })
  useLayoutEffect(() => {
    const first = latest.current
    if (!first) return
    const { city, path, offers } = first.trip
    const notes = soundtrack(city,path,offers)
    const limit = windows.show - (first.live ? 1 : 0)
    if (!first.paused) band.prepare(notes)
    let request = 0, last = -1
    const draw = () => {
      const current = latest.current
      if (!current || current.token !== id) return
      const value = Math.max(last, Math.min(limit, Math.max(0, current.elapsed())))
      if (value !== last) {
        set({ token:current.token, ms:value })
        if (!current.paused) band.sync(current.token,value,notes,current.rate,current.offset)
        last = value
      }
      if (!current.paused && value < limit) request = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(request)
      band.stop()
    }
  },[band,id])
  if (!projection) return -1
  if (frame.token === id) return frame.ms
  return Math.min(windows.show - (projection.live ? 1 : 0), Math.max(0,projection.elapsed()))
}

let sequence = 0
export function playback(trip: Trip, rate = 1, offset = 0, paused = false): Projection {
  const stamp = performance.now()
  return { trip, rate, offset, paused, token:'screen-' + (++sequence),
    elapsed:() => offset + (paused ? 0 : (performance.now() - stamp)*rate) }
}

export function useCountdown(now: () => number, until: number) {
  const left = () => Math.max(0, Math.ceil((until - now()) / 1000))
  const [remaining, set] = useState(left)
  useLayoutEffect(() => {
    if (!until) return
    const timer = window.setInterval(() => set(left()), 160)
    set(left())
    return () => window.clearInterval(timer)
  }, [now,until])
  return remaining
}
