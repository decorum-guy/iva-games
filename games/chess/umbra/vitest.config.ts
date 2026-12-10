import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'umbra', include: ['games/chess/umbra/tests/*.test.ts', 'tests/*.test.ts'] } })
