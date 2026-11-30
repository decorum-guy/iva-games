import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import type { ServerDiagnostics } from '@iva-games/session-kit/http';
import { VariantRooms } from './rooms';
import type { VariantRoomOptions } from './rooms';
import { VariantStore } from './store';
import type { VariantAdapter, VariantId } from './types';
import { VariantError } from './types';

interface GatewayOptions extends VariantRoomOptions {
  adapters: readonly VariantAdapter[];
  databasePaths: Record<VariantId, string>;
  validOrigin(request: IncomingMessage): boolean;
  clientAddress(request: IncomingMessage): string;
  diagnostics?: ServerDiagnostics;
}
function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(value));
}
function credential(request: IncomingMessage, required = true): string | undefined {
  const authorization = request.headers.authorization;
  if (authorization === undefined && !required) return undefined;
  if (typeof authorization !== 'string' || !/^Bearer [A-Za-z0-9_-]{43}$/.test(authorization)) throw new VariantError('guestRequired', 401);
  return authorization.slice(7);
}
async function body(request: IncomingMessage): Promise<unknown> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) throw new VariantError('invalidMessage', 415);
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk); size += buffer.length;
    if (size > 16_384) throw new VariantError('invalidMessage', 413);
    chunks.push(buffer);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new VariantError('invalidMessage'); }
}

export function createVariantsGateway(options: GatewayOptions) {
  const diagnostics = options.diagnostics ?? createServerDiagnostics('chess');
  const services = new Map<VariantId, VariantRooms>();
  try {
    for (const adapter of options.adapters) services.set(adapter.id,
      new VariantRooms(new VariantStore(options.databasePaths[adapter.id], adapter.id), adapter, options));
  } catch (error) { for (const service of services.values()) service.store.close(); throw error; }
  const limits = new Map<string, { at: number; count: number }>();
  const allow = (key: string, maximum: number) => {
    const now = Date.now(), old = limits.get(key);
    if (old && now - old.at < 60_000) return ++old.count <= maximum;
    if (limits.size >= 8192) {
      for (const [id, item] of limits) if (now - item.at >= 60_000) limits.delete(id);
      if (limits.size >= 8192) return false;
    }
    limits.set(key, { at: now, count: 1 }); return true;
  };
  let closing = false;
  let closeWork: Promise<void> | undefined;
  const cleanup = setInterval(() => { for (const service of services.values()) {
    try { service.cleanup(); } catch (error) { diagnostics.report('CLEANUP_FAILED', error, { gameId: service.adapter.id }); }
  } }, 60_000);
  cleanup.unref();
  return {
    services,
    async handle(request: IncomingMessage, response: ServerResponse, pathname: string): Promise<boolean> {
      const route = /^\/api\/(wildcard|chorus|chimera|signal)(?:\/(.*))?$/.exec(pathname);
      if (!route) return false;
      try {
        if (closing) throw new VariantError('serverError', 503);
        const service = services.get(route[1] as VariantId);
        if (!service) throw new VariantError('roomMissing', 404);
        const address = options.clientAddress(request), path = route[2];
        if (!allow('ip/' + address, 900)) throw new VariantError('rateLimited', 429);
        if (path === 'health' && request.method === 'GET') {
          try { service.store.health(); }
          catch (error) {
            diagnostics.report('READINESS_FAILED', error, { route: 'health', method: 'GET', gameId: service.adapter.id });
            json(response, 503, { ok: false, error: 'serverError', diagnostics: diagnostics.snapshot() }); return true;
          }
          json(response, 200, { ok: true, protocol: service.adapter.id + '-online-v1', rulesVersion: service.adapter.rulesVersion, diagnostics: diagnostics.snapshot() }); return true;
        }
        if (request.method === 'POST' && !options.validOrigin(request)) throw new VariantError('notYourSeat', 403);
        if (path === 'rooms' && request.method === 'POST') {
          if (!allow('create/' + address, 16)) throw new VariantError('rateLimited', 429);
          json(response, 201, service.create(await body(request), credential(request, false))); return true;
        }
        const match = /^rooms\/([A-Za-z0-9_-]{16,80})(?:\/(join|commands))?$/.exec(path ?? '');
        if (!match) throw new VariantError('roomMissing', 404);
        if (match[2] === 'join' && request.method === 'POST') {
          if (!allow('join/' + address, 30)) throw new VariantError('rateLimited', 429);
          json(response, 200, service.join(match[1], await body(request), credential(request, false))); return true;
        }
        const bearer = credential(request)!;
        // Rate limiting uses room/address keys and never retains bearer secrets.
        if (!allow('room/' + match[1] + '/' + address, 360)) throw new VariantError('rateLimited', 429);
        if (!match[2] && request.method === 'GET') json(response, 200, service.get(match[1], bearer));
        else if (match[2] === 'commands' && request.method === 'POST') json(response, 200, service.execute(match[1], bearer, await body(request)));
        else throw new VariantError('invalidMessage', 405);
      } catch (error) {
        const failure = error instanceof VariantError ? error : new VariantError('serverError', 500);
        if (failure.status === 500) diagnostics.report('HTTP_FAILED', error, { route: 'api', method: request.method, gameId: route[1] });
        if (!response.headersSent && !response.destroyed) {
          json(response, failure.status, { error: failure.code });
        } else if (!response.destroyed) response.destroy();
      }
      return true;
    },
    close(httpDrained: Promise<void> = Promise.resolve()): Promise<void> {
      if (closeWork) return closeWork;
      closing = true; clearInterval(cleanup);
      closeWork = httpDrained.then(() => { for (const service of services.values()) service.store.close(); });
      return closeWork;
    },
  };
}
