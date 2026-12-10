import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'synchro', include: ['games/chess/synchro/tests/*.test.ts', 'tests/*.test.ts'] } })
