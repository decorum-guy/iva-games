import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'borrowed-strike', include: ['games/chess/borrowed-strike/tests/*.test.ts', 'tests/*.test.ts'] } })
