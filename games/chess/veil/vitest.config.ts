import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'veil', include: ['games/chess/veil/tests/*.test.ts', 'tests/*.test.ts'] } })
