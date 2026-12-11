import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Reuse each package's actual test configuration. New non-chess games and
    // shared packages join this check without another parallel include list.
    projects: ['packages/*/vitest.config.ts', 'games/*/vitest.config.ts', 'apps/platform/vitest.config.ts', 'apps/portal/vitest.config.ts'],
  },
});
