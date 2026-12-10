// Tests des règles du site (npm test) : pas de navigateur, seulement les calculs.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
