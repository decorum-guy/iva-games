import {defineConfig} from 'vitest/config'
export default defineConfig({test:{name:'last-ferry',root:import.meta.dirname,include:['src/**/*.test.ts']}})
