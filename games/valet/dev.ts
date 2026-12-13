import { readFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

// Vite development only. No entry or copy into the public build.
export function valetPreview(): Plugin {
  return {
    name: 'valet-local-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__valet', async (req, res) => {
        const name = req.url?.slice(1) ?? ''
        if (!/^(?:index\.html|style\.css|(?:audio|draw|game|rules)\.mjs|(?:court|fleet|poster)\.png)$/.test(name)) {
          res.writeHead(404).end()
          return
        }
        try {
          const file = await readFile(new URL('./' + name, import.meta.url))
          const type = name.endsWith('.mjs') ? 'text/javascript' : name.endsWith('.png') ? 'image/png'
            : name.endsWith('.css') ? 'text/css' : 'text/html'
          res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(file)
        } catch { res.writeHead(404).end() }
      })
    }
  }
}
