// Run pure probes directly with Node 22.15+ / 24. No compilation or dependency on a global tsx.
import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL && existsSync(new URL(specifier + '.ts', context.parentURL))) {
      return next(specifier + '.ts', context);
    }
    return next(specifier, context);
  },
});
