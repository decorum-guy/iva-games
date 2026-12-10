import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { request as httpRequest } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import { createPlatformHttpServer } from '../src/http';
import { PlatformService } from '../src/service';

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function fixture(files: Record<string, string> = { 'index.html': '<title>Portal</title>' }) {
  const directory = await mkdtemp(join(tmpdir(), 'iva-platform-http-'));
  for (const [path, content] of Object.entries(files)) {
    const target = join(directory, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  const lines: string[] = [];
  const diagnostics = createServerDiagnostics('platform', { now: () => 1234, write: line => lines.push(line) });
  const platform = new PlatformService({ databasePath: ':memory:', publicOrigin: 'http://portal.test' });
  await platform.ready;
  const server = createPlatformHttpServer(platform, {
    publicOrigin: 'http://portal.test', allowedHosts: ['portal.test'], serveDirectory: directory, diagnostics,
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  cleanups.push(async () => {
    await server.shutdown();
    if (platform.db.open) platform.close();
    await rm(directory, { recursive: true, force: true });
  });
  const request = (path: string, method = 'GET') => new Promise<Response>((resolve, reject) => {
    const outgoing = httpRequest(origin + path, { method, headers: { Host: 'portal.test' } }, incoming => {
      const chunks: Buffer[] = [];
      incoming.on('data', chunk => chunks.push(Buffer.from(chunk)));
      incoming.on('end', () => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(incoming.headers)) {
          for (const item of Array.isArray(value) ? value : value ? [value] : []) headers.append(name, item);
        }
        resolve(new Response(method === 'HEAD' ? null : Buffer.concat(chunks).toString(), { status: incoming.statusCode!, headers }));
      });
      incoming.on('error', reject);
    });
    outgoing.on('error', reject); outgoing.end();
  });
  return { platform, diagnostics, lines, request };
}

describe('platform HTTP recovery contract', () => {
  it('keeps navigation routes usable but never replaces a missing asset with HTML', async () => {
    const f = await fixture();
    for (const path of ['/', '/district', '/district/room/known']) {
      const response = await f.request(path);
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-cache');
      expect(response.headers.get('content-security-policy')?.split(';').map(value => value.trim())).toContain("font-src 'self' data:");
      expect(await response.text()).toBe('<title>Portal</title>');
    }
    for (const path of ['/assets/missing.js', '/assets/missing', '/assets', '/assets/', '/missing.glb', '/shift-assets/missing.glb', '/missing.json?token=private']) {
      const response = await f.request(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.text()).not.toContain('<title>');
    }
    expect(f.diagnostics.snapshot().errors).toBe(0);
  });

  it('serves the playtest directory and keeps relative game assets on the same route', async () => {
    const base = '/playtests/a-bell-for-two';
    const f = await fixture({
      'index.html': '<title>Portal</title>',
      'playtests/a-bell-for-two/index.html': '<title>Bell</title>',
      'playtests/a-bell-for-two/music.html': '<title>Music</title>',
    });
    const redirect = await f.request(base + '?lang=en');
    expect(redirect.status).toBe(308);
    expect(new URL(redirect.headers.get('location')!, 'https://portal.test' + base).pathname).toBe(base + '/');
    expect(redirect.headers.get('location')).toContain('?lang=en');
    expect(await (await f.request(base + '/')).text()).toBe('<title>Bell</title>');
    expect(await (await f.request(base + '/music.html')).text()).toBe('<title>Music</title>');
    expect((await f.request(base + '/missing')).status).toBe(404);
    expect((await f.request(base + '/missing.glb')).status).toBe(404);
    expect(await (await f.request('/proof/')).text()).toBe('<title>Portal</title>');
  });

  it('serves models, fonts, media and modules with correct MIME and cache lifetimes', async () => {
    const types = {
      'assets/index-aB3dEf_9.js': 'application/javascript',
      'assets/index-Xy4Zab_8.css': 'text/css',
      'shift-assets/model.glb': 'model/gltf-binary',
      'shift-assets/manifest.json': 'application/json',
      'shift-assets/font.ttf': 'font/ttf',
      'shift-assets/font.woff2': 'font/woff2',
      'assets/music.ogg': 'audio/ogg',
      'assets/music.mp3': 'audio/mpeg',
      'assets/physics.wasm': 'application/wasm',
      'assets/cover.jpg': 'image/jpeg',
    };
    const files = Object.fromEntries(Object.keys(types).map(path => [path, 'test asset bytes']));
    const f = await fixture({ 'index.html': '<title>Portal</title>', ...files });
    for (const [path, type] of Object.entries(types)) {
      const response = await f.request('/' + path);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain(type);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(await response.text()).toBe('test asset bytes');
    }
    for (const path of ['/assets/index-aB3dEf_9.js?version=latest', '/assets/index-Xy4Zab_8.css']) {
      expect((await f.request(path)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    }
    expect((await f.request('/shift-assets/model.glb')).headers.get('cache-control')).not.toContain('immutable');
    expect((await f.request('/assets/music.ogg')).headers.get('cache-control')).not.toContain('immutable');
    const head = await f.request('/shift-assets/font.ttf', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.headers.get('content-length')).toBe(String(Buffer.byteLength('test asset bytes')));
    expect(await head.text()).toBe('');
  });

  it('rejects malformed paths without reporting them as server errors', async () => {
    const f = await fixture();
    for (const path of ['/%E0%A4%A', '/%FF', '/%00', '/api/platform/v1/%E0%A4%A']) {
      expect((await f.request(path)).status, path).toBe(400);
    }
    expect(f.lines).toEqual([]);
  });

  it('reports unavailable SQLite readiness while liveness stays available', async () => {
    const f = await fixture();
    expect((await f.request('/health/ready')).status).toBe(200);
    f.platform.db.close();
    const ready = await f.request('/health/ready');
    expect(ready.status).toBe(503);
    expect(await ready.json()).toEqual({ ok: false, service: 'iva-platform', diagnostics: { errors: 1, lastErrorAt: 1234 } });
    const live = await f.request('/health/live');
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ ok: true, service: 'iva-platform', diagnostics: { errors: 1, lastErrorAt: 1234 } });
    expect(f.lines).toHaveLength(1);
    expect(f.lines[0]).toContain('READINESS_FAILED');
  });

  it('logs an unexpected HTTP failure once without exposing request or exception secrets', async () => {
    const f = await fixture();
    const secret = 'PRIVATE_REQUEST_TOKEN_7d309';
    vi.spyOn(f.platform, 'catalogue').mockImplementation(() => { throw new Error(`database error ${secret}`); });
    const response = await f.request(`/api/platform/v1/games?token=${secret}`);
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain(secret);
    expect(f.lines).toHaveLength(1);
    expect(f.lines[0]).toContain('HTTP_FAILED');
    expect(f.lines[0]).not.toContain(secret);
    expect(f.diagnostics.snapshot()).toEqual({ errors: 1, lastErrorAt: 1234 });
  });
});
