import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createOnlineServer } from '../src/http'

async function withStaticFiles(files: Record<string, string>, check: (origin: string) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), 'chess-2-static-'))
  const app = createOnlineServer({ databasePath: ':memory:', staticDir: directory })
  try {
    for (const [path, content] of Object.entries(files)) {
      const target = join(directory, path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, content)
    }
    const { port } = await app.listen(0)
    await check(`http://127.0.0.1:${port}`)
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
}

describe('workspace production entry points', () => {
  it('serves the distinct entries and unchanged asset URLs from a combined build', async () => {
    await withStaticFiles({
      'index.html': '<title>Chess catalogue</title>',
      'remorse/index.html': '<title>REMORSE</title>',
      'overdrive/index.html': '<title>OVERDRIVE</title>',
      'assets/overdrive/entry.js': 'export const game = "overdrive"',
    }, async origin => {
      expect(await (await fetch(origin + '/')).text()).toBe('<title>Chess catalogue</title>')
      for (const path of ['/remorse', '/remorse/', '/remorse/room']) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(200)
        expect(await response.text()).toBe('<title>REMORSE</title>')
      }
      for (const path of ['/overdrive', '/overdrive/', '/overdrive/room']) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(200)
        expect(await response.text()).toBe('<title>OVERDRIVE</title>')
      }
      const script = await fetch(origin + '/assets/overdrive/entry.js')
      expect(script.headers.get('content-type')).toContain('application/javascript')
      expect(await script.text()).toBe('export const game = "overdrive"')
      const head = await fetch(origin + '/overdrive/', { method: 'HEAD' })
      expect(head.headers.get('content-length')).toBe(String('<title>OVERDRIVE</title>'.length))
      expect(await head.text()).toBe('')
    })
  })

  it('caches a named artwork for a year only under the digest of its served bytes', async () => {
    const asset = '/assets/echo/sculpted-v1/w-rook.webp'
    const digest = createHash('sha256').update('updated drawing').digest('hex')
    await withStaticFiles({
      [asset.slice(1)]: 'updated drawing', 'assets/index-Dg3f83Ld.js': 'bundle', 'assets/rook-portrait.webp': 'named',
      'cache-manifests/echo.json': JSON.stringify({ revisions: { [asset]: digest }, bundled: ['/assets/index-Dg3f83Ld.js'] }),
    }, async origin => {
      for (const [path, policy] of [
        [asset, 'no-cache'],
        ['/assets/rook-portrait.webp', 'no-cache'],
        [asset + '?v=old', 'no-cache'],
        [asset + '?v=' + '0'.repeat(64), 'no-cache'],
        [asset + '?v=' + digest, 'public, max-age=31536000, immutable'],
        ['/assets/index-Dg3f83Ld.js', 'public, max-age=31536000, immutable'],
      ]) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(200)
        expect(response.headers.get('cache-control')).toBe(policy)
      }
    })
  })

  it('keeps invitation paths usable when STATIC_DIR points to the standalone Overdrive output', async () => {
    await withStaticFiles({ 'index.html': '<title>OVERDRIVE standalone</title>' }, async origin => {
      for (const path of ['/', '/overdrive/', '/overdrive/room']) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(200)
        expect(await response.text()).toBe('<title>OVERDRIVE standalone</title>')
      }
      for (const path of ['/assets/missing.js', '/assets/overdrive/models/missing.glb', '/overdrive/missing.js']) {
        const response = await fetch(origin + path)
        expect(response.status).toBe(404)
        expect(response.headers.get('content-type')).toContain('application/json')
      }
    })
  })

  it('sets a restrictive game policy and gives only fingerprinted assets immutable caching', async () => {
    await withStaticFiles({
      'index.html': '<title>Chess catalogue</title>',
      'assets/entry-aB3dEf_9.js': 'export const ready = true',
      'cache-manifests/remorse.json': JSON.stringify({ revisions: {}, bundled: ['/assets/entry-aB3dEf_9.js'] }),
      'assets/remorse/model.glb': 'model bytes',
      'assets/remorse/manifest.json': '{"version":1}',
      'assets/physics.wasm': 'wasm bytes',
    }, async origin => {
      const entry = await fetch(origin + '/')
      expect(entry.headers.get('cache-control')).toBe('no-cache')
      const policy = entry.headers.get('content-security-policy')!
      expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval'")
      expect(policy.split(';').map(value => value.trim())).toContain("font-src 'self' data:")
      expect(policy).toContain("worker-src 'self'")
      expect(policy).toContain("object-src 'none'")
      expect(policy).toContain("frame-ancestors 'none'")
      expect(policy).not.toContain("'unsafe-eval'")
      const compiled = await fetch(origin + '/assets/entry-aB3dEf_9.js')
      expect(compiled.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
      for (const [path, type] of [['model.glb', 'model/gltf-binary'], ['manifest.json', 'application/json']]) {
        const response = await fetch(origin + '/assets/remorse/' + path)
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toContain(type)
        expect(response.headers.get('cache-control')).not.toContain('immutable')
      }
      expect((await fetch(origin + '/assets/physics.wasm')).headers.get('content-type')).toBe('application/wasm')
      expect((await fetch(origin + '/assets')).status).toBe(404)
      for (const path of ['/%E0%A4%A', '/%FF', '/%00', '/api/overdrive/%E0%A4%A']) {
        expect((await fetch(origin + path)).status, path).toBe(400)
      }
    })
  })
})
