import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'two-faced', include: ['games/chess/two-faced/tests/*.test.ts', 'tests/*.test.ts'] } })
