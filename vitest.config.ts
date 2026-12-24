import { defineConfig } from 'vitest/config'

export default defineConfig({
  assetsInclude: ['**/*.csv', '**/*.xlsx', 'src/samples/*.txt'],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
