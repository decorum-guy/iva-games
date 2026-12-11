import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createServerDiagnostics } from '@iva-games/session-kit/http'
import { createOnlineServer } from '../src/http'

const applications: ReturnType<typeof createOnlineServer>[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const app of applications.splice(0)) await app.close()
})

async function fixture() {
  const lines: string[] = []
  const diagnostics = createServerDiagnostics('chess', { now: () => 1234, write: line => lines.push(line) })
  const app = createOnlineServer({ databasePath: ':memory:', diagnostics })
  applications.push(app)
  const { port } = await app.listen(0)
  const origin = `http://127.0.0.1:${port}`
  return { app, origin, diagnostics, lines, request: (path: string, data?: unknown) => fetch(origin + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }) }
}

async function rejectedUpgrade(origin: string, path: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(origin.replace('http', 'ws') + path, { headers: { Origin: origin } })
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('Upgrade response timed out')) }, 2000)
    ws.on('error', () => {})
    ws.once('open', () => { clearTimeout(timer); ws.terminate(); reject(new Error('Unexpected accepted upgrade')) })
    ws.once('unexpected-response', (_request, response) => {
      clearTimeout(timer); response.resume(); ws.terminate(); resolve(response.statusCode!)
    })
  })
}

describe('chess HTTP failure visibility', () => {
  it('checks every game store for readiness and keeps process liveness independent', async () => {
    const f = await fixture()
    expect((await f.request('/health/ready')).status).toBe(200)
    const variant = f.app.variants.services.get('signal')!
    vi.spyOn(variant.store, 'health').mockImplementation(() => { throw new Error('private database location') })
    expect((await f.request('/api/signal/health')).status).toBe(503)
    const ready = await f.request('/health/ready')
    expect(ready.status).toBe(503)
    expect(await ready.json()).toEqual({ ok: false, service: 'iva-chess', diagnostics: { errors: 2, lastErrorAt: 1234 } })
    expect((await f.request('/health/live')).status).toBe(200)
    expect((await f.request('/api/health')).status).toBe(200)
    expect(f.lines).toHaveLength(2)
    expect(f.lines.join('\n')).not.toContain('private database location')
  })

  it('observes server errors from all seven HTTP games without leaking exception or URL secrets', async () => {
    const f = await fixture()
    const secret = 'PRIVATE_HTTP_TOKEN_74ca9'
    const fail = () => { throw new Error(`unexpected persistence failure ${secret}`) }
    vi.spyOn(f.app.service, 'ensureGuest').mockImplementation(fail)
    vi.spyOn(f.app.overdrive.service, 'ensureGuest').mockImplementation(fail)
    vi.spyOn(f.app.colossus.service, 'ensureGuest').mockImplementation(fail)
    for (const variant of f.app.variants.services.values()) vi.spyOn(variant, 'create').mockImplementation(fail)
    const paths = ['/api/guest', '/api/overdrive/guest', '/api/colossus/guest',
      ...['wildcard', 'chorus', 'chimera', 'signal'].map(game => `/api/${game}/rooms`)]
    for (const path of paths) {
      const response = await f.request(`${path}?token=${secret}`, {})
      expect(response.status, path).toBe(500)
      expect(await response.text()).not.toContain(secret)
    }
    expect(f.lines).toHaveLength(7)
    expect(f.lines.join('\n')).not.toContain(secret)
    expect(f.diagnostics.snapshot()).toEqual({ errors: 7, lastErrorAt: 1234 })
    expect((await f.request('/api/rooms')).status).toBe(401)
    expect(f.lines).toHaveLength(7)
  })

  it('rejects malformed upgrades as client errors and logs unexpected upgrade failures', async () => {
    const f = await fixture()
    expect(await rejectedUpgrade(f.origin, '/%E0%A4%A')).toBe(400)
    expect(f.lines).toHaveLength(0)
    vi.spyOn(f.app.service, 'authenticate').mockImplementation(() => { throw new Error('private authentication token') })
    vi.spyOn(f.app.overdrive.service, 'authenticate').mockImplementation(() => { throw new Error('private authentication token') })
    expect(await rejectedUpgrade(f.origin, '/ws')).toBe(500)
    expect(await rejectedUpgrade(f.origin, '/overdrive-online')).toBe(500)
    expect(f.lines).toHaveLength(2)
    expect(f.lines.join('\n')).not.toContain('private authentication token')
  })
})
