import { createStaticCachePolicy } from './static-art-cache'
import { chessEntryForPath } from '@iva-games/game-registry'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { createClientAddressReader, createHttpLifecycle, createServerDiagnostics, GAME_CONTENT_SECURITY_POLICY, isStaticAssetPath, staticContentType } from '@iva-games/session-kit/http'
import type { ServerDiagnostics } from '@iva-games/session-kit/http'
import { RULES_VERSION } from '@chess-2/remorse/core'
import { ONLINE_PROTOCOL } from '@chess-2/remorse/online/protocol'
import type { OnlineServerMessage } from '@chess-2/remorse/online/protocol'
import { RoomService } from './rooms'
import type { RoomOptions } from './rooms'
import { RoomStore } from './store'
import { clientMessage, createRequest, emptyRequest, identifier, joinRequest, OnlineError } from './validation'
import { createOverdriveGateway } from './overdrive/http'
import { createColossusGateway } from './colossus/http'
import { createVariantsGateway } from './variants/http'
import { variantAdapters } from './variants/adapters'
import type { VariantId } from './variants/types'

const MAX_BODY = 16_384
const COOKIE = 'remorse_guest'

// GLTFLoader decodes the images embedded in a local GLB through browser-created
// blob URLs. It fetches them for ImageBitmap or hands them to an image element.
const CHESS_CONTENT_SECURITY_POLICY = GAME_CONTENT_SECURITY_POLICY
  .replace("img-src 'self' data:", "img-src 'self' data: blob:")
  .replace("connect-src 'self'", "connect-src 'self' blob:")

export interface OnlineServerOptions extends RoomOptions {
  databasePath: string
  staticDir?: string
  publicOrigin?: string
  allowedOrigins?: readonly string[]
  secureCookies?: boolean
  trustedProxyIps?: readonly string[]
  heartbeatMs?: number
  overdriveDatabasePath?: string
  shutdownGraceMs?: number
  colossusDatabasePath?: string
  colossusPresenceTimeoutMs?: number
  variantDatabasePaths?: Partial<Record<VariantId, string>>
  diagnostics?: ServerDiagnostics
}

class RateLimit {
  private readonly entries = new Map<string, { start: number; count: number }>()
  allow(key: string, limit: number, duration = 60_000) {
    const now = Date.now()
    const entry = this.entries.get(key)
    if (!entry || now - entry.start >= duration) {
      if (this.entries.size >= 8192) {
        for (const [id, item] of this.entries) if (now - item.start >= duration) this.entries.delete(id)
        if (this.entries.size >= 8192) return false
      }
      this.entries.set(key, { start: now, count: 1 })
      return true
    }
    entry.count++
    return entry.count <= limit
  }
}

function cookie(request: IncomingMessage): string | undefined {
  return request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
}

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff' })
  response.end(JSON.stringify(body))
}

async function body(request: IncomingMessage): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new OnlineError('invalidMessage', 415)
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY) throw new OnlineError('invalidMessage', 413)
    chunks.push(buffer)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new OnlineError('invalidMessage') }
}

function requestPath(request: IncomingMessage): { requestUrl: URL; pathname: string; decoded: string } {
  try {
    if (!request.url?.startsWith('/') || request.url.startsWith('//')) throw new OnlineError('invalidMessage')
    const requestUrl = new URL(request.url, 'http://localhost')
    const pathname = requestUrl.pathname
    const decoded = decodeURIComponent(pathname)
    if (decoded.includes('\0')) throw new OnlineError('invalidMessage')
    return { requestUrl, pathname, decoded }
  } catch {
    throw new OnlineError('invalidMessage', 400)
  }
}

export function createOnlineServer(options: OnlineServerOptions) {
  const store = new RoomStore(options.databasePath)
  const service = new RoomService(store, options)
  const limits = new RateLimit()
  const clientAddress = createClientAddressReader(options.trustedProxyIps)
  const origin = options.publicOrigin ? new URL(options.publicOrigin).origin : null
  const allowed = new Set([...(origin ? [origin] : []), ...(options.allowedOrigins ?? []).map(value => new URL(value).origin)])
  const secure = options.secureCookies ?? origin?.startsWith('https:') ?? false
  const root = options.staticDir ? resolve(options.staticDir) : null
  const diagnostics = options.diagnostics ?? createServerDiagnostics('chess')
  const cachePolicy = createStaticCachePolicy(root)
  let closing = false

  function validOrigin(request: IncomingMessage): boolean {
    const supplied = request.headers.origin
    if (!supplied || supplied === 'null') return false
    if (allowed.size > 0) return allowed.has(supplied)
    return supplied === 'http://' + request.headers.host
  }
  function guest(request: IncomingMessage): string {
    const value = service.authenticate(cookie(request))
    if (!value) throw new OnlineError('guestRequired', 401)
    return value
  }

  const overdrive = createOverdriveGateway({
    databasePath: options.overdriveDatabasePath ?? (options.databasePath === ':memory:' ? ':memory:' : options.databasePath + '.overdrive.sqlite'),
    secureCookies: secure, validOrigin, clientAddress, heartbeatMs: options.heartbeatMs, diagnostics,
    now: options.now, inactiveMs: options.inactiveMs, finishedMs: options.finishedMs,
  })
  const colossus = createColossusGateway({
    databasePath: options.colossusDatabasePath ?? (options.databasePath === ':memory:' ? ':memory:' : options.databasePath + '.colossus.sqlite'),
    secureCookies: secure, validOrigin, clientAddress, now: options.now, inactiveMs: options.inactiveMs, finishedMs: options.finishedMs, diagnostics,
    presenceTimeoutMs: options.colossusPresenceTimeoutMs,
  })

  const variants = createVariantsGateway({
    adapters: variantAdapters, databasePaths: Object.fromEntries(variantAdapters.map(adapter => [adapter.id,
      options.variantDatabasePaths?.[adapter.id] ?? (options.databasePath === ':memory:' ? ':memory:' : options.databasePath + '.' + adapter.id + '.sqlite'),
    ])) as Record<VariantId, string>,
    validOrigin, clientAddress, now: options.now, inactiveMs: options.inactiveMs, finishedMs: options.finishedMs, diagnostics,
  })

  const server = createServer((request, response) => { void lifecycle.run(async () => {
    let diagnosticRoute = 'http'
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('X-Frame-Options', 'DENY')
    response.setHeader('Content-Security-Policy', CHESS_CONTENT_SECURITY_POLICY)
    try {
      if (closing) throw new OnlineError('serverError', 503)
      const { requestUrl, pathname, decoded } = requestPath(request)
      if ((pathname === '/health/live' || pathname === '/health/ready') && request.method === 'GET') {
        if (pathname === '/health/ready') {
          try {
            store.health(); overdrive.store.health(); colossus.store.health()
            for (const variant of variants.services.values()) variant.store.health()
          } catch (error) {
            diagnostics.report('READINESS_FAILED', error, { route: '/health/ready', method: 'GET' })
            json(response, 503, { ok: false, service: 'iva-chess', diagnostics: diagnostics.snapshot() }); return
          }
        }
        json(response, 200, { ok: true, service: 'iva-chess', diagnostics: diagnostics.snapshot() }); return
      }
      if (variantAdapters.some(({ id }) => pathname === '/api/' + id || pathname.startsWith('/api/' + id + '/'))) {
        await variants.handle(request, response, pathname); return
      }
      if (await overdrive.handle(request, response, pathname)) return
      if (await colossus.handle(request, response, pathname)) return
      if (pathname === '/api/health' && request.method === 'GET') {
        try { store.health() }
        catch (error) {
          diagnostics.report('READINESS_FAILED', error, { route: '/api/health', method: 'GET', gameId: 'remorse' })
          json(response, 503, { ok: false, error: 'serverError', diagnostics: diagnostics.snapshot() }); return
        }
        json(response, 200, { ok: true, protocol: ONLINE_PROTOCOL, rulesVersion: RULES_VERSION, diagnostics: diagnostics.snapshot() })
        return
      }
      if (pathname.startsWith('/api/')) {
        diagnosticRoute = 'api'
        const address = clientAddress(request)
        if (!limits.allow('http/' + address, 180)) throw new OnlineError('rateLimited', 429)
        if (request.method === 'POST' && !validOrigin(request)) throw new OnlineError('notYourSeat', 403)
        if (pathname === '/api/guest' && request.method === 'POST') {
          emptyRequest(await body(request))
          const session = service.ensureGuest(cookie(request))
          response.setHeader('Set-Cookie', COOKIE + '=' + session.token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000' + (secure ? '; Secure' : ''))
          json(response, 200, { protocol: ONLINE_PROTOCOL })
          return
        }
        const identity = guest(request)
        if (pathname === '/api/rooms' && request.method === 'POST') {
          if (!limits.allow('create/' + identity, 12)) throw new OnlineError('rateLimited', 429)
          const created = service.create(identity, createRequest(await body(request)))
          json(response, 201, created)
          return
        }
        const match = /^\/api\/rooms\/([a-zA-Z0-9_-]+)(?:\/(join|invite))?$/.exec(pathname)
        if (!match) throw new OnlineError('roomMissing', 404)
        const roomId = identifier(match[1])
        if (!match[2] && request.method === 'GET') {
          json(response, 200, { snapshot: service.snapshot(roomId, identity) })
          return
        }
        if (match[2] === 'join' && request.method === 'POST') {
          json(response, 200, { snapshot: service.join(roomId, identity, joinRequest(await body(request))) })
          return
        }
        if (match[2] === 'invite' && request.method === 'POST') {
          emptyRequest(await body(request))
          json(response, 200, { invite: service.invite(roomId, identity) })
          return
        }
        throw new OnlineError('invalidMessage', 405)
      }
      if (!root || (request.method !== 'GET' && request.method !== 'HEAD')) {
        json(response, 404, { error: 'roomMissing' })
        return
      }
      diagnosticRoute = 'static'
      let file = resolve(root, '.' + decoded)
      if (file !== root && !file.startsWith(root + sep)) throw new OnlineError('notYourSeat', 403)
      const fileInfo = (path: string) => stat(path).catch(error => {
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null
        throw error
      })
      let info = await fileInfo(file)
      if (!info?.isFile()) {
        if (isStaticAssetPath(decoded)) { json(response, 404, { error: 'roomMissing' }); return }
        const entry = chessEntryForPath(decoded)
        file = resolve(root, entry)
        info = await fileInfo(file)
        // A separately built game has its entry at the static root. The combined
        // build retains the dedicated game entries, which take precedence.
        if ((entry !== 'index.html') && !info?.isFile()) {
          file = resolve(root, 'index.html')
          info = await fileInfo(file)
        }
      }
      if (!info?.isFile()) { json(response, 503, { error: 'serverError' }); return }
      response.writeHead(200, { 'Content-Type': staticContentType(file),
        'Content-Length': info.size, 'Cache-Control': await cachePolicy(requestUrl) })
      if (request.method === 'HEAD') response.end()
      else {
        const stream = createReadStream(file)
        response.once('close', () => stream.destroy())
        stream.on('error', error => {
          diagnostics.report('STATIC_READ_FAILED', error, { route: 'static', method: request.method })
          response.destroy()
        }).pipe(response)
      }
    } catch (error) {
      const failure = error instanceof OnlineError ? error : new OnlineError('serverError', 500)
      if (failure.status === 500) diagnostics.report('HTTP_FAILED', error, { route: diagnosticRoute, method: request.method, gameId: 'remorse' })
      if (!response.headersSent && !response.destroyed) {
        json(response, failure.status, { error: failure.code })
      } else if (!response.destroyed) response.destroy()
    }
  }) })
  const lifecycle = createHttpLifecycle(server, options.shutdownGraceMs)
  server.requestTimeout = 15_000
  server.headersTimeout = 10_000

  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY, perMessageDeflate: false })
  const identities = new WeakMap<WebSocket, string>()
  const alive = new WeakSet<WebSocket>()
  server.on('upgrade', (request, socket, head) => {
    try {
      const { pathname } = requestPath(request)
      if (pathname === '/overdrive-online') {
        overdrive.upgrade(request, socket, head)
        return
      }
      if (closing || pathname !== '/ws' || !validOrigin(request)) {
        throw new OnlineError('notYourSeat', 403)
      }
      if (sockets.clients.size >= 1000 || !limits.allow('upgrade/' + clientAddress(request), 60)) throw new OnlineError('rateLimited', 429)
      const identity = guest(request)
      sockets.handleUpgrade(request, socket, head, ws => {
        identities.set(ws, identity)
        sockets.emit('connection', ws, request)
      })
    } catch (error) {
      const failure = error instanceof OnlineError ? error : new OnlineError('serverError', 500)
      if (failure.status === 500) diagnostics.report('WEBSOCKET_UPGRADE_FAILED', error, { route: 'websocket', gameId: 'remorse' })
      socket.write('HTTP/1.1 ' + failure.status + ' Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
      socket.destroy()
    }
  })

  sockets.on('connection', ws => {
    const identity = identities.get(ws)!
    const connectionId = randomUUID()
    let roomId: string | null = null
    const send = (message: OnlineServerMessage) => {
      if (ws.readyState !== WebSocket.OPEN) return
      if (ws.bufferedAmount > 2 * 1024 * 1024) { ws.close(1013, 'slow receiver'); return }
      ws.send(JSON.stringify(message))
    }
    alive.add(ws)
    ws.on('pong', () => alive.add(ws))
    const handshake = setTimeout(() => ws.close(1008, 'hello required'), 5000)
    handshake.unref()
    ws.on('message', (data, binary) => {
      let commandId: string | undefined
      try {
        if (binary) throw new OnlineError('invalidMessage')
        if (!limits.allow('message/' + identity, 60, 10_000)) throw new OnlineError('rateLimited', 429)
        const input = clientMessage(JSON.parse(data.toString()))
        if (input.type === 'hello') {
          if (roomId) throw new OnlineError('invalidMessage')
          const snapshot = service.connect(input.roomId, identity, { id: connectionId, send,
            replace: () => { send({ type: 'replaced' }); ws.close(4001, 'seat replaced') } })
          roomId = input.roomId
          clearTimeout(handshake)
          send({ type: 'welcome', snapshot })
          return
        }
        if (!roomId) throw new OnlineError('notReady')
        if (input.type === 'sync') send({ type: 'welcome', snapshot: service.snapshot(roomId, identity) })
        else {
          commandId = input.commandId
          send(service.execute(roomId, identity, connectionId, input))
        }
      } catch (error) {
        const failure = error instanceof OnlineError ? error : new OnlineError(error instanceof SyntaxError ? 'invalidMessage' : 'serverError', error instanceof SyntaxError ? 400 : 500)
        if (failure.status === 500) diagnostics.report('WEBSOCKET_MESSAGE_FAILED', error, { route: 'websocket', gameId: 'remorse', ...(roomId ? { roomId } : {}) })
        send({ type: 'error', code: failure.code, ...(commandId ? { commandId } : {}) })
        if (failure.code === 'protocolMismatch' || failure.code === 'replaced') ws.close(4001, failure.code)
      }
    })
    ws.on('error', () => { /* close performs the seat cleanup; no sensitive payloads are logged. */ })
    ws.on('close', () => {
      clearTimeout(handshake)
      if (roomId) service.disconnect(roomId, identity, connectionId)
    })
  })

  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!alive.has(ws)) { ws.terminate(); continue }
      alive.delete(ws)
      ws.ping()
    }
  }, options.heartbeatMs ?? 15_000)
  heartbeat.unref()
  const cleanup = setInterval(() => {
    try { service.cleanup() }
    catch (error) { diagnostics.report('CLEANUP_FAILED', error, { gameId: 'remorse' }) }
  }, 60_000)
  cleanup.unref()

  let closeWork: Promise<void> | undefined

  return {
    server, service, store, overdrive, colossus, variants,
    async listen(port = 4173, host = '127.0.0.1') {
      await new Promise<void>((resolveListen, reject) => {
        server.once('error', reject)
        server.listen(port, host, () => { server.off('error', reject); resolveListen() })
      })
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Missing HTTP listener')
      return { host, port: address.port }
    },
    close(): Promise<void> {
      if (closeWork) return closeWork
      closing = true
      clearInterval(heartbeat)
      clearInterval(cleanup)
      const httpClosed = lifecycle.close()
      for (const ws of sockets.clients) ws.terminate()
      const socketsClosed = new Promise<void>(resolveClose => sockets.close(() => resolveClose()))
      // All games share HTTP. Keep their stores open until accepted requests
      // finish, including actions whose client disconnected during the drain.
      closeWork = Promise.all([httpClosed, socketsClosed, overdrive.close(httpClosed), colossus.close(httpClosed), variants.close(httpClosed)]).then(() => { service.close() })
      return closeWork
    },
  }
}
