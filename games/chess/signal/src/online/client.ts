import type { Command, OnlineSession, OnlineSnapshot } from './protocol'
const BASE = '/api/signal/rooms'
export function createToken() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
export async function request(
  path: string,
  token: string,
  body?: unknown,
): Promise<OnlineSnapshot> {
  const response = await fetch(BASE + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch(() => {
    throw new Error('connection')
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({ error: 'connection' }))) as {
      error?: string
    }
    const codes: Record<string, string> = {
      staleRevision: 'stale',
      roomMissing: 'missing',
      guestRequired: 'expired',
      notYourSeat: 'expired',
      roomFull: 'roomFull',
      notYourTurn: 'notYourTurn',
      illegalAction: 'illegalAction',
      invalidMessage: 'illegalAction',
      commandConflict: 'stale',
      protocolMismatch: 'expired',
      finished: 'finished',
      notReady: 'waiting',
    }
    throw new Error(codes[data.error ?? ''] ?? 'connection')
  }
  return response.json().catch(() => {
    throw new Error('connection')
  })
}
export const createRoom = (token: string, name: string) => request('', token, { name })
export const joinRoom = (id: string, token: string, name: string) =>
  request(`/${encodeURIComponent(id)}/join`, token, { name })
export const getRoom = (session: OnlineSession) =>
  request(`/${encodeURIComponent(session.roomId)}`, session.token)
export const sendCommand = (
  session: OnlineSession,
  revision: number,
  command: Command,
  commandId: string = crypto.randomUUID(),
) =>
  request(`/${encodeURIComponent(session.roomId)}/commands`, session.token, {
    commandId,
    expectedRevision: revision,
    command,
  })
