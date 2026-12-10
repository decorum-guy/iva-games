import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'paradox', include: ['games/chess/paradox/tests/*.test.ts', 'tests/*.test.ts'] } })
