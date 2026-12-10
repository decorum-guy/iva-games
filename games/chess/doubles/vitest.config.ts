import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'doubles', include: ['games/chess/doubles/tests/*.test.ts', 'tests/*.test.ts'] } })
