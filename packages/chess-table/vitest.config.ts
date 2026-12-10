import { defineProject } from 'vitest/config'

export default defineProject({
  test: { name: 'chess-table', include: ['packages/chess-table/tests/*.test.ts', 'tests/*.test.ts'] },
})
