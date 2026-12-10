import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const immutable = 'public, max-age=31536000, immutable'

async function readBuildManifests(root: string) {
  const directory = join(root, 'cache-manifests')
  const revisions = new Map<string, string>()
  const bundled = new Set<string>()
  const files = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  for (const name of files.filter(file => file.endsWith('.json'))) {
    const data: { revisions: Record<string, string>, bundled: string[] } = JSON.parse(await readFile(join(directory, name), 'utf8'))
    for (const [path, digest] of Object.entries(data.revisions)) revisions.set(path, digest)
    for (const path of data.bundled) bundled.add(path)
  }
  return { bundled, revisions }
}

export function createStaticCachePolicy(root: string | null) {
  let manifests: ReturnType<typeof readBuildManifests> | undefined
  return async (url: URL) => {
    if (!root || !url.pathname.startsWith('/assets/')) return 'no-cache'
    // The static root is part of the running image. Missing legacy manifests fall back to revalidation.
    const { bundled, revisions } = await (manifests ??= readBuildManifests(root))
    const revision = url.searchParams.get('v')
    return bundled.has(url.pathname) || (revision && revision === revisions.get(url.pathname)) ? immutable : 'no-cache'
  }
}
