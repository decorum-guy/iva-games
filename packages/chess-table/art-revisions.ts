import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'

const artwork = /\.(webp|svg|png|jpe?g|glb|gltf|bin|hdr)$/i
const hashedOutput = /^assets\/.+-[\w-]{8}\.[^/]+$/

/** Give every standalone build its own cache keys and a manifest for its HTTP server. */
export function chessArtRevisions(): Plugin {
  let game: string
  let publicRoot: string
  let revisions: Record<string, string>
  return {
    name: 'chess-art-revisions',
    config(config) {
      const root = resolve(config.root ?? '.')
      game = basename(root)
      publicRoot = resolve(root, typeof config.publicDir === 'string' ? config.publicDir : 'public')
      revisions = {}
      function collect(directory: string) {
        for (const entry of readdirSync(join(publicRoot, directory), { withFileTypes: true })) {
          const path = directory + '/' + entry.name
          if (entry.isDirectory()) collect(path)
          else if (entry.isFile() && artwork.test(entry.name)) {
            revisions['/' + path] = createHash('sha256').update(readFileSync(join(publicRoot, path))).digest('hex')
          }
        }
      }
      if (existsSync(join(publicRoot, 'assets'))) collect('assets')
      return { define: { 'import.meta.env.CHESS_ART_REVISIONS': JSON.stringify(revisions) } }
    },
    configureServer(server) {
      server.watcher.on('all', (event, file: string) => {
        if (['add', 'change', 'unlink'].includes(event) && relative(publicRoot, file).split(sep)[0] === 'assets' && artwork.test(file)) {
          void server.restart()
        }
      })
    },
    generateBundle(_options, bundle) {
      const bundled = Object.keys(bundle).filter(name => hashedOutput.test(name)).map(name => '/' + name)
      this.emitFile({ type: 'asset', fileName: 'cache-manifests/' + game + '.json', source: JSON.stringify({ revisions, bundled }) })
    },
  }
}
