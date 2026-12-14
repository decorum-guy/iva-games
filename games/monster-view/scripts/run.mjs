// Run small headless probes directly against the TypeScript used by the game.
// No bundler, paid service or server needed. Run from the repository root.
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.includes('/monster-view/')) {
      const file = new URL(specifier + '.ts', context.parentURL)
      if (existsSync(file)) return next(file.href, context)
    }
    return next(specifier, context)
  },
})
