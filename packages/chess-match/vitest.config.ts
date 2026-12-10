import { defineProject } from 'vitest/config'
export default defineProject({ test: { name: 'chess-match', include: ['packages/chess-match/tests/*.test.ts','tests/*.test.ts'] } })
